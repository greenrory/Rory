import { access, cp, mkdir, rm } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { join } from 'node:path';

const root = fileURLToPath(new URL('../../', import.meta.url));
const destination = join(root, '_site');
const playgroundExport = join(root, 'playground-app', 'out');
const localPlayground = join(root, 'playground');
const staticEntries = [
  'CNAME', 'index.html', 'site-base.css', 'site.css', 'article.css', 'phil.js',
  'writing', 'essays', 'research', 'yt.html', 'styles.css', 'intentional-yt',
];

// Catch missing build inputs before replacing either generated directory.
await access(join(playgroundExport, 'index.html'));
await Promise.all(staticEntries.map((entry) => access(join(root, entry))));

// Live Server serves the repository root, so materialize the public route there too.
await rm(localPlayground, { recursive: true, force: true });
await cp(playgroundExport, localPlayground, { recursive: true });

await rm(destination, { recursive: true, force: true });
await mkdir(destination);
for (const entry of staticEntries) {
  await cp(join(root, entry), join(destination, entry), { recursive: true });
}
await cp(playgroundExport, join(destination, 'playground'), { recursive: true });
