# Playground

Run `npm ci` from `playground-app/` after cloning. Run `npm run build` there to create `../playground/` for Live Server, which serves the repository root. Rebuild after changing Playground. You can also run `npm run dev` and open `http://localhost:3000/playground/` for live reload while editing Playground.

- To add a project hosted elsewhere, add its HTTPS link and description to `app/projects.ts`.
- To add a project hosted within Playground, add `app/<slug>/page.tsx` and an entry with `href: '/<slug>/'` in the same list. Playground links are plain `<a>` tags, so each project loads with only its own styles.

Bishop Dive, the Bishop England trivia game, lives in `app/bishop-dive/`. See its README for how it works and how to add prompts.

The build also assembles the full site in `../_site/` for publishing.

The Pages workflow publishes `_site` on pushes to `main`. In the repository's **Settings → Pages**, set **Source** to **GitHub Actions** to enable it. Keep `rorygreen.co` as the custom domain.
