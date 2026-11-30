import type { ReactNode } from 'react';
import '../../../site-base.css';
import '../../../site.css';

export default function GalleryLayout({ children }: { children: ReactNode }) {
  return <main className="container">{children}</main>;
}
