import { notFound } from 'next/navigation';

/** Any URL that matches no route renders the localised, themed [locale]/not-found.tsx. */
export default function CatchAllNotFound(): never {
  notFound();
}
