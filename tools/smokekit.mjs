// Shared by the smoke tests: Kosmotron's test kit, set up for this game. `--dist` tests the release build instead of the
// sources, `--shots` saves screenshots.
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createSmoke } from 'kosmotron/smoke';

export const PROJECT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
export const DIST = process.argv.includes('--dist');
const smoke = await createSmoke({
  root: DIST ? path.join(PROJECT, 'dist/web') : PROJECT,
  block: ['https://fonts.googleapis.com/', 'https://fonts.gstatic.com/'], ignore: /ERR_FAILED|ERR_ABORTED|Failed to load resource/,
  shots: process.argv.includes('--shots') ? PROJECT : undefined,
});
export const { check, shot, portal } = smoke;

/** @param init script to run before the page's own  @param device Playwright context options */
export async function open(init, device, address) {
  const opened = await smoke.open({ init, device, address });
  if (!address) await opened.page.waitForFunction(() => window.__fd && window.__fd.ready === true, null, { timeout: 15000 }).catch(() => {});
  return opened;
}
/** Print the results and leave. */
export async function finish() {
  if (DIST) check('the release build loads nothing from other servers', smoke.external.size === 0, [...smoke.external].join(' '));
  await smoke.finish();
}
