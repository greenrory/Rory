import type { Metadata, Viewport } from 'next';
import localFont from 'next/font/local';
import type { ReactNode } from 'react';
import './global.css';

// Archivo (SIL Open Font License), self-hosted. One variable file covers weight and width.
const archivo = localFont({
  src: [
    { path: './fonts/Archivo-Variable.woff2', style: 'normal' },
    { path: './fonts/Archivo-Variable-Italic.woff2', style: 'italic' },
  ],
  weight: '100 900',
  variable: '--font-archivo',
  display: 'swap',
  declarations: [{ prop: 'font-stretch', value: '62% 125%' }],
});

export const metadata: Metadata = {
  title: 'BREAKLINE',
  description: 'A 90-second 3D surfing game by Rory Green. Carve the face, launch off the lip, land clean and bank your combo.',
};

export const viewport: Viewport = {
  themeColor: '#072b35',
  viewportFit: 'cover',
};

export default function BreaklineLayout({ children }: { children: ReactNode }) {
  return <div className={archivo.variable}>{children}</div>;
}
