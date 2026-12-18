/* Build script: bundles src/*.js (sorted, skipping module scaffolding) into main.js.
 * Source files are authored as normal CommonJS modules for Node testing and
 * static analysis; lines tagged `@bundle-strip` are removed in the flat bundle
 * so it runs inside the Cindy browser sandbox (no require/module there).
 */
const fs = require('fs');
const path = require('path');

const NODE_EXPORT_BLOCK = `
/* ---- Node export surface (guarded; inactive in the Cindy sandbox) ---- */
if (typeof module !== 'undefined' && module.exports) {
  module.exports = {
    ENGINE_VERSION: ENGINE_VERSION,
    PLUGIN_VERSION: PLUGIN_VERSION,
    CELL_SPECS: CELL_SPECS,
    buildPlan: buildPlan,
    packCellsCompat: packCellsCompat,
    validatePackCompat: validatePackCompat,
    buildCellConnectionRows: buildCellConnectionRows,
    buildWiringModel: buildWiringModel,
    buildMechanicalModel: buildMechanicalModel,
    renderSvg: renderSvg,
    buildLabelSheetHtml: buildLabelSheetHtml,
    buildLabelCsv: buildLabelCsv,
    buildReadme: buildReadme,
    buildIndexHtml: buildIndexHtml,
    generatePdfReport: generatePdfReport,
    generateXlsx: generateXlsx,
    generateGlb: generateGlb,
    generateStl: generateStl,
    buildPackageFiles: buildPackageFiles,
    deterministicNotes: deterministicNotes,
    bytesToBase64: bytesToBase64,
    utf8Bytes: utf8Bytes
  };
}
`;

function build() {
  const srcDir = path.join(__dirname, 'src');
  const files = fs.readdirSync(srcDir)
    .filter(f => f.endsWith('.js'))
    .sort();
  let out = '/* Battery Pack Builder plugin — built from src/ by build.cjs (do not edit main.js directly) */\n';
  let moduleCount = 0;
  for (const f of files) {
    const raw = fs.readFileSync(path.join(srcDir, f), 'utf8');
    const stripped = raw
      .split(/\r?\n/)
      .filter(line => !line.includes('@bundle-strip'))
      .join('\n');
    out += '\n/* ---- ' + f + ' ---- */\n' + stripped.trim() + '\n';
    moduleCount++;
  }
  out += NODE_EXPORT_BLOCK;
  fs.writeFileSync(path.join(__dirname, 'main.js'), out, 'utf8');
  return { files, chars: out.length };
}

if (require.main === module) {
  const r = build();
  console.log('Built main.js from', r.files.length, 'modules,', r.chars, 'chars');
}

module.exports = { build };
