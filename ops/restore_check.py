#!/usr/bin/env python3
"""Verify a private snapshot by booting a disposable, network-isolated local portal."""
import argparse
import json
import os
from pathlib import Path
import shutil
import subprocess
import tempfile
import time
import uuid

import remote

PROBE = r'''import csv,hashlib,io,json,pathlib,urllib.request
base='http://127.0.0.1:8000'
def get(route):
 with urllib.request.urlopen(base+route,timeout=10) as response:return response.read()
expected=EXPECTED_STATE
build=json.loads(get('/api/build')); stats=json.loads(get('/api/stats')); rows=json.loads(get('/api/components'))
assert stats['types']==expected['counts']['components'] and stats['units']==expected['units']
assert len(rows)==expected['counts']['components'] and b'Inventory Portal' in get('/')
assert len(list(csv.DictReader(io.StringIO(get('/api/export.csv').decode()))))==len(rows)
for path in pathlib.Path('/app/static').iterdir():
 if path.is_file():assert get('/static/'+path.name)==path.read_bytes()
refs=[row[key] for row in rows for key in ('image','image_back') if row.get(key)]
for ref in refs:
 assert hashlib.sha256(get(ref)).digest()==hashlib.sha256((pathlib.Path('/app/data/uploads')/ref.rsplit('/',1)[-1]).read_bytes()).digest()
with urllib.request.urlopen(base+'/api/events',timeout=5) as stream:
 assert b'event: inventory' in stream.readline()+stream.readline()+stream.readline()
print(json.dumps({'build':build['build_number'],'components':len(rows),'units':stats['units'],'photos_verified':len(refs),'static_assets':'all matched','csv':'passed','sse':'passed'}))
'''


def check(snapshot, image, expected_build=None):
    os.umask(0o077)
    manifest, before = remote.verify(snapshot)
    projection=remote.database_projection(snapshot/'data/inventory.db')
    subprocess.run(['docker', 'image', 'inspect', image], stdout=subprocess.DEVNULL, check=True)
    private = Path.home() / 'Library/Application Support/InventoryPortal/recovery'
    private.mkdir(parents=True, exist_ok=True, mode=0o700)
    restore = Path(tempfile.mkdtemp(prefix='restore-check-', dir=private))
    shutil.copytree(snapshot / 'data', restore / 'data')
    name = 'inventory-restore-' + uuid.uuid4().hex[:12]
    started = False
    success = False
    try:
        subprocess.run(['docker', 'run', '--pull', 'never', '-d', '--name', name, '--network', 'none',
            '--mount', 'type=bind,source=' + str(restore / 'data') + ',target=/app/data', image],
            stdout=subprocess.DEVNULL, check=True)
        started = True
        for _ in range(30):
            result = subprocess.run(['docker', 'exec', name, 'python', '-B', '-c',
                "import urllib.request; urllib.request.urlopen('http://127.0.0.1:8000/api/build',timeout=2)"], capture_output=True)
            if result.returncode == 0:
                break
            time.sleep(1)
        else:
            raise RuntimeError('Restored portal did not become ready')
        output = subprocess.check_output(['docker', 'exec', name, 'python', '-B', '-c',
            PROBE.replace('EXPECTED_STATE', repr(before))], text=True)
        checks = json.loads(output)
        if expected_build is not None and checks['build'] != expected_build:
            raise RuntimeError('Restored image has the wrong build number')
        preservation=remote.verify_database_preservation(projection,restore/'data/inventory.db',checks['build'])
        artifacts = {str(p.relative_to(restore)): remote.digest(p) for p in (restore / 'data').rglob('*')
                     if p.is_file() and p.name != 'inventory.db'}
        expected = {k: v for k, v in manifest['files'].items() if k.startswith('data/') and k != 'data/inventory.db'}
        if artifacts != expected:
            raise RuntimeError('Restored private artifacts changed')
        report = {'ok': True, 'checked_at': remote.now().isoformat(), 'snapshot': str(snapshot),
                  'image': image, 'state': remote.db_state(restore/'data/inventory.db'), 'checks': checks,
                  'preservation':preservation}
        remote.write_json(private / 'restore-verification.json', report)
        success = True
        return report
    finally:
        if started:
            subprocess.run(['docker', 'rm', '-f', name], stdout=subprocess.DEVNULL, check=False)
        if success:
            shutil.rmtree(restore)
        else:
            print('Isolated test copy retained for investigation:', restore)


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--snapshot', type=Path, required=True)
    parser.add_argument('--image', required=True)
    parser.add_argument('--expected-build', type=int)
    args = parser.parse_args()
    print(json.dumps(check(args.snapshot.resolve(), args.image, args.expected_build), indent=2))
