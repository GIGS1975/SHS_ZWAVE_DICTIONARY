"""Every distinct version of jgab's libraries in every commit of his repos.
Library = recognised by content markers (not by file name)."""
import subprocess, re, hashlib, json, sys
import os
ROOT=os.environ.get('JGAB_REPOS','./jgab')  # folder with clones (full history) of jgab's repos
REPOS=['fibemu','plua','flua','TQAE','EventRunner5','EventRunner6','EventRunner7','QuickAppManager','HC3_mcp','hc3-vfs']
LIBS={
 'fibaroExtra': (re.compile(r'fibaro\.FIBARO_EXTRA\s*=\s*["\']v?([\d.]+)["\']'), None),
 'EventLib':    (re.compile(r'local\s+_version\s*=\s*["\']([\d.]+)["\']'), re.compile(r'EventLib v')),
 'QwikChild':   (re.compile(r'local\s+VERSION\s*=\s*["\']([\d.]+)["\']'), re.compile(r'QwikAppChild|QwikChild', re.I)),
}
def norm(text):
    return '\n'.join(l.rstrip() for l in text.replace('\r\n','\n').replace('\r','\n').split('\n')).rstrip()+'\n'
def sh(repo,*a):
    return subprocess.run(['git','-C',f'{ROOT}/{repo}',*a],capture_output=True,text=True,errors='replace').stdout
found={}
for repo in REPOS:
    commits=sh(repo,'rev-list','--all','--date-order','--format=%H %ct').split('\n')
    pairs=[c.split() for c in commits if c and not c.startswith('commit')]
    seen_blob=set()
    for h,ct in pairs:
        tree=sh(repo,'ls-tree','-r',h)
        for line in tree.split('\n'):
            if not line: continue
            meta,path=line.split('\t',1)
            if not path.endswith('.lua') and not path.endswith('.fqa'): continue
            blob=meta.split()[2]
            if blob in seen_blob: continue
            seen_blob.add(blob)
            low=path.lower()
            if not any(k in low for k in ('extra','event','qwik','child','lib')): continue
            text=sh(repo,'cat-file','-p',blob)
            for name,(ver,sig) in LIBS.items():
                m=ver.search(text)
                if not m or (sig and not sig.search(text)): continue
                if path.endswith('.fqa'): continue
                n=norm(text); sha=hashlib.sha256(n.encode()).hexdigest()
                key=(name,sha)
                e=found.get(key)
                if e is None or int(ct)<e['ct']:
                    found[key]={'name':name,'v':m.group(1),'sha':sha,'repo':repo,'commit':h,'path':path,'ct':int(ct),'size':len(n)}
    print(repo,'done',file=sys.stderr)
out=sorted(found.values(),key=lambda e:(e['name'],e['ct']))
json.dump(out,open(os.environ.get('LIB_FOUND','found.json'),'w'),indent=1)
from collections import Counter
for name in LIBS:
    vs=[e for e in out if e['name']==name]
    print(name,len(vs),'versions; marks:',sorted(Counter(e['v'] for e in vs).items(), key=lambda x:[int(p) if p.isdigit() else 0 for p in x[0].split('.')])[-8:])
