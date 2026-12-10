// SHS Z-Wave dictionary, format 2: parameters carry firmware ranges ("fv": [from, to))
// derived from the database's "$if": "firmwareVersion ..." conditions.
const {ConfigManager} = require('@zwave-js/config');
const fs = require('fs'); const path = require('path');
const OUT = process.argv[2];
// manual links checked by the SHS Doctor (its tools/dictionary-manuals.mjs keeps them here)
const MANUALS = (() => { try { return JSON.parse(fs.readFileSync(path.join(OUT, 'manuals.json'), 'utf8')); } catch { return {}; } })();
const CFG = path.dirname(require.resolve('@zwave-js/config/package.json')) + '/config/devices';
function fwKey(v){ const [a,b] = String(v).split('.').map(Number); return a*1000 + (b||0); }
function fwStr(k){ return Math.floor(k/1000) + '.' + (k%1000); }
function breakpoints(file, seen = new Set()) {
  if (seen.has(file)) return [];
  seen.add(file);
  let txt; try { txt = fs.readFileSync(file, 'utf8'); } catch { return []; }
  const out = [];
  for (const m of txt.matchAll(/firmwareVersion\s*(?:[<>]=?|===?|!==?)\s*"?(\d+\.\d+)/g)) out.push(fwKey(m[1]));
  for (const m of txt.matchAll(/"\$import"\s*:\s*"([^"#]+)/g)) {
    let ref = m[1];
    const f = ref.startsWith('~/') ? path.join(CFG, ref.slice(2)) : path.join(path.dirname(file), ref);
    out.push(...breakpoints(f, seen));
  }
  return out;
}
(async () => {
  const cm = new ConfigManager();
  await cm.loadDeviceIndex();
  const byFile = new Map();
  for (const e of cm.getIndex()) {
    if (!byFile.has(e.filename)) byFile.set(e.filename, []);
    byFile.get(e.filename).push(e);
  }
  const mans = new Map();
  let models = 0, params = 0, fwModels = 0, fails = 0;
  for (const [file, entries] of byFile) {
    const e0 = entries[0];
    const abs = path.isAbsolute(file) ? file : path.join(CFG, file);
    const bps = [...new Set(breakpoints(abs))].sort((a,b)=>a-b);
    // representative firmware points, limited to this file's own firmware window
    let lo = Infinity, hi = -Infinity, loStr = '0.0';
    for (const e of entries) {
      const mn = (e.firmwareVersion && e.firmwareVersion.min) || '0.0';
      const mx = (e.firmwareVersion && e.firmwareVersion.max) || '255.255';
      if (fwKey(mn) < lo) { lo = fwKey(mn); loStr = mn; }
      if (fwKey(mx) > hi) hi = fwKey(mx);
    }
    const pts = new Set([lo]);
    for (const b of bps) { for (const x of [b, b - 1]) if (x > lo && x <= hi) pts.add(x); }
    const points = [...pts].sort((a,b)=>a-b);
    const ptStr = k => (k === lo ? loStr : fwStr(k));
    const variants = new Map();   // key(def) -> { def, present:Set(point) }
    let d0 = null;
    for (const pt of points) {
      let d;
      try { d = await cm.lookupDevice(parseInt(e0.manufacturerId,16), parseInt(e0.productType,16), parseInt(e0.productId,16), ptStr(pt)); }
      catch { d = null; }
      if (!d) continue;
      d0 = d0 || d;
      if (d.paramInformation) for (const [k, v] of d.paramInformation) {
        const p = { n: k.parameter, l: v.label, s: v.valueSize, min: v.minValue, max: v.maxValue, d: v.defaultValue };
        if (k.valueBitMask) p.m = k.valueBitMask;
        if (v.unit) p.u = v.unit;
        if (v.description) p.ds = v.description;
        if (v.unsigned) p.us = 1;
        if (v.readOnly) p.ro = 1;
        if (v.writeOnly) p.wo = 1;
        if (v.purpose) p.pu = v.purpose;
        if (v.allowManualEntry === false) p.nm = 1;
        if (v.options && v.options.length) p.o = v.options.map(o => [o.value, o.label]);
        const key = JSON.stringify(p);
        if (!variants.has(key)) variants.set(key, { def: p, present: new Set() });
        variants.get(key).present.add(pt);
      }
    }
    if (!d0) { fails++; console.log("FAIL", file, JSON.stringify(entries.map(e=>e.firmwareVersion)), bps.map(fwStr).join(",")); continue; }
    const P = [];
    let anyFv = false;
    for (const { def, present } of variants.values()) {
      const inPts = points.filter(x => present.has(x));
      if (inPts.length === points.length) { P.push(def); params++; continue; }
      // contiguous ranges of presence -> one entry per range
      let i = 0;
      while (i < points.length) {
        if (!present.has(points[i])) { i++; continue; }
        let j = i; while (j + 1 < points.length && present.has(points[j + 1])) j++;
        const from = points[i] === lo ? null : fwStr(points[i]);
        const to = (j + 1 < points.length) ? fwStr(points[j + 1]) : null;
        P.push(Object.assign({}, def, { fv: [from, to] })); params++; anyFv = true;
        i = j + 1;
      }
    }
    P.sort((a,b) => a.n - b.n || (a.m||0) - (b.m||0));
    if (anyFv) fwModels++;
    const match = entries.map(e => {
      const m = { t: e.productType, i: e.productId };
      if (e.firmwareVersion && (e.firmwareVersion.min !== '0.0' || e.firmwareVersion.max !== '255.255')) m.fw = [e.firmwareVersion.min, e.firmwareVersion.max];
      return m;
    });
    const mk = e0.manufacturerId.toLowerCase();
    if (!mans.has(mk)) mans.set(mk, { mfr: mk, name: d0.manufacturer, devices: [] });
    const dev = { label: d0.label, desc: d0.description, match, params: P };
    // the maker's manual, when the database names one (a link only, never a guess)
    const manual = d0.metadata && d0.metadata.manual;
    if (typeof manual === 'string' && /^https?:\/\//i.test(manual.trim())) dev.man = manual.trim();
    // the SHS Doctor's checked links (manuals.json): a found link wins, a dead one goes
    const mkey = mk + '|' + dev.label;
    if (MANUALS.links && MANUALS.links[mkey]) dev.man = MANUALS.links[mkey];
    else if (dev.man && MANUALS.gone && MANUALS.gone[mkey] === dev.man) delete dev.man;
    mans.get(mk).devices.push(dev);
    models++;
  }
  fs.mkdirSync(path.join(OUT, 'manufacturers'), { recursive: true });
  const index = { source: 'Z-Wave JS device database (@zwave-js/config ' + require('@zwave-js/config/package.json').version + ', MIT licence)',
    built: new Date().toISOString().slice(0, 10), format: 2, manufacturers: {} };
  let total = 0;
  for (const [mk, m] of mans) {
    const fn = 'manufacturers/' + mk + '.json';
    const s = JSON.stringify(m);
    fs.writeFileSync(path.join(OUT, fn), s);
    total += s.length;
    index.manufacturers[mk] = { name: m.name, file: fn, models: m.devices.length, bytes: s.length };
  }
  fs.writeFileSync(path.join(OUT, 'index.json'), JSON.stringify(index, null, 1));
  console.log(`models ${models}, params ${params}, models with firmware-dependent params ${fwModels}, failed ${fails}, total ${(total/1024/1024).toFixed(1)} MB`);
})().catch(e => { console.error(e); process.exit(1); });
