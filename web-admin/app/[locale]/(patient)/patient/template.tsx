import type { ReactNode } from 'react';

/** Made again on every navigation, so each page slides in. Motion settings switch it off (globals.css). */
export default function PageTransition({ children }: { children: ReactNode }) {
  return <div className="sh-page-in">{children}</div>;
}
