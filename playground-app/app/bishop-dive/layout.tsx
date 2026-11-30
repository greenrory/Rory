import type { Metadata, Viewport } from 'next';
import localFont from 'next/font/local';
import type { ReactNode } from 'react';
import './global.css';

// Open Font License pixel fonts, self-hosted so the game works offline and without trackers.
const vt323 = localFont({
  src: './fonts/VT323-Regular.woff2',
  variable: '--font-vt323',
  display: 'swap',
});

const silkscreen = localFont({
  src: [
    { path: './fonts/Silkscreen-Regular.woff2', weight: '400' },
    { path: './fonts/Silkscreen-Bold.woff2', weight: '700' },
  ],
  variable: '--font-silkscreen',
  display: 'swap',
});

export const metadata: Metadata = {
  title: 'Bishop Dive',
  description: 'Bishop England trivia made by Rory Green. Seven prompts, 25 seconds each, and rarer answers sink you deeper.',
};

export const viewport: Viewport = {
  themeColor: '#0b0d0c',
  viewportFit: 'cover',
  interactiveWidget: 'resizes-content',
};

export default function BishopDiveLayout({ children }: { children: ReactNode }) {
  return <div className={`${vt323.variable} ${silkscreen.variable}`}>{children}</div>;
}
