import { NextIntlClientProvider } from 'next-intl';
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { AiOrb3D, type AiOrbState } from '../../components/three/AiOrb3D';
import { CountdownRing } from '../../components/three/CountdownRing';
import { FaceMeshOverlay, type ScanPhase } from '../../components/three/FaceMeshOverlay';
import { RxAuthenticitySeal, type RxSealState } from '../../components/three/RxAuthenticitySeal';
import { RxSeal } from '../../components/three/RxSeal';
import { SmartVisionScanner, type VisionMode } from '../../components/three/SmartVisionScanner';

beforeEach(() => {
  vi.stubGlobal(
    'matchMedia',
    (query: string) => ({ matches: query.includes('reduce'), addEventListener() {}, removeEventListener() {}, media: query }),
  );
  // jsdom has no canvas; the overlay must degrade silently.
  HTMLCanvasElement.prototype.getContext = (() => null) as typeof HTMLCanvasElement.prototype.getContext;
});

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

describe('signature 3D / motion widgets (web)', () => {
  it('AiOrb3D renders all seven states with an accessible label', () => {
    const states: AiOrbState[] = ['idle', 'listening', 'thinking', 'guidance', 'urgent', 'emergency', 'unavailable'];
    for (const state of states) {
      const { unmount } = render(<AiOrb3D state={state} />);
      expect(screen.getByRole('img', { name: `AI assistant ${state}` })).toBeTruthy();
      unmount();
    }
  });

  it('RxAuthenticitySeal renders every state, and the RxSeal wrapper maps the legacy statuses', () => {
    const states: RxSealState[] = ['verifying', 'authentic', 'offline', 'failed', 'grey'];
    for (const state of states) {
      const { unmount } = render(<RxAuthenticitySeal state={state} />);
      expect(screen.getByRole('img', { name: `Prescription seal ${state}` })).toBeTruthy();
      unmount();
    }
    const seal = (locale: string) => (
      <NextIntlClientProvider locale={locale} messages={{}}>
        <RxSeal status="invalid" rxNumber="RX-2026-000123" />
      </NextIntlClientProvider>
    );
    render(seal('ar'));
    expect(screen.getByText('التوقيع مش سليم')).toBeTruthy();
    cleanup();
    render(seal('en'));
    expect(screen.getByRole('img', { name: 'Prescription seal failed' })).toBeTruthy();
    expect(screen.getByText('Signature does not match')).toBeTruthy();
  });

  it('CountdownRing counts down, then expires exactly once', () => {
    vi.useFakeTimers();
    const onExpired = vi.fn();
    render(<CountdownRing totalSeconds={65} onExpired={onExpired} label="left" />);
    expect(screen.getByText('01:05')).toBeTruthy();
    act(() => {
      vi.advanceTimersByTime(6000);
    });
    expect(screen.getByText('00:59')).toBeTruthy();
    act(() => {
      vi.advanceTimersByTime(70_000);
    });
    expect(screen.getByText('00:00')).toBeTruthy();
    expect(onExpired).toHaveBeenCalledTimes(1);
  });

  it('SmartVisionScanner switches between its three modes', () => {
    const modes: VisionMode[] = [];
    render(<SmartVisionScanner mode="lab" onModeChange={(m) => modes.push(m)} />);
    expect(screen.getAllByRole('tab')).toHaveLength(3);
    fireEvent.click(screen.getByRole('tab', { name: /علبة دواء/ }));
    expect(modes).toEqual(['medicineBox']);
  });

  it('FaceMeshOverlay mounts for every phase without a canvas implementation', () => {
    const phases: ScanPhase[] = ['searching', 'aligning', 'aligned', 'challenge', 'capturing', 'success', 'failed', 'locked'];
    for (const phase of phases) {
      const { container, unmount } = render(<FaceMeshOverlay phase={phase} />);
      expect(container.querySelector('canvas')).toBeTruthy();
      unmount();
    }
  });
});
