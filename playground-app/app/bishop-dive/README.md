# Bishop Dive

Student-made Bishop England trivia, made by Rory Green. Seven prompts per dive, 25 seconds
each. Only valid answers go through: anything not on the list is turned away and you keep
guessing until the clock runs out. Rarer answers score more, and every point sinks the
Bishop 10 metres (700 points, 7,000 m is a perfect dive). Play is unlimited and free.

Each browser rotates through the full bank before reshuffling. Dives mix topics,
start with a broad answer pool when possible, and keep recently played prompts out
of the next dive when the bank allows. Answer examples and sources are available
after each round.

Live at `/playground/bishop-dive/`. From `playground-app/`:

- `npm run dev`, then open http://localhost:3000/playground/bishop-dive/
- `npm test` validates the question bank and checks matching, timing, scoring and replay
- `npm run typecheck`, `npm run lint`, `npm run build`

## Layout

- `game/`: the engine, with no React. Timer and run flow (`engine.ts`), answer matching
  (`normalize.ts`, `matcher.ts`), tiers (`tiers.ts`), prompt rotation (`selection.ts`),
  saved progress (`storage.ts`), share text (`share.ts`) and bank validation (`validate.ts`).
- `content/`: the question bank, as typed data files in `content/prompts/`.
- `ui/`: React screens, the canvas world, the pixel Bishop and sound.
- `tests/`: Node tests, run by `npm test`.

## Adding prompts

Start with something students could remember from being at BE. School traditions,
clubs, teams and campus landmarks make good clues. Use archives to verify the deeper
answers and keep questions about one-time announcements or school paperwork out.

Add an entry to one of the files in `content/prompts/` (or a new file imported in
`content/index.ts`). Each prompt has an `id`, `category`, `prompt`, `restrictions`,
`explanation`, `sources` (URL and verification date) and `answers`. Write each answer as
`a(points, 'Canonical', ['aliases'], 'optional note')`. The points (10, 15, 30, 60, 85 or
100) set the tier. Every prompt needs at least two distinct answers at each score,
with twelve or more answers total. Treat spellings and nicknames as aliases. Use `ambiguous` for
inputs that could mean more than one answer, `misses` for plausible wrong answers worth
explaining, and `ignoreWords` for words players may leave off. `npm test` rejects duplicate
IDs, conflicting aliases, invalid points and missing sources. Prompts that aren't verified
yet go in `content/drafts.ts`, which the game never loads.

Rarity is an editorial ranking until real player data exists.

## Assets

- `assets/be-logo.svg`: the official Bishop England High School logo, downloaded unchanged
  (311 x 97) from behs.com on 2026-11-30:
  https://resources.finalsite.net/images/v1764422630/behscom/j3nfn8qp4osagzndf5le/logo.svg
- `fonts/`: VT323 and Silkscreen. Their SIL Open Font License notices ship with the
  export from [`public/bishop-dive/licenses/`](../../public/bishop-dive/licenses/).
- The Bishop sprite, scenery, school silhouette and icon are original pixel art in
  `ui/sprites.ts`, `ui/world.ts` and `icon.svg`.
