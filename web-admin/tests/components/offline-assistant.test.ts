import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { OfflineAssistant, type Kit } from '@/lib/offline/assistant';

const json = <T,>(file: string) => JSON.parse(readFileSync(file, 'utf8')) as T;
const kit = json<Kit>('public/offline/kit.json');
const cases = json<{
  redFlags: Array<{ text: string; level: string | null; rules: string[] }>;
  topics: Array<{ text: string; topic: string | null }>;
  medicines: Array<{ text: string; brand: string | null }>;
}>('../packages/offline-kit/cases.json');
const bot = new OfflineAssistant(kit);

describe('the assistant without internet', () => {
  it.each(cases.redFlags)('finds the same red flags as the server: $text', ({ text, rules, level }) => {
    expect(bot.redFlags(text).map((r) => r.id)).toEqual(rules);
    const { kind } = bot.answer(text);
    if (level) expect(kind).toBe(level);
    else expect(['topic', 'medicine', 'unknown']).toContain(kind);
  });

  it.each(cases.topics)('answers "$text" with $topic', ({ text, topic }) => {
    const res = bot.answer(text);
    expect(res.topic).toBe(topic);
    if (topic) expect(res.steps.ar.length).toBeGreaterThan(2);
    else expect(res.kind).toBe('unknown');
  });

  it.each(cases.medicines)('knows the medicine in "$text": $brand', ({ text, brand }) => {
    const found = bot.medicines(text);
    if (brand) expect(found[0]!.en.startsWith(brand)).toBe(true);
    else expect(found).toEqual([]);
  });

  it('joins signs from several messages, and does not repeat an alarm', () => {
    expect(bot.answer('وعرقان ودراعي منمل', ['عندي وجع في صدري']).kind).toBe('emergency');
    expect(bot.answer('شكرا، وصلت المستشفى', ['صدري واجعني اوي']).kind).toBe('unknown');
  });

  it('gives the helpline in a crisis', () => {
    const res = bot.answer('عايز أموت');
    expect(res.crisis).toBe(true);
    expect(res.text.ar).toContain('08008880700');
  });
});
