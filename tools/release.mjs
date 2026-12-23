// Pure: turns the development page into the release page, and checks version tags.

const attr = (s) => s.replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;');

/** @param {string} html the development index.html */
export function releasePage(html, { version, pageUrl = '' }) {
  const swap = (pattern, text) => {
    if (!pattern.test(html)) throw new Error(`index.html has changed, tools/release.mjs cannot find ${pattern}`);
    html = html.replace(pattern, () => text);
  };
  swap(/<html lang="en">/, '<html lang="en" data-release>');
  swap(/<!-- build:cdn[\s\S]*?\/build:cdn -->/, '<link href="fonts.css" rel="stylesheet">');
  swap(/<meta name="claude:search"[^>]*>\n/, '');
  swap(/<meta name="fd-page" content="">/, `<meta name="fd-page" content="${attr(pageUrl)}">`);
  swap(/<span id="version"><\/span>/, `<span id="version"> &middot; V${attr(version)}</span>`);
  swap(/<script type="module" src="src\/main\.js"><\/script>/, '<script type="module" src="game.js"></script>');
  return html;
}

export function checkTag(tag, version) {
  if (tag !== `v${version}`) throw new Error(`Tag ${tag} does not match version ${version} in package.json. Create both at once with "npm version ${tag.replace(/^v/, '')}".`);
}
