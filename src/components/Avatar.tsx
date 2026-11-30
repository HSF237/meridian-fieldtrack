import type { CSSProperties } from 'react';

function hueOf(name: string): number {
  let h = 0;
  for (const c of name) h = (h + c.charCodeAt(0) * 7) % 360;
  return h;
}

function initialsOf(name: string): string {
  const letters = name
    .trim()
    .split(/\s+/)
    .map((w) => w[0] ?? '')
    .join('')
    .slice(0, 2)
    .toUpperCase();
  return letters || '?';
}

/** Initials in a soft colour picked from the name, so each person keeps the same colour. */
export default function Avatar({ name, size }: { name: string; size?: 'sm' | 'lg' }) {
  return (
    <span className={`av ${size ?? ''}`} style={{ '--h': hueOf(name) } as CSSProperties} aria-hidden="true">
      {initialsOf(name)}
    </span>
  );
}
