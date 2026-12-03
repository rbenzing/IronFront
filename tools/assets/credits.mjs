// The credits text shipped with the game, generated from the manifest so the
// attribution CC-BY requires can never drift from the licence records.
// Line endings are LF; the gate compares ignoring CRLF (Git may check it out that way).

export const CREDITS_PATH = 'public/models/CREDITS.txt';

const text = (v) => (typeof v === 'string' ? v : '');

export function buildCredits(manifest) {
  const lines = ['IRONFRONT - 3D model credits', '(generated from assets/manifest.json by npm run assets; do not edit)', ''];
  // Malformed entries are the gate's business; skip them here rather than throw.
  for (const e of manifest.assets.filter((a) => a && typeof a === 'object')) {
    lines.push(`${text(e.id)}: ${text(e.attribution)}`);
    lines.push(`  author ${text(e.author)}; licence ${text(e.license)}${text(e.licenseUrl) ? ` (${text(e.licenseUrl)})` : ''}`);
    if (text(e.sourceUrl)) lines.push(`  source ${text(e.sourceUrl)}`);
  }
  return `${lines.join('\n')}\n`;
}
