'use client';

import { LazyMotion } from 'motion/react';
import type { ReactNode } from 'react';

const loadAnimations = () => import('@/lib/motion/features').then((m) => m.default);

/**
 * For moving pictures that say nothing by themselves: the animation engine arrives after the page, and without it they
 * stand still. A seal, a stamp or a number must not depend on that; those import `motion/react` directly.
 */
export function Decoration({ children }: { children: ReactNode }) {
  return <LazyMotion features={loadAnimations}>{children}</LazyMotion>;
}
