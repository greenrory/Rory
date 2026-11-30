# Rory Green's website

The homepage, writing archive, essays, research, and YouTube search page are static HTML. Playground is a Next.js app that exports static files under `/playground/`.

## Source map

| Source | Purpose |
| --- | --- |
| `index.html`, `writing/`, `essays/`, `research/` | Main site pages and their assets |
| `site-base.css`, `site.css`, `article.css` | Common layout, homepage and gallery styles, and shared article styles |
| `essays/_template/`, `essays/essay.css` | Starting point and styles for essays |
| `yt.html`, `styles.css`, `intentional-yt` | Existing YouTube utility and its legacy endpoint |
| `playground-app/` | Playground gallery and projects, including [Bishop Dive](playground-app/app/bishop-dive/README.md) |

## Local development

Use Node.js 24, npm, and Python 3.9 or later. Start from the repository root:

```sh
cd playground-app
npm ci
npm run build
python3 ../scripts/verify-site.py
```

Live Server can serve the repository root on port 5500. The build refreshes the generated `/playground/` folder for that setup and builds the full release in `_site/`. To work directly on Playground with live reload, see the [Playground README](playground-app/README.md).

## Checks and publishing

From `playground-app/`, run `npm run typecheck`, `npm run lint`, and `npm test` for the app. The site verifier checks links and assets in the assembled HTML, including links between the static pages and Playground.

The [Pages workflow](.github/workflows/pages.yml) runs these checks on pull requests to `main` and before publishing `_site`. In GitHub Pages settings, the publishing source is **GitHub Actions** and the custom domain is `rorygreen.co`. The [assembly script](playground-app/scripts/assemble-site.mjs) lists the static inputs to publish. Edit those sources and rebuild the generated output.
