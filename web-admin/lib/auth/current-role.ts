'use client';

import type { AppRole } from '@smarthealth/contracts';
import { useSyncExternalStore } from 'react';

/** Whose portal is open. Kept in memory only; it is for pictures, never for rights. */
let current: AppRole | null = null;
/** What the account may do, only to hide buttons the API would refuse. */
let rights: readonly string[] = [];
const listeners = new Set<() => void>();

export function setCurrentRole(role: AppRole | null, can: readonly string[] = []): void {
  if (role === current && can.join() === rights.join()) return;
  current = role;
  rights = can;
  listeners.forEach((tell) => tell());
}
export const currentRole = (): AppRole | null => current;
export const useCurrentRole = (): AppRole | null =>
  useSyncExternalStore((tell) => (listeners.add(tell), () => listeners.delete(tell)), currentRole, () => null);
export const roleIcon = (role: AppRole | null = current): string => (role ? `/brand/roles/${role}.png` : '/icon-192.png');
const NONE: readonly string[] = [];
export const useRights = (): readonly string[] =>
  useSyncExternalStore((tell) => (listeners.add(tell), () => listeners.delete(tell)), () => rights, () => NONE);
