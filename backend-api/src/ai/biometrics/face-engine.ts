import { createHmac } from 'node:crypto';
import type { AppEnv } from '../../config/env.js';
import type { FaceAnalyzeInput, InternalFaceAnalyzeResponse } from '../../integrations/ai-client.js';
import { alignFace, eyeDistance, headTurn, measureCrop, type DetectedFace, type Raster } from './face-geometry.js';
import { decodeImage, detectFaces, embedFace, FACE_MODEL_VERSION, unit } from './face-models.js';

export type LivenessAction = 'look_straight' | 'turn_left' | 'turn_right';

/** `headTurn` limits, in eye distances. A deliberate turn of about 25 degrees gives 0.3. */
const MAX_STRAIGHT_TURN = 0.17;
const MIN_POSE_TURN = 0.22;
const MAX_MATCH_TURN = 0.35;
const MIN_EYE_DISTANCE = 24;
const MIN_BRIGHTNESS = 45;
const MAX_BRIGHTNESS = 220;
const MIN_SHARPNESS = 30;
/** Upright faces score above this; sideways and upside-down ones below it. */
const UPRIGHT_SCORE = 0.92;
/** Frames of one capture must show one person. Looser than matching because poses differ. */
const MIN_FRAME_SIMILARITY = 0.363;
/** A bystander in the background is ignored when the main face is clearly the closest one. */
const BYSTANDER_AREA_RATIO = 0.4;

/**
 * Deterministic seeded orthogonal/permutation projection for cancellable biometrics.
 * Transforms a normalized face embedding into a revocable template
 * using `BIOMETRIC_TRANSFORM_SECRET` + `keyVersion` so raw facial features are never stored.
 */
export function transformEmbedding(
  rawVector: number[],
  secret: string,
  keyVersion: number,
): number[] {
  const dim = rawVector.length;
  if (dim === 0) return [];

  // Derive deterministic signs (+1/-1) and permutation from HMAC-SHA256
  const signs: number[] = new Array<number>(dim);
  const perm: number[] = Array.from({ length: dim }, (_, i) => i);

  for (let i = 0; i < dim; i += 1) {
    const h = createHmac('sha256', secret)
      .update(`v${keyVersion}:sign:${i}`)
      .digest();
    signs[i] = (h[0]! & 1) === 0 ? 1 : -1;
  }

  for (let i = dim - 1; i > 0; i -= 1) {
    const h = createHmac('sha256', secret)
      .update(`v${keyVersion}:perm:${i}`)
      .digest();
    const j = h.readUInt32BE(0) % (i + 1);
    const tmp = perm[i]!;
    perm[i] = perm[j]!;
    perm[j] = tmp;
  }

  const transformed = new Array<number>(dim);
  let normSq = 0;
  for (let i = 0; i < dim; i += 1) {
    const val = (rawVector[perm[i]!] ?? 0) * signs[i]!;
    transformed[i] = val;
    normSq += val * val;
  }

  const norm = Math.sqrt(normSq);
  if (norm === 0) return transformed;
  return transformed.map((v) => Number((v / norm).toFixed(6)));
}

interface FrameResult {
  faceCount: number;
  face: DetectedFace;
  crop: Raster;
  turn: number;
  hints: string[];
  quality: { score: number; brightness: number; sharpness: number };
}

function qualityOf(face: DetectedFace, crop: Raster, turn: number, maxTurn: number) {
  const { brightness, sharpness } = measureCrop(crop);
  const eyes = eyeDistance(face.landmarks);
  const hints: string[] = [];
  if (eyes < MIN_EYE_DISTANCE) hints.push('move_closer');
  if (brightness < MIN_BRIGHTNESS) hints.push('more_light');
  if (brightness > MAX_BRIGHTNESS) hints.push('less_light');
  if (sharpness < MIN_SHARPNESS) hints.push('hold_still');
  if (Math.abs(turn) > maxTurn) hints.push('look_straight');
  const score = Math.min(1, eyes / 60) * Math.min(1, sharpness / 120) * face.score;
  return { hints, quality: { score: Number(score.toFixed(3)), brightness, sharpness } };
}

const area = (f: DetectedFace) => f.box.width * f.box.height;

/**
 * Patients on a stretcher are often photographed sideways. A sideways face is still detected, but with
 * wrong landmarks and a lower score, so identification compares orientations and keeps the best one.
 */
async function analyzeFrame(bytes: Buffer, anyOrientation: boolean, maxTurn: number): Promise<FrameResult | null> {
  let best: { image: Raster; faces: DetectedFace[]; face: DetectedFace } | null = null;
  for (const rotation of anyOrientation ? ([0, 90, 270, 180] as const) : ([0] as const)) {
    let image: Raster;
    try {
      image = await decodeImage(bytes, rotation);
    } catch {
      return null; // Not a readable photo.
    }
    const faces = (await detectFaces(image)).sort((p, q) => area(q) - area(p));
    const face = faces[0];
    if (face && (!best || face.score > best.face.score)) best = { image, faces, face };
    if (best && best.face.score >= UPRIGHT_SCORE) break;
  }
  if (!best) return null;
  const { image, faces, face } = best;
  const crop = alignFace(image, face.landmarks);
  const turn = headTurn(face.landmarks);
  return {
    faceCount: faces.filter((f) => area(f) >= area(face) * BYSTANDER_AREA_RATIO).length,
    face,
    crop,
    turn,
    ...qualityOf(face, crop, turn, maxTurn),
  };
}

