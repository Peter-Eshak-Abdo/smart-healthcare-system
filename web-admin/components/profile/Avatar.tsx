'use client';

import { cn } from '@/lib/utils';

/** First letters of the first two names, without titles such as Dr. */
export function initials(name: string): string {
  const words = name.replace(/^(?:dr\.?|د\.?|أ\.?)\s+/i, '').split(/\s+/).filter(Boolean);
  return [words[0], words[1]].map((w) => (w ? [...w.replace(/^ال/, '')][0] : '')).join(' ').trim().toUpperCase();
}

export function Avatar({ name, photo, className }: { name: string; photo?: string | null | undefined; className?: string }) {
  return photo ? (
    <img src={photo} alt={name} className={cn('h-20 w-20 rounded-3xl object-cover', className)} />
  ) : (
    <span role="img" aria-label={name} data-testid="avatar-initials" className={cn('flex h-20 w-20 items-center justify-center rounded-3xl bg-primary/15 font-display text-2xl font-extrabold text-primary', className)}>
      {initials(name)}
    </span>
  );
}
