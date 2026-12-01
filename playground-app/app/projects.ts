type Project = {
  title: string;
  description: string;
  role?: string;
  symbol?: string;
  href: `https://${string}` | `/${string}/`;
};

export const projects: readonly Project[] = [
  {
    title: 'Mental Health Awareness Club',
    description: 'A student-led club making it easier to talk about mental health.',
    role: 'President',
    symbol: '♡',
    href: 'https://www.bemh.club/',
  },
  {
    title: 'Bishop England Spanish Club',
    description: 'A home for students to explore Spanish language and culture together.',
    role: 'Technology Director',
    symbol: '¡!',
    href: 'https://bespanish.club/',
  },
  {
    title: 'Bishop Dive',
    description: 'Bishop England trivia where rarer answers sink you deeper.',
    role: 'Creator',
    symbol: '♝',
    href: '/bishop-dive/',
  },
  {
    title: 'BREAKLINE',
    description: 'A 90-second 3D surfing game: carve, launch, land clean and bank the combo.',
    role: 'Creator',
    symbol: '≈',
    href: '/breakline/',
  },
];
