/* Icon generator: writes assets/icon.svg (canonical) and, when Playwright is
 * available, renders assets/icon.png (512x512) from it.
 * Usage: node tools/make-icon.js
 */
const fs = require('fs');
const path = require('path');

const SVG = `<svg xmlns="http://www.w3.org/2000/svg" width="512" height="512" viewBox="0 0 512 512">
  <defs>
    <linearGradient id="bg" x1="0" y1="0" x2="1" y2="1">
      <stop offset="0" stop-color="#0b1220"/><stop offset="1" stop-color="#16233a"/>
    </linearGradient>
    <linearGradient id="cell" x1="0" y1="0" x2="0" y2="1">
      <stop offset="0" stop-color="#fbbf24"/><stop offset="0.55" stop-color="#f59e0b"/><stop offset="1" stop-color="#b45309"/>
    </linearGradient>
    <linearGradient id="cap" x1="0" y1="0" x2="1" y2="0">
      <stop offset="0" stop-color="#cbd5e1"/><stop offset="0.5" stop-color="#f8fafc"/><stop offset="1" stop-color="#94a3b8"/>
    </linearGradient>
    <linearGradient id="bar" x1="0" y1="0" x2="1" y2="0">
      <stop offset="0" stop-color="#22d3ee"/><stop offset="1" stop-color="#0891b2"/>
    </linearGradient>
  </defs>
  <rect width="512" height="512" rx="112" fill="url(#bg)"/>
  <ellipse cx="256" cy="404" rx="168" ry="16" fill="#000" opacity="0.35"/>
  <g>
    <rect x="112" y="168" width="80" height="216" rx="22" fill="url(#cell)"/>
    <rect x="216" y="168" width="80" height="216" rx="22" fill="url(#cell)"/>
    <rect x="320" y="168" width="80" height="216" rx="22" fill="url(#cell)"/>
    <rect x="132" y="150" width="40" height="26" rx="8" fill="url(#cap)"/>
    <rect x="236" y="150" width="40" height="26" rx="8" fill="url(#cap)"/>
    <rect x="340" y="150" width="40" height="26" rx="8" fill="url(#cap)"/>
    <rect x="96" y="140" width="320" height="18" rx="9" fill="url(#bar)"/>
    <rect x="96" y="392" width="320" height="18" rx="9" fill="url(#bar)"/>
    <rect x="216" y="206" width="80" height="6" rx="3" fill="#0b1220" opacity="0.25"/>
    <rect x="216" y="346" width="80" height="6" rx="3" fill="#0b1220" opacity="0.25"/>
  </g>
</svg>
`;

const assets = path.join(__dirname, '..', 'assets');
fs.mkdirSync(assets, { recursive: true });
fs.writeFileSync(path.join(assets, 'icon.svg'), SVG, 'utf8');
console.log('wrote assets/icon.svg');

(async () => {
  let chromium;
  try {
    chromium = require(process.env.PLAYWRIGHT_PATH || 'playwright').chromium;
  } catch (e) {
    console.log('Playwright not available - icon.png not re-rendered (SVG is the source).');
    return;
  }
  const browser = await chromium.launch();
  const page = await browser.newPage({ viewport: { width: 512, height: 512 } });
  await page.setContent('<html><body style="margin:0;background:transparent">' + SVG + '</body></html>');
  await page.screenshot({ path: path.join(assets, 'icon.png'), omitBackground: true });
  await browser.close();
  console.log('wrote assets/icon.png');
})();
