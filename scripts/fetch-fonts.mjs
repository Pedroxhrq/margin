// Optional maintenance helper. Fonts are bundled; normal use requires no network.
import { mkdir, writeFile } from 'node:fs/promises';
const directory = new URL('../assets/fonts/', import.meta.url);
await mkdir(directory, { recursive: true });
const files = [
  ['dm-sans.woff2', 'https://cdn.jsdelivr.net/npm/@fontsource-variable/dm-sans/files/dm-sans-latin-wght-normal.woff2'],
  ['jetbrains-mono.woff2', 'https://cdn.jsdelivr.net/npm/@fontsource-variable/jetbrains-mono/files/jetbrains-mono-latin-wght-normal.woff2'],
  ['DM-Sans-OFL.txt', 'https://raw.githubusercontent.com/google/fonts/main/ofl/dmsans/OFL.txt'],
  ['JetBrains-Mono-OFL.txt', 'https://raw.githubusercontent.com/google/fonts/main/ofl/jetbrainsmono/OFL.txt']
];
await Promise.all(files.map(async ([name, url]) => {
  const response = await fetch(url, { signal: AbortSignal.timeout(30000) });
  if (!response.ok) throw new Error(`${name}: HTTP ${response.status}`);
  const content = new Uint8Array(await response.arrayBuffer());
  if (name.endsWith('.woff2') && new TextDecoder().decode(content.slice(0, 4)) !== 'wOF2') throw new Error(`${name}: invalid WOFF2 file`);
  await writeFile(new URL(name, directory), content);
  console.log(`Saved ${name} (${content.length} bytes)`);
}));
