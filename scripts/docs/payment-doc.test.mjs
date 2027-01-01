// docs/payment_edge_cases_and_stories.md names a test for every case and story. This check fails when one of them is gone.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';

const root = new URL('../../', import.meta.url);
const read = (file) => readFileSync(new URL(file, root), 'utf8').replaceAll("\\'", "'");
const doc = read('docs/payment_edge_cases_and_stories.md');

test('30 edge cases, each with a test that exists', () => {
  const tests = read('backend-api/test/unit/payment-edge-cases.test.ts');
  const named = [...doc.matchAll(/^- \*\*Test:\*\* `(\d+)\. (.+)`$/gm)];
  assert.deepEqual(named.map((m) => Number(m[1])), Array.from({ length: 30 }, (_, i) => i + 1));
  for (const [, n, title] of named) assert.ok(tests.includes(`'${n}. ${title}'`), `${n}. ${title}`);
});

test('30 user stories, each with a test that exists', () => {
  const stories = doc.split(/^(?=\*\*\d+\. As an? )/m).slice(1);
  assert.equal(stories.length, 30);
  for (const story of stories) {
    const named = [...story.matchAll(/^- Test: `([^`]+)` → `(.+)`$/gm)];
    assert.ok(named.length > 0, story.split('\n')[0]);
    for (const [, file, title] of named) assert.ok(read(file).includes(title), `${file}: ${title}`);
  }
});
