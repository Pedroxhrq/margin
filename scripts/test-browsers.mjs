import { spawn } from 'node:child_process';
import { existsSync } from 'node:fs';
import path from 'node:path';

let preview;
const env = { ...process.env };
async function run(file, extra = {}) {
  await new Promise((resolve, reject) => {
    const child = spawn(process.execPath, [file], { env: { ...env, ...extra }, stdio: 'inherit', windowsHide: true });
    child.once('error', reject);
    child.once('exit', code => code === 0 ? resolve() : reject(new Error(`${file} exited with ${code}`)));
  });
}
try {
  if (process.argv.includes('--serve-dist')) {
    env.MARGIN_TEST_URL = 'http://127.0.0.1:4174/margin/';
    preview = spawn(process.execPath, ['scripts/serve.mjs', '--dist', '--port', '4174', '--base', '/margin/'], { stdio: 'inherit', windowsHide: true });
    let ready = false;
    for (let attempt = 0; attempt < 40; attempt++) {
      try { if ((await fetch(env.MARGIN_TEST_URL)).ok) { ready = true; break; } } catch { /* Wait for our preview. */ }
      await new Promise(resolve => setTimeout(resolve, 250));
    }
    if (!ready) throw new Error('The packaged preview did not start.');
  }
  const currencyOnly = process.argv.includes('--currency-only');
  if (!process.argv.includes('--cross-only') && !currencyOnly) for (const file of ['tests/browser.mjs', 'tests/localization.browser.mjs', 'tests/resizing.browser.mjs']) await run(file);
  for (const engine of ['chromium', 'firefox', 'webkit']) {
    const localBrowsers = path.resolve('.qa/browsers');
    const extra = { MARGIN_BROWSER: engine };
    if (engine !== 'chromium' && !env.PLAYWRIGHT_BROWSERS_PATH && existsSync(localBrowsers)) extra.PLAYWRIGHT_BROWSERS_PATH = localBrowsers;
    if (!currencyOnly) await run('tests/improvements.browser.mjs', extra);
    if (!currencyOnly) await run('tests/interactions.browser.mjs', extra);
    await run('tests/currency.browser.mjs', extra);
  }
} catch (error) { console.error(error.message); process.exitCode = 1; }
finally { preview?.kill(); }
