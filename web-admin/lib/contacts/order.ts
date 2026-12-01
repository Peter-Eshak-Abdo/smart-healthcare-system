export interface Prioritised {
  id: string;
  priority: number;
}

/** Contacts in call order (priority 1 first). Does not mutate. */
export function byPriority<T extends Prioritised>(items: readonly T[]): T[] {
  return [...items].sort((a, b) => a.priority - b.priority);
}

/** Moves the item at `from` to index `to` (both indexes in the current list). Returns a new list. */
export function moveContact<T>(items: readonly T[], from: number, to: number): T[] {
  const out = [...items];
  if (from < 0 || from >= out.length) return out;
  const target = Math.max(0, Math.min(out.length - 1, to));
  const [item] = out.splice(from, 1);
  out.splice(target, 0, item as T);
  return out;
}

/** `id -> new priority (1..n)` for the contacts whose priority must change to match `ordered`. */
export function priorityChanges<T extends Prioritised>(ordered: readonly T[]): Record<string, number> {
  const changes: Record<string, number> = {};
  ordered.forEach((c, i) => {
    if (c.priority !== i + 1) changes[c.id] = i + 1;
  });
  return changes;
}
