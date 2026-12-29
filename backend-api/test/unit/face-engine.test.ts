import { randomUUID } from 'node:crypto';
import sharp from 'sharp';
import { describe, expect, it } from 'vitest';
import { analyzeFaceBiometric, poseChallengePassed } from '../../src/ai/biometrics/face-engine.js';
import {
  alignFace,
  fitSimilarity,
  headTurn,
  measureCrop,
  suppressOverlaps,
  type DetectedFace,
  type Point,
} from '../../src/ai/biometrics/face-geometry.js';
import { COLLECTIONS } from '../../src/firebase/firestore-types.js';
import { World } from '../helpers/world.js';

// Accuracy on real photos is measured with scripts/face-eval.ts; no real faces live in the repository.

const ENV = { BIOMETRIC_TRANSFORM_SECRET: 'test-biometric-secret', BIOMETRIC_TRANSFORM_KEY_VERSION: 1 };
const FRONTAL: DetectedFace['landmarks'] = [
  { x: 100, y: 100 },
  { x: 160, y: 100 },
  { x: 130, y: 135 },
  { x: 107, y: 170 },
  { x: 153, y: 170 },
];

/** A cartoon portrait; `turn` shifts the features sideways the way a turned head does. */
function drawnFace(turn = 0): Promise<Buffer> {
  const c = 200 + turn;
  return sharp(
    Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="400" height="400">
      <rect width="400" height="400" fill="#8fa3b0"/><rect x="165" y="290" width="70" height="90" fill="#c68c68"/>
      <ellipse cx="200" cy="190" rx="92" ry="122" fill="#d9a07c"/>
      <path d="M108 170 Q110 60 200 62 Q290 60 292 170 Q270 105 200 108 Q130 105 108 170" fill="#2a1a12"/>
      ${[-38, 38]
        .map(
          (d) => `<path d="M${c + d - 22} 150 q22 -12 44 0" stroke="#2a1a12" stroke-width="6" fill="none"/>
        <ellipse cx="${c + d}" cy="172" rx="17" ry="9" fill="#fff"/><circle cx="${c + d}" cy="172" r="8" fill="#3b2417"/>`,
        )
        .join('')}
      <path d="M${c - 4 + turn} 180 q-14 38 -10 42 q16 8 30 0" stroke="#a86f50" stroke-width="5" fill="none"/>
      <path d="M${c - 34} 254 q34 20 68 0 q-34 -12 -68 0" fill="#a8483f"/></svg>`),
  )
    .blur(1.2)
    .jpeg({ quality: 92 })
    .toBuffer();
}

describe('face engine', () => {
  it('reports no face, and gives no template, for noise and for unreadable files', async () => {
    const noise = await sharp({
      create: { width: 320, height: 320, channels: 3, background: '#888', noise: { type: 'gaussian', mean: 128, sigma: 40 } },
    })
      .jpeg()
      .toBuffer();
    // The previous engine accepted any bytes that began with a JPEG marker.
    const fakeJpeg = Buffer.concat([Buffer.from([0xff, 0xd8, 0xff]), Buffer.alloc(4000, 7)]);
    for (const frame of [noise, fakeJpeg]) {
      const res = await analyzeFaceBiometric(ENV, { mode: 'identify', livenessMode: 'passive', frames: [frame] });
      expect(res).toMatchObject({ face_detected: false, face_count: 0, template: null });
    }
  });

  it('never reports a passive capture as liveness-checked', async () => {
    const res = await analyzeFaceBiometric(ENV, { mode: 'verify', livenessMode: 'passive', frames: [await drawnFace()] });
    expect(res.liveness.evaluated).toBe(false);
  });

  it('fails enrolment when a frame is missing its face', async () => {
    const res = await analyzeFaceBiometric(ENV, {
      mode: 'enroll',
      livenessMode: 'active',
      challenge: { challenge_id: 'c', sequence: ['look_straight', 'turn_left', 'turn_right'] },
      frames: [await drawnFace(), Buffer.from('x'), Buffer.from('y')],
    });
    expect(res.template).toBeNull();
  });
});

describe('pose challenge', () => {
  const seq = ['turn_left', 'look_straight', 'turn_right'];
  it.each([
    ['poses in the requested order', [0.35, 0.02, -0.3], true],
    ['the same poses from a mirrored camera', [-0.35, 0.02, 0.3], true],
    ['one still photo repeated', [0.01, 0.01, 0.01], false],
    ['both turns to the same side', [0.35, 0.02, 0.3], false],
    ['the right poses in the wrong order', [0.02, 0.35, -0.3], false],
    ['a missing frame', [0.35, 0.02], false],
  ])('%s -> %s', (_name, turns, expected) => {
    expect(poseChallengePassed(turns, seq)).toBe(expected);
  });
});

describe('face geometry', () => {
  it('recovers rotation, scale and shift', () => {
    const t = { a: 0.6, b: 0.8, tx: 5, ty: -3 };
    const moved = FRONTAL.map((p) => ({ x: t.a * p.x - t.b * p.y + t.tx, y: t.b * p.x + t.a * p.y + t.ty }));
    const fit = fitSimilarity(FRONTAL, moved);
    for (const k of ['a', 'b', 'tx', 'ty'] as const) expect(fit[k]).toBeCloseTo(t[k], 6);
  });

  it('measures head turn independent of in-plane tilt', () => {
    const turned = FRONTAL.map((p, i): Point => (i === 2 ? { x: p.x + 18, y: p.y } : p));
    const tilted = turned.map((p) => ({ x: -p.y, y: p.x }));
    expect(headTurn(FRONTAL)).toBeCloseTo(0);
    expect(headTurn(turned)).toBeCloseTo(0.3);
    expect(headTurn(tilted)).toBeCloseTo(0.3);
  });

  it('crops to 112x112 and tells flat from detailed images', () => {
    const image = (value: (i: number) => number) => ({
      data: Uint8Array.from({ length: 300 * 300 * 3 }, (_, i) => value(Math.floor(i / 3))),
      width: 300,
      height: 300,
      channels: 3 as const,
    });
    const flat = measureCrop(alignFace(image(() => 20), FRONTAL));
    const busy = measureCrop(alignFace(image((i) => (i % 7 < 3 ? 230 : 30)), FRONTAL));
    expect(flat).toEqual({ brightness: expect.closeTo(20, 0), sharpness: 0 });
    expect(busy.sharpness).toBeGreaterThan(100);
  });

  it('keeps one box per face', () => {
    const face = (x: number, score: number): DetectedFace => ({
      score,
      box: { x, y: 0, width: 100, height: 100 },
      landmarks: FRONTAL,
    });
    expect(suppressOverlaps([face(0, 0.8), face(5, 0.9), face(300, 0.7)]).map((f) => f.score)).toEqual([0.9, 0.7]);
  });
});

describe('POST /patients/me/biometrics/face', () => {
  it('asks for the three poses in changing order and rejects a set without a face', async () => {
    const w = new World();
    const patient = w.patient();
    w.db.seed(COLLECTIONS.consents, 'c', { patient_id: patient, type: 'biometric_face', granted: true });
    const orders = new Set<string>();
    let challenge = '';
    for (let i = 0; i < 25; i += 1) {
      const res = await w.call('get', '/biometric/challenge?purpose=enroll', patient);
      challenge = res.body.challenge_id as string;
      expect([...res.body.sequence].sort()).toEqual(['look_straight', 'turn_left', 'turn_right']);
      orders.add(res.body.sequence.join());
    }
    expect(orders.size).toBeGreaterThan(2);

    const blank = await sharp({ create: { width: 200, height: 200, channels: 3, background: '#777' } }).jpeg().toBuffer();
    let req = w.call('post', '/patients/me/biometrics/face', patient, undefined, { 'Idempotency-Key': randomUUID() });
    req = req.field('challenge_id', challenge);
    for (let i = 0; i < 3; i += 1) req = req.attach('frames', blank, { filename: `${i}.jpg`, contentType: 'image/jpeg' });
    const res = await req;
    expect(res.body.code).toBe('BIO_NO_FACE');
    expect(w.db.rows(COLLECTIONS.biometricTemplates)).toHaveLength(0);
  });
});
