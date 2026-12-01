"""Builds libraries/catalog.json for SHS_ZWAVE_DICTIONARY from found.json.
Holds only facts (fingerprints, versions, pinned links to jgab's repos), no code."""
import json, os, re, time, datetime
SETTLE_DAYS = 14
found = json.load(open(os.environ.get('LIB_FOUND','found.json')))
# split parts of fibaroExtra (fibaroExtra_base.lua ...) are not the single library file
found = [e for e in found if not re.search(r'fibaroExtra_\w+\.lua$', e['path'])]
LICENSE = {'fibemu': 'MIT', 'plua': 'MIT', 'flua': 'MIT', 'TQAE': 'GPL-3.0', 'EventRunner5': 'none stated',
           'EventRunner6': 'MIT', 'EventRunner7': 'none stated'}
DETECT = {
  'fibaroExtra': {'version': r'fibaro\.FIBARO_EXTRA\s*=\s*["\']v?([\d.]+)["\']', 'also': None},
  'EventLib': {'version': r'local\s+_version\s*=\s*["\']([\d.]+)["\']', 'also': 'EventLib v'},
  'QwikChild': {'version': r'local\s+VERSION\s*=\s*["\']([\d.]+)["\']', 'also': '(?i)QwikAppChild|QwikChild'},
}
now = time.time()
catalog = {'v': 1, 'generated': datetime.date.today().isoformat(),
           'note': 'Facts only: fingerprints (sha256 of the text with LF line ends and no trailing spaces) '
                   'and pinned links to Jan Gabrielsson\'s repositories. No library code is copied here.',
           'settleDays': SETTLE_DAYS, 'libraries': []}
for name, detect in DETECT.items():
    versions = sorted([e for e in found if e['name'] == name], key=lambda e: e['ct'])
    # approved: the newest original that stayed unchanged for SETTLE_DAYS (or is that old now)
    approved = None
    for index, e in enumerate(versions):
        nxt = versions[index + 1]['ct'] if index + 1 < len(versions) else now
        if nxt - e['ct'] >= SETTLE_DAYS * 86400 and e['repo'] not in ('EventRunner5', 'EventRunner7') and LICENSE[e['repo']] != 'none stated':
            approved = e
    catalog['libraries'].append({
        'name': name,
        'detect': detect,
        'approved': None if approved is None else approved['sha'],
        'versions': [{
            'v': e['v'], 'sha': e['sha'], 'date': datetime.date.fromtimestamp(e['ct']).isoformat(),
            'repo': f"jangabrielsson/{e['repo']}", 'commit': e['commit'], 'path': e['path'],
            'license': LICENSE[e['repo']],
            'url': f"https://raw.githubusercontent.com/jangabrielsson/{e['repo']}/{e['commit']}/{e['path']}",
        } for e in versions],
    })
OUT = os.environ.get('LIB_CATALOG', 'libraries/catalog.json')
# keep the old date when nothing else changed (so a weekly run commits only real changes)
try:
    previous = json.load(open(OUT))
    if previous.get('libraries') == catalog['libraries']:
        catalog['generated'] = previous.get('generated', catalog['generated'])
except (OSError, ValueError):
    pass
json.dump(catalog, open(OUT, 'w'), indent=1)
for lib in catalog['libraries']:
    a = next(v for v in lib['versions'] if v['sha'] == lib['approved'])
    print(f"{lib['name']}: {len(lib['versions'])} originals; approved v{a['v']} of {a['date']} ({a['repo']} {a['path']} @ {a['commit'][:8]}, {a['license']})")
