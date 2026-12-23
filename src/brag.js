// Pure: shareable high-score links with a checksum. A fun seal for bragging among friends, not
// anti-cheat: the key lives in this file, so anyone who reads it can forge a link.
const SECRET = 'tidesson-1986-kosmotron16';

/** cyrb53: small, fast, well-mixed 53-bit string hash. */
function cyrb53(str, seed = 0) {
  let h1 = 0xdeadbeef ^ seed, h2 = 0x41c6ce57 ^ seed;
  for (let i = 0; i < str.length; i++) {
    const ch = str.charCodeAt(i);
    h1 = Math.imul(h1 ^ ch, 2654435761);
    h2 = Math.imul(h2 ^ ch, 1597334677);
  }
  h1 = Math.imul(h1 ^ (h1 >>> 16), 2246822507) ^ Math.imul(h2 ^ (h2 >>> 13), 3266489909);
  h2 = Math.imul(h2 ^ (h2 >>> 16), 2246822507) ^ Math.imul(h1 ^ (h1 >>> 13), 3266489909);
  return 4294967296 * (2097151 & h2) + (h1 >>> 0);
}

const sign = (body) => cyrb53(`${SECRET}|${body}`).toString(36);

/**
 * @param {{score:number, level:number, date:Date}} run
 * @returns {string} a URL hash like "brag-1n4x-i-mjb2k-abc123" (letters, digits and hyphens only)
 */
export function bragHash({ score, level, date }) {
  const day = Math.floor(date.getTime() / 86400000);
  const body = [score, level, day].map((n) => Math.max(0, Math.floor(n)).toString(36)).join('-');
  return `brag-${body}-${sign(body)}`;
}

/** @returns {{score:number, level:number, date:Date}|null} null for anything that does not check out */
export function readBrag(hash) {
  const m = /^#?brag-([0-9a-z]+)-([0-9a-z]+)-([0-9a-z]+)-([0-9a-z]+)$/.exec(String(hash || ''));
  if (!m) return null;
  const body = `${m[1]}-${m[2]}-${m[3]}`;
  if (sign(body) !== m[4]) return null;
  const [score, level, day] = [m[1], m[2], m[3]].map((x) => parseInt(x, 36));
  if (![score, level, day].every(Number.isFinite)) return null;
  return { score, level, date: new Date(day * 86400000) };
}

/** The brag as plain text, for portals such as itch.io where a link cannot carry the run into the game. */
export function bragText({ score, level, date }, pageUrl = '') {
  const text = `FUTURE DEFENDER · ${String(score).padStart(7, '0')} points · level ${level + 1} · ${date.toISOString().slice(0, 10)}`;
  return pageUrl ? `${text}\n${pageUrl}` : text;
}
