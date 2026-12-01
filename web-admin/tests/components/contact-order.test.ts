import { describe, expect, it } from 'vitest';
import { byPriority, moveContact, priorityChanges } from '@/lib/contacts/order';

const c = (id: string, priority: number) => ({ id, priority });

describe('contact priority ordering', () => {
  it('sorts by priority without mutating the input', () => {
    const input = [c('b', 2), c('a', 1), c('c', 3)];
    expect(byPriority(input).map((x) => x.id)).toEqual(['a', 'b', 'c']);
    expect(input.map((x) => x.id)).toEqual(['b', 'a', 'c']);
  });

  it('moves up, down and clamps out-of-range targets', () => {
    const list = ['a', 'b', 'c', 'd'];
    expect(moveContact(list, 2, 0)).toEqual(['c', 'a', 'b', 'd']);
    expect(moveContact(list, 0, 1)).toEqual(['b', 'a', 'c', 'd']);
    expect(moveContact(list, 1, 99)).toEqual(['a', 'c', 'd', 'b']);
    expect(moveContact(list, 9, 0)).toEqual(list); // invalid source -> unchanged
  });

  it('priorityChanges returns only the contacts whose number changes', () => {
    const reordered = [c('b', 2), c('a', 1), c('c', 3)];
    expect(priorityChanges(reordered)).toEqual({ b: 1, a: 2 }); // c stays 3 -> no request
    expect(priorityChanges([c('a', 1), c('b', 2)])).toEqual({});
  });

  it('closes the gap after a delete (1,2,4 -> 1,2,3)', () => {
    expect(priorityChanges([c('a', 1), c('b', 2), c('d', 4)])).toEqual({ d: 3 });
  });
});
