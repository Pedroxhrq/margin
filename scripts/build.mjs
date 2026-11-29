import { cp, mkdir, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const output = path.join(root, 'dist');
await mkdir(output, { recursive: true });
for (const file of ['index.html', 'themes.css', 'styles.css', 'appearance.js', 'app.mjs', 'canvas.mjs', 'columns.mjs', 'card-layout.mjs', 'line-order.mjs', 'menu-options.mjs', 'references.mjs', 'mentions.mjs', 'dom.mjs', 'history.mjs', 'storage.mjs', 'backups.mjs', 'exchange-rates.mjs', 'currency-conversion.mjs', 'i18n.mjs', 'math.mjs', 'model.mjs', 'icons.mjs', 'assets']) {
  await cp(path.join(root, file), path.join(output, file), { recursive: true });
}
await writeFile(path.join(output, '.nojekyll'), '');
console.log('Built Margin in dist/ — ready for GitHub Pages.');