/**
 * Checks each frame against the pose that was asked for at that position. Whether "left" is the image's
 * left depends on the camera (front cameras often mirror), so the two turns only have to be opposite.
 * This defeats a single printed or on-screen photo. It does not defeat a video replay or a mask.
 */
export function poseChallengePassed(turns: readonly number[], sequence: readonly string[]): boolean {
  if (sequence.length === 0 || turns.length !== sequence.length) return false;
  const sides = new Map<string, number>();
  for (const [i, action] of sequence.entries()) {
    const turn = turns[i]!;
    if (action === 'look_straight') {
      if (Math.abs(turn) > MAX_STRAIGHT_TURN) return false;
    } else {
      if (Math.abs(turn) < MIN_POSE_TURN) return false;
      const side = Math.sign(turn);
      if ((sides.get(action) ?? side) !== side) return false;
      sides.set(action, side);
    }
  }
  const values = [...sides.values()];
  return values.length < 2 || values[0] !== values[1];
}

const dot = (a: readonly number[], b: readonly number[]) => a.reduce((s, v, i) => s + v * b[i]!, 0);

let queue: Promise<unknown> = Promise.resolve();

/** One analysis at a time: parallel runs would exhaust the memory of a small server. */
export function analyzeFaceBiometric(
  env: Pick<AppEnv, 'BIOMETRIC_TRANSFORM_SECRET' | 'BIOMETRIC_TRANSFORM_KEY_VERSION'>,
  input: FaceAnalyzeInput,
): Promise<InternalFaceAnalyzeResponse> {
  const run = queue.then(() => analyze(env, input));
  queue = run.catch(() => undefined);
  return run;
}

async function analyze(
  env: Pick<AppEnv, 'BIOMETRIC_TRANSFORM_SECRET' | 'BIOMETRIC_TRANSFORM_KEY_VERSION'>,
  input: FaceAnalyzeInput,
): Promise<InternalFaceAnalyzeResponse> {
  const started = Date.now();
  const isProd = process.env.NODE_ENV === 'production' || process.env.APP_ENV === 'production';
  if (isProd && !env.BIOMETRIC_TRANSFORM_SECRET) {
    throw new Error('BIOMETRIC_TRANSFORM_SECRET is required in production');
  }
  const secret = env.BIOMETRIC_TRANSFORM_SECRET ?? 'smarthealth-dev-biometric-secret-v1';
  const keyVersion = env.BIOMETRIC_TRANSFORM_KEY_VERSION ?? 1;
  const active = input.livenessMode === 'active';

  const frames: FrameResult[] = [];
  for (const bytes of input.frames) {
    const frame = await analyzeFrame(bytes, input.mode === 'identify', active ? 1 : MAX_MATCH_TURN);
    if (frame) frames.push(frame);
  }

  const base = { model_version: FACE_MODEL_VERSION, transform_key_version: keyVersion };
  // In a pose challenge every frame counts; otherwise one good photo is enough.
  const first = frames[0];
  if (!first || (active && frames.length < input.frames.length)) {
    return {
      ...base,
      face_detected: false,
      face_count: 0,
      selected_face: null,
      quality: { score: 0, sharpness: 0, brightness: 0, head_turn: 0, passed: false, hints: ['move_closer'] },
      liveness: { mode: input.livenessMode, evaluated: active, passed: false },
      template: null,
      duration_ms: Date.now() - started,
    };
  }

  const usable = frames.filter((f) => f.hints.length === 0);
  const best = [...(usable.length > 0 ? usable : frames)].sort((p, q) => q.quality.score - p.quality.score)[0]!;
  const qualityPassed = active ? usable.length === frames.length : usable.length > 0;
  const faceCount = Math.max(...(usable.length > 0 && !active ? usable : frames).map((f) => f.faceCount));

  let livenessPassed = !active || poseChallengePassed(frames.map((f) => f.turn), input.challenge?.sequence ?? []);
  let vector: number[] | null = null;
  if (qualityPassed && faceCount === 1 && livenessPassed) {
    const embeddings: number[][] = [];
    for (const f of usable) embeddings.push(await embedFace(f.crop));
    const anchor = embeddings[usable.indexOf(best)]!;
    if (embeddings.some((e) => dot(e, anchor) < MIN_FRAME_SIMILARITY)) {
      livenessPassed = false; // The frames show different people.
    } else {
      // Enrol from the frontal frame only; turned faces would blur the template.
      const frontal = embeddings.filter((_, i) => Math.abs(usable[i]!.turn) <= MAX_STRAIGHT_TURN);
      const chosen = frontal.length > 0 ? frontal : embeddings;
      vector = unit(chosen[0]!.map((_, k) => chosen.reduce((s, e) => s + e[k]!, 0)));
    }
  }

  const { box } = best.face;
  const failing = frames.find((f) => f.hints.length > 0);
  return {
    ...base,
    face_detected: true,
    face_count: faceCount,
    selected_face: {
      bbox: [box.x, box.y, box.width, box.height].map(Math.round),
      det_score: Number(best.face.score.toFixed(3)),
    },
    quality: {
      score: best.quality.score,
      sharpness: Math.round(best.quality.sharpness),
      brightness: Math.round(best.quality.brightness),
      head_turn: Number(best.turn.toFixed(3)),
      passed: qualityPassed,
      hints: qualityPassed ? [] : (failing?.hints ?? []),
    },
    liveness: { mode: input.livenessMode, evaluated: active, passed: livenessPassed },
    template: vector ? { vector: transformEmbedding(vector, secret, keyVersion), dim: vector.length } : null,
    duration_ms: Date.now() - started,
  };
}
