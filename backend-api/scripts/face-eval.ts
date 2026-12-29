/* eslint-disable no-console */
/**
 * Measures the face engine on a local folder of photos named `<person>_<n>.<ext>`.
 *   npx tsx scripts/face-eval.ts <folder>
 * Keep the photos out of the repository: they are personal data.
 */
import { readdirSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { alignFace, eyeDistance, headTurn, measureCrop } from '../src/ai/biometrics/face-geometry.js';
import { decodeImage, detectFaces, embedFace } from '../src/ai/biometrics/face-models.js';

const dir = process.argv[2];
if (!dir) throw new Error('usage: face-eval.ts <folder>');

const samples: Array<{ person: string; file: string; vector: number[] }> = [];
for (const file of readdirSync(dir).sort()) {
  const t0 = performance.now();
  const image = await decodeImage(readFileSync(path.join(dir, file)));
  const faces = await detectFaces(image);
  const top = [...faces].sort((a, b) => b.box.width - a.box.width)[0];
  if (!top) {
    console.log(file.padEnd(22), 'no face');
    continue;
  }
  const crop = alignFace(image, top.landmarks);
  const vector = await embedFace(crop);
  const { brightness, sharpness } = measureCrop(crop);
  console.log(
    file.padEnd(22),
    `faces=${faces.length} score=${top.score.toFixed(2)} eyes=${eyeDistance(top.landmarks).toFixed(0)}px`,
    `turn=${headTurn(top.landmarks).toFixed(2)} bright=${brightness.toFixed(0)} sharp=${sharpness.toFixed(0)}`,
    `${(performance.now() - t0).toFixed(0)}ms`,
  );
  if (/_\d+\./.test(file)) samples.push({ person: file.replace(/_\d+\..*$/, ''), file, vector });
}

const same: number[] = [];
const different: number[] = [];
samples.forEach((a, i) => {
  for (const b of samples.slice(i + 1)) {
    const cos = a.vector.reduce((s, v, k) => s + v * b.vector[k]!, 0);
    (a.person === b.person ? same : different).push(cos);
  }
});
const range = (v: number[]) =>
  v.length === 0 ? 'none' : `n=${v.length} min=${Math.min(...v).toFixed(3)} max=${Math.max(...v).toFixed(3)}`;
console.log(`same person:       ${range(same)}\ndifferent people:  ${range(different)}`);
