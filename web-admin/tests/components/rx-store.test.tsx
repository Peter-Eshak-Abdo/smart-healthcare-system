import { act, cleanup, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { useRxBuilderStore } from '@/stores/rx-builder.store';

afterEach(cleanup);
beforeEach(() => {
  act(() => useRxBuilderStore.getState().clearAllDrafts());
});

function Probe({ id }: { id: string }) {
  // Exactly how RxBuilder reads it: the selector must return a stable reference.
  const draft = useRxBuilderStore((s) => s.getDraft(id));
  return <output data-testid="key">{draft.idempotencyKey}</output>;
}

describe('Rx draft store selector', () => {
  it('does not loop forever for a patient with no draft (the builder used to crash here)', () => {
    render(<Probe id="p1" />);
    expect(screen.getByTestId('key').textContent).toMatch(/[0-9a-f-]{36}/);
  });

  it('returns the same empty draft until it changes, so the idempotency key is stable', () => {
    const a = useRxBuilderStore.getState().getDraft('p2');
    const b = useRxBuilderStore.getState().getDraft('p2');
    expect(a).toBe(b);
    expect(a.idempotencyKey).toBe(b.idempotencyKey);
  });

  it('keeps the same key when the first item is added, and issues a fresh one after reset', () => {
    const first = useRxBuilderStore.getState().getDraft('p3').idempotencyKey;
    act(() =>
      useRxBuilderStore.getState().addItem('p3', {
        client_key: 'k1',
        drug_id: 'd',
        drug_name: 'x',
        dose: '1',
        frequency: 'once_daily',
        duration_days: 5,
      } as never),
    );
    expect(useRxBuilderStore.getState().getDraft('p3').idempotencyKey).toBe(first);
    expect(useRxBuilderStore.getState().getDraft('p3').items).toHaveLength(1);

    act(() => useRxBuilderStore.getState().resetDraft('p3'));
    expect(useRxBuilderStore.getState().getDraft('p3').idempotencyKey).not.toBe(first);
    expect(useRxBuilderStore.getState().getDraft('p3').items).toHaveLength(0);
  });

  it('drafts are per patient', () => {
    expect(useRxBuilderStore.getState().getDraft('a').idempotencyKey).not.toBe(
      useRxBuilderStore.getState().getDraft('b').idempotencyKey,
    );
  });
});
