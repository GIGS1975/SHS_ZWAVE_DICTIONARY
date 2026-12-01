// SHS firmware catalog: built from the Z-Wave JS firmware update definitions
// (https://github.com/zwave-js/firmware-updates, MIT). Usage:
//   node buildfirmware.js <firmware-updates checkout> <output dir>
// Output: firmware/index.json + firmware/0xMMMM.json (one file per manufacturer).
// "$if" upgrade conditions ("firmwareVersion >= a && firmwareVersion < b") become
// "r": [from, to) ; null = open. Unknown condition forms are reported and skipped.
const JSON5 = require('json5'), fs = require('fs'), path = require('path');
const [SRC, OUT] = process.argv.slice(2);
function walk(d) {
  return fs.readdirSync(d, { withFileTypes: true }).flatMap(e => e.isDirectory() ? walk(path.join(d, e.name)) :
    (e.name.endsWith('.json') && !e.name.startsWith('_')) ? [path.join(d, e.name)] : []);
}
function cond(s) {
  if (!s) return null;
  let lo = null, hi = null;
  for (const part of s.split('&&').map(x => x.trim())) {
    let m;
    if ((m = part.match(/^firmwareVersion\s*>=\s*([\d.]+)$/))) lo = m[1];
    else if ((m = part.match(/^firmwareVersion\s*<\s*([\d.]+)$/))) hi = m[1];
    else return undefined;
  }
  return [lo, hi];
}
const mans = new Map();
let files = 0, ups = 0, skipped = 0;
for (const f of walk(path.join(SRC, 'firmwares'))) {
  const c = JSON5.parse(fs.readFileSync(f, 'utf8'));
  files++;
  const up = [];
  for (const u of c.upgrades) {
    const r = cond(u.$if);
    if (r === undefined) { skipped++; console.log('skip condition', f, u.$if); continue; }
    const fl = u.files || [{ target: u.target, url: u.url, integrity: u.integrity }];
    const e = { v: u.version, log: u.changelog,
      files: fl.map(x => { const o = { url: x.url, sha: String(x.integrity || '').replace(/^sha256:/, '') }; if (x.target) o.tg = x.target; return o; }) };
    if (r) e.r = r;
    if (u.region) e.reg = u.region;
    if (u.channel && u.channel !== 'stable') e.ch = u.channel;
    up.push(e); ups++;
  }
  const byMfr = new Map();
  for (const d of c.devices) {
    const mk = d.manufacturerId.toLowerCase().replace(/^0x/, '0x').padStart(6, '0');
    if (!byMfr.has(mk)) byMfr.set(mk, { brand: d.brand, model: d.model, match: [] });
    const m = { t: d.productType.toLowerCase(), i: d.productId.toLowerCase() };
    if (d.firmwareVersion) m.fw = [d.firmwareVersion.min, d.firmwareVersion.max];
    byMfr.get(mk).match.push(m);
  }
  for (const [mk, md] of byMfr) {
    if (!mans.has(mk)) mans.set(mk, { mfr: mk, brand: md.brand, models: [] });
    mans.get(mk).models.push({ model: md.model, file: path.relative(SRC, f), match: md.match, up });
  }
}
fs.mkdirSync(path.join(OUT, 'firmware'), { recursive: true });
let rev = '';
try { rev = require('child_process').execSync('git -C ' + JSON.stringify(SRC) + ' log -1 --format=%h_%cs').toString().trim(); } catch {}
const index = { source: 'Z-Wave JS firmware update definitions (github.com/zwave-js/firmware-updates ' + rev + ', MIT licence)',
  built: new Date().toISOString().slice(0, 10), format: 1, manufacturers: {} };
for (const [mk, m] of mans) {
  const fn = 'firmware/' + mk + '.json', s = JSON.stringify(m);
  fs.writeFileSync(path.join(OUT, fn), s);
  index.manufacturers[mk] = { brand: m.brand, file: fn, models: m.models.length, bytes: s.length };
}
// keep the old date when nothing else changed (so a weekly run commits only real changes)
try {
  const before = JSON.parse(fs.readFileSync(path.join(OUT, 'firmware', 'index.json'), 'utf8'));
  if (before.source === index.source && JSON.stringify(before.manufacturers) === JSON.stringify(index.manufacturers)) {
    index.built = before.built;
  }
} catch {}
fs.writeFileSync(path.join(OUT, 'firmware', 'index.json'), JSON.stringify(index, null, 1));
console.log(`files ${files}, upgrades ${ups}, skipped ${skipped}, manufacturers ${mans.size}`);
