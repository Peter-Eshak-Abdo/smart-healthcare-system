import { createHash } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { InferenceSession, Tensor } from 'onnxruntime-node';
import sharp from 'sharp';
import { ALIGNED_SIZE, suppressOverlaps, type DetectedFace, type Raster } from './face-geometry.js';

/** Stored with every template. Vectors from different models are not comparable. */
export const FACE_MODEL_VERSION = 'yunet-2023mar+sface-2021dec-int8';

const DETECTOR_SIZE = 640;
const STRIDES = [8, 16, 32] as const;
const MIN_DETECTION_SCORE = 0.7;
/** Enough for a phone photo; stops a small file that unpacks into gigabytes of pixels. */
const MAX_INPUT_PIXELS = 24_000_000;

const MODEL_DIR = new URL('../../../models/face/', import.meta.url);
const DETECTOR = {
  file: 'yunet_2023mar.onnx',
  sha256: '8f2383e4dd3cfbb4553ea8718107fc0423210dc964f9f4280604804ed2552fa4',
};
const EMBEDDER = {
  file: 'sface_2021dec_int8.onnx',
  sha256: '2b0e941e6f16cc048c20aee0c8e31f569118f65d702914540f7bfdc14048d78a',
};

async function load(model: { file: string; sha256: string }): Promise<InferenceSession> {
  const bytes = await readFile(fileURLToPath(new URL(model.file, MODEL_DIR)));
  if (createHash('sha256').update(bytes).digest('hex') !== model.sha256) {
    throw new Error(`face model checksum mismatch: ${model.file}`);
  }
  return InferenceSession.create(bytes, { intraOpNumThreads: 1, interOpNumThreads: 1, logSeverityLevel: 3 });
}

interface Models {
  detector: InferenceSession;
  embedder: InferenceSession;
}
let models: Promise<Models> | null = null;

/** Loaded on first use, so a server that never sees a face does not pay for the models. */
function getModels(): Promise<Models> {
  models ??= Promise.all([load(DETECTOR), load(EMBEDDER)])
    .then(([detector, embedder]) => ({ detector, embedder }))
    .catch((err: unknown) => {
      models = null;
      throw err;
    });
  return models;
}

/** Decodes a photo upright (EXIF orientation applied) and small enough for the detector. */
export async function decodeImage(bytes: Buffer, extraRotation: 0 | 90 | 180 | 270 = 0): Promise<Raster> {
  const upright = await sharp(bytes, { limitInputPixels: MAX_INPUT_PIXELS, failOn: 'error' })
    .rotate()
    .resize({ width: DETECTOR_SIZE, height: DETECTOR_SIZE, fit: 'inside' })
    .removeAlpha()
    .toColourspace('srgb')
    .raw()
    .toBuffer({ resolveWithObject: true });
  const { data, info } =
    extraRotation === 0
      ? upright
      : await sharp(upright.data, {
          raw: { width: upright.info.width, height: upright.info.height, channels: 3 },
        })
          .rotate(extraRotation)
          .raw()
          .toBuffer({ resolveWithObject: true });
  return { data, width: info.width, height: info.height, channels: 3 };
}

export async function detectFaces(image: Raster): Promise<DetectedFace[]> {
  const { detector } = await getModels();
  const size = DETECTOR_SIZE;
  const plane = size * size;
  const input = new Float32Array(3 * plane); // BGR, 0-255, padded with black
  for (let y = 0; y < image.height; y += 1) {
    for (let x = 0; x < image.width; x += 1) {
      const src = (y * image.width + x) * 3;
      const dst = y * size + x;
      input[dst] = image.data[src + 2]!;
      input[plane + dst] = image.data[src + 1]!;
      input[2 * plane + dst] = image.data[src]!;
    }
  }
  const out = await detector.run({
    [detector.inputNames[0]!]: new Tensor('float32', input, [1, 3, size, size]),
  });

  const faces: DetectedFace[] = [];
  for (const stride of STRIDES) {
    const read = (name: string) => out[`${name}_${stride}`]!.data as Float32Array;
    const cls = read('cls');
    const obj = read('obj');
    const bbox = read('bbox');
    const kps = read('kps');
    const cols = size / stride;
    for (let i = 0; i < cls.length; i += 1) {
      const clamp = (v: number) => Math.min(1, Math.max(0, v));
      const score = Math.sqrt(clamp(cls[i]!) * clamp(obj[i]!));
      if (score < MIN_DETECTION_SCORE) continue;
      const col = i % cols;
      const row = Math.floor(i / cols);
      const width = Math.exp(bbox[i * 4 + 2]!) * stride;
      const height = Math.exp(bbox[i * 4 + 3]!) * stride;
      const point = (n: number) => ({
        x: (kps[i * 10 + n * 2]! + col) * stride,
        y: (kps[i * 10 + n * 2 + 1]! + row) * stride,
      });
      faces.push({
        score,
        box: {
          x: (col + bbox[i * 4]!) * stride - width / 2,
          y: (row + bbox[i * 4 + 1]!) * stride - height / 2,
          width,
          height,
        },
        landmarks: [point(0), point(1), point(2), point(3), point(4)],
      });
    }
  }
  return suppressOverlaps(faces);
}

/** 128-d unit vector of an aligned 112x112 crop. */
export async function embedFace(crop: Raster): Promise<number[]> {
  const { embedder } = await getModels();
  const plane = ALIGNED_SIZE * ALIGNED_SIZE;
  const input = new Float32Array(3 * plane); // RGB, 0-255
  for (let i = 0; i < plane; i += 1) {
    input[i] = crop.data[i * 3]!;
    input[plane + i] = crop.data[i * 3 + 1]!;
    input[2 * plane + i] = crop.data[i * 3 + 2]!;
  }
  const out = await embedder.run({
    [embedder.inputNames[0]!]: new Tensor('float32', input, [1, 3, ALIGNED_SIZE, ALIGNED_SIZE]),
  });
  return unit(Array.from(out[embedder.outputNames[0]!]!.data as Float32Array));
}

export function unit(vector: number[]): number[] {
  const norm = Math.sqrt(vector.reduce((s, v) => s + v * v, 0));
  return norm === 0 ? vector : vector.map((v) => v / norm);
}
