// Build the SHS Z-Wave dictionary: one compact JSON per manufacturer + index
const {ConfigManager} = require('@zwave-js/config');
const fs = require('fs'); const path = require('path');
const OUT = process.argv[2];
const hex = n => '0x' + n.toString(16).padStart(4, '0');
(async () => {
  const cm = new ConfigManager();
  await cm.loadDeviceIndex();
  const idx = cm.getIndex();
  // group index entries by file (one file = one model, several type/id/fw matches)
  const byFile = new Map();
  for (const e of idx) {
    const k = e.filename;
    if (!byFile.has(k)) byFile.set(k, { mfr: e.manufacturerId, entries: [] });
    byFile.get(k).entries.push(e);
  }
  const mans = new Map();
  let models = 0, params = 0, fails = 0;
  for (const [file, g] of byFile) {
    const e0 = g.entries[0];
    let d;
    try {
      const fw = (e0.firmwareVersion && e0.firmwareVersion.min) || '0.0';
      d = await cm.lookupDevice(parseInt(e0.manufacturerId, 16), parseInt(e0.productType, 16), parseInt(e0.productId, 16), fw);
    } catch (err) { fails++; continue; }
    if (!d) { fails++; continue; }
    const P = [];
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
      P.push(p); params++;
    }
    const match = g.entries.map(e => {
      const m = { t: e.productType, i: e.productId };
      if (e.firmwareVersion && (e.firmwareVersion.min !== '0.0' || e.firmwareVersion.max !== '255.255')) m.fw = [e.firmwareVersion.min, e.firmwareVersion.max];
      return m;
    });
    const mk = e0.manufacturerId.toLowerCase();
    if (!mans.has(mk)) mans.set(mk, { mfr: mk, name: d.manufacturer, devices: [] });
    mans.get(mk).devices.push({ label: d.label, desc: d.description, match, params: P });
    models++;
  }
  fs.mkdirSync(path.join(OUT, 'manufacturers'), { recursive: true });
  const index = { source: 'Z-Wave JS device database (@zwave-js/config ' + require('@zwave-js/config/package.json').version + ', MIT licence)',
    built: new Date().toISOString().slice(0, 10), format: 1, manufacturers: {} };
  let total = 0, biggest = ['', 0];
  for (const [mk, m] of mans) {
    const fn = 'manufacturers/' + mk + '.json';
    const s = JSON.stringify(m);
    fs.writeFileSync(path.join(OUT, fn), s);
    total += s.length; if (s.length > biggest[1]) biggest = [mk + ' ' + m.name, s.length];
    index.manufacturers[mk] = { name: m.name, file: fn, models: m.devices.length, bytes: s.length };
  }
  fs.writeFileSync(path.join(OUT, 'index.json'), JSON.stringify(index, null, 1));
  console.log(`models ${models}, params ${params}, failed ${fails}, manufacturers ${mans.size}, total ${(total/1024/1024).toFixed(1)} MB, biggest ${biggest[0]} ${(biggest[1]/1024).toFixed(0)} KB`);
})().catch(e => { console.error(e); process.exit(1); });
