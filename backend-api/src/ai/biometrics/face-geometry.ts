export interface Point {
  x: number;
  y: number;
}

export interface DetectedFace {
  score: number;
  box: { x: number; y: number; width: number; height: number };
  /** Subject's right eye, left eye, nose tip, right and left mouth corner. */
  landmarks: [Point, Point, Point, Point, Point];
}

/** Interleaved 8-bit pixels. */
export interface Raster {
  data: Uint8Array;
  width: number;
  height: number;
  channels: 3;
}

export const ALIGNED_SIZE = 112;

/** Where SFace expects the five landmarks inside its 112x112 input. */
const REFERENCE: readonly Point[] = [
  { x: 38.2946, y: 51.6963 },
  { x: 73.5318, y: 51.5014 },
  { x: 56.0252, y: 71.7366 },
  { x: 41.5493, y: 92.3655 },
  { x: 70.7299, y: 92.2041 },
];

/** `x' = a*x - b*y + tx`, `y' = b*x + a*y + ty`: rotation, uniform scale and translation. */
export interface Similarity {
  a: number;
  b: number;
  tx: number;
  ty: number;
}

/** Least-squares similarity transform mapping `from` onto `to`. */
export function fitSimilarity(from: readonly Point[], to: readonly Point[]): Similarity {
  const n = from.length;
  const mean = (pts: readonly Point[]) => ({
    x: pts.reduce((s, p) => s + p.x, 0) / n,
    y: pts.reduce((s, p) => s + p.y, 0) / n,
  });
  const mf = mean(from);
  const mt = mean(to);
  let dot = 0;
  let cross = 0;
  let norm = 0;
  for (let i = 0; i < n; i += 1) {
    const fx = from[i]!.x - mf.x;
    const fy = from[i]!.y - mf.y;
    const gx = to[i]!.x - mt.x;
    const gy = to[i]!.y - mt.y;
    dot += fx * gx + fy * gy;
    cross += fx * gy - fy * gx;
    norm += fx * fx + fy * fy;
  }
  const a = norm === 0 ? 1 : dot / norm;
  const b = norm === 0 ? 0 : cross / norm;
  return { a, b, tx: mt.x - a * mf.x + b * mf.y, ty: mt.y - b * mf.x - a * mf.y };
}

/** Crops the face upright into SFace's 112x112 frame with bilinear sampling. */
export function alignFace(image: Raster, landmarks: readonly Point[]): Raster {
  // Fit output -> input directly, so each output pixel knows where to sample.
  const t = fitSimilarity(REFERENCE, landmarks);
  const out = new Uint8Array(ALIGNED_SIZE * ALIGNED_SIZE * 3);
  const at = (x: number, y: number, c: number): number =>
    x < 0 || y < 0 || x >= image.width || y >= image.height
      ? 0
      : image.data[(y * image.width + x) * 3 + c]!;
  for (let y = 0; y < ALIGNED_SIZE; y += 1) {
    for (let x = 0; x < ALIGNED_SIZE; x += 1) {
      const sx = t.a * x - t.b * y + t.tx;
      const sy = t.b * x + t.a * y + t.ty;
      const x0 = Math.floor(sx);
      const y0 = Math.floor(sy);
      const fx = sx - x0;
      const fy = sy - y0;
      for (let c = 0; c < 3; c += 1) {
        const top = at(x0, y0, c) * (1 - fx) + at(x0 + 1, y0, c) * fx;
        const bottom = at(x0, y0 + 1, c) * (1 - fx) + at(x0 + 1, y0 + 1, c) * fx;
        out[(y * ALIGNED_SIZE + x) * 3 + c] = Math.round(top * (1 - fy) + bottom * fy);
      }
    }
  }
  return { data: out, width: ALIGNED_SIZE, height: ALIGNED_SIZE, channels: 3 };
}

/**
 * Horizontal head turn: the nose tip's offset from the middle of the eyes, along the eye line, in units
 * of the eye distance. About 0 facing the camera; negative when the nose points to the image's left.
 */
export function headTurn(landmarks: readonly Point[]): number {
  const [rightEye, leftEye, nose] = landmarks as [Point, Point, Point];
  const ex = leftEye.x - rightEye.x;
  const ey = leftEye.y - rightEye.y;
  const d2 = ex * ex + ey * ey;
  if (d2 === 0) return 0;
  const nx = nose.x - (rightEye.x + leftEye.x) / 2;
  const ny = nose.y - (rightEye.y + leftEye.y) / 2;
  return (nx * ex + ny * ey) / d2;
}

export function eyeDistance(landmarks: readonly Point[]): number {
  return Math.hypot(landmarks[1]!.x - landmarks[0]!.x, landmarks[1]!.y - landmarks[0]!.y);
}

/** Mean brightness and sharpness (variance of the Laplacian) of an aligned crop. */
export function measureCrop(crop: Raster): { brightness: number; sharpness: number } {
  const { width, height, data } = crop;
  const gray = new Float32Array(width * height);
  let sum = 0;
  for (let i = 0; i < gray.length; i += 1) {
    gray[i] = 0.299 * data[i * 3]! + 0.587 * data[i * 3 + 1]! + 0.114 * data[i * 3 + 2]!;
    sum += gray[i]!;
  }
  let lapSum = 0;
  let lapSq = 0;
  let n = 0;
  for (let y = 1; y < height - 1; y += 1) {
    for (let x = 1; x < width - 1; x += 1) {
      const i = y * width + x;
      const lap = 4 * gray[i]! - gray[i - 1]! - gray[i + 1]! - gray[i - width]! - gray[i + width]!;
      lapSum += lap;
      lapSq += lap * lap;
      n += 1;
    }
  }
  return { brightness: sum / gray.length, sharpness: lapSq / n - (lapSum / n) ** 2 };
}

/** Drops boxes that overlap a higher-scoring one. */
export function suppressOverlaps(faces: DetectedFace[], maxIou = 0.3): DetectedFace[] {
  const kept: DetectedFace[] = [];
  for (const face of [...faces].sort((p, q) => q.score - p.score)) {
    const overlaps = kept.some((k) => {
      const w = Math.min(face.box.x + face.box.width, k.box.x + k.box.width) - Math.max(face.box.x, k.box.x);
      const h = Math.min(face.box.y + face.box.height, k.box.y + k.box.height) - Math.max(face.box.y, k.box.y);
      if (w <= 0 || h <= 0) return false;
      const inter = w * h;
      return inter / (face.box.width * face.box.height + k.box.width * k.box.height - inter) > maxIou;
    });
    if (!overlaps) kept.push(face);
  }
  return kept;
}
