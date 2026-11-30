import type { Metadata, Viewport } from 'next';
import type { ReactNode } from 'react';

export const metadata: Metadata = {
  title: { default: 'Playground · Rory Green', template: '%s · Rory Green' },
  description: 'Side projects by Rory Green.',
};

export const viewport: Viewport = { viewportFit: 'cover' };

// Shared site styles and the 600px container live in app/(gallery)/layout.tsx,
// so full-viewport projects such as Bishop Dive can bring their own design.
export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  );
}
