#!/usr/bin/env python3
"""Runtime operations. No application imports, provider calls, or live restores."""
import argparse
from contextlib import contextmanager, nullcontext
from datetime import datetime, timezone
import fcntl
import hashlib
import json
import os
from pathlib import Path
import re
import shutil
import sqlite3
import subprocess
import sys
import time
import urllib.request
import uuid

ROOT = Path('/Users/simba/Workspace/inventory-portal')
DOCKER = '/Applications/Docker.app/Contents/Resources/bin/docker'
CONTAINER = 'inventory-portal-inventory-1'
SOURCE_PROBE = """import hashlib,json,pathlib
r=pathlib.Path('/app'); p=sorted(r.glob('*.py'))+sorted((r/'static').rglob('*'))
d={str(f.relative_to(r)):hashlib.sha256(f.read_bytes()).hexdigest() for f in p if f.is_file()}
print(hashlib.sha256(json.dumps(d,sort_keys=True).encode()).hexdigest())
"""


def now():
    return datetime.now(timezone.utc)


def write_json(path, value):
    path = Path(path)
    path.parent.mkdir(parents=True, exist_ok=True, mode=0o700)
    temp = path.with_name(path.name + '.tmp-' + uuid.uuid4().hex)
    temp.write_text(json.dumps(value, indent=2) + '\n')
    os.chmod(temp, 0o600)
    os.replace(temp, path)


def digest(path):
    result = hashlib.sha256()
    with Path(path).open('rb') as stream:
        for block in iter(lambda: stream.read(1024 * 1024), b''):
            result.update(block)
    return result.hexdigest()


@contextmanager
def locked(root):
    with (root / '.operations.lock').open('a') as stream:
        fcntl.flock(stream, fcntl.LOCK_EX | fcntl.LOCK_NB)
        yield


def command(args, capture=False, env=None):
    result = subprocess.run(args, check=True, text=True, capture_output=capture, env=env)
    return result.stdout.strip() if capture else None


def db_state(path):
    con = sqlite3.connect(Path(path).resolve().as_uri() + '?mode=ro', uri=True, timeout=30)
    try:
        con.execute('PRAGMA query_only=ON')
        con.execute('BEGIN')
        if con.execute('PRAGMA integrity_check').fetchall() != [('ok',)]:
            raise ValueError('SQLite integrity check failed')
        if con.execute('PRAGMA foreign_key_check').fetchall():
            raise ValueError('SQLite foreign-key check failed')
        logical = hashlib.sha256()
        counts = {}
        for name, sql in con.execute("SELECT name,sql FROM sqlite_master WHERE type='table' ORDER BY name"):
            rows = con.execute('SELECT * FROM "' + name.replace('"', '""') + '"').fetchall()
            encoded = sorted(json.dumps(row, ensure_ascii=False) for row in rows)
            logical.update(json.dumps([name, sql, encoded], ensure_ascii=False).encode())
            counts[name] = len(rows)
        refs = [v for row in con.execute('SELECT image,image_back FROM components') for v in row if v]
        columns={r[1] for r in con.execute('PRAGMA table_info(components)')}
        if 'catalog_data' in columns:
            for front,back,raw in con.execute('SELECT image,image_back,catalog_data FROM components'):
                metadata=json.loads(raw or '{}')
                refs.extend(p for p in dict.fromkeys(metadata.get('photos',[])) if p and p not in (front,back))
        for value in refs:
            if not (Path(path).parent / 'uploads' / value.rsplit('/', 1)[-1]).is_file():
                raise ValueError('A referenced photograph is missing')
        return {'logical_sha256': logical.hexdigest(), 'counts': counts,
                'units': con.execute('SELECT COALESCE(SUM(quantity),0) FROM components').fetchone()[0],
                'photo_references': len(refs)}
    finally:
        con.close()


def database_projection(path):
    """Hash original columns/rows separately so reviewed additive migrations can be verified."""
    con=sqlite3.connect(Path(path).resolve().as_uri()+'?mode=ro',uri=True,timeout=30)
    try:
        con.execute('PRAGMA query_only=ON');con.execute('BEGIN')
        tables={}
        for name, in con.execute("SELECT name FROM sqlite_master WHERE type='table' ORDER BY name"):
            quoted='"'+name.replace('"','""')+'"'
            columns=[list(row) for row in con.execute('PRAGMA table_info('+quoted+')')]
            rows=sorted(json.dumps(list(row),ensure_ascii=False) for row in con.execute('SELECT * FROM '+quoted))
            tables[name]={'columns':columns,'row_count':len(rows),
                          'rows_sha256':hashlib.sha256(json.dumps(rows,ensure_ascii=False).encode()).hexdigest(),
                          'foreign_keys':[list(row) for row in con.execute('PRAGMA foreign_key_list('+quoted+')')]}
        return tables
    finally:con.close()


def verify_database_preservation(before, path, build):
    after=database_projection(path)
    additions={'columns':{},'tables':[]}
    allowed_columns={'components':{'catalog_data'}} if build==5 else {}
    allowed_tables={'intake_reviews','merge_events'} if build==5 else set()
    extra=set(after)-set(before)
    if extra-allowed_tables or set(before)-set(after):
        raise ValueError('Unexpected table additions or missing original tables')
    for table in extra:
        if after[table]['row_count']:
            raise ValueError('A new table contains unexpected startup data; inspect concurrent user actions')
    additions['tables']=sorted(extra)
    con=sqlite3.connect(Path(path).resolve().as_uri()+'?mode=ro',uri=True,timeout=30)
    try:
        con.execute('PRAGMA query_only=ON');con.execute('BEGIN')
        for name,old in before.items():
            old_columns={c[1]:c for c in old['columns']};new_columns={c[1]:c for c in after[name]['columns']}
            extra_columns=set(new_columns)-set(old_columns)
            if set(old_columns)-set(new_columns) or extra_columns-allowed_columns.get(name,set()):
                raise ValueError('Unexpected column change in '+name)
            if any(new_columns[column]!=value for column,value in old_columns.items()):
                raise ValueError('An original column definition changed in '+name)
            if old['foreign_keys']!=after[name]['foreign_keys']:
                raise ValueError('An original foreign-key contract changed')
            if extra_columns:
                additions['columns'][name]=sorted(extra_columns)
                for column in extra_columns:
                    info=new_columns[column]
                    if column!='catalog_data' or info[2].upper()!='TEXT' or info[3]!=1 or info[4]!="'{}'" or info[5]!=0:
                        raise ValueError('Unexpected reference-column definition')
                    quoted_name='"'+name.replace('"','""')+'"'
                    if con.execute('SELECT COUNT(*) FROM '+quoted_name+' WHERE catalog_data<>?',('{}',)).fetchone()[0]:
                        raise ValueError('New reference data was populated during migration; inspect concurrent user actions')
            names=','.join('"'+c[1].replace('"','""')+'"' for c in old['columns'])
            quoted='"'+name.replace('"','""')+'"'
            rows=sorted(json.dumps(list(row),ensure_ascii=False) for row in con.execute('SELECT '+names+' FROM '+quoted))
            actual=hashlib.sha256(json.dumps(rows,ensure_ascii=False).encode()).hexdigest()
            if actual!=old['rows_sha256'] or len(rows)!=old['row_count']:
                raise ValueError('Original data changed in '+name+'; never overwrite legitimate user edits')
        return {'original_fields_unchanged':True,'schema_additions':additions}
    finally:con.close()


def verify(snapshot):
    snapshot = Path(snapshot)
    if not (snapshot / 'COMPLETE').is_file():
        raise ValueError('Snapshot is incomplete')
    manifest = json.loads((snapshot / 'manifest.json').read_text())
    expected = set(manifest['files'])
    actual = {str(p.relative_to(snapshot)) for base in ('data', 'config')
              for p in (snapshot / base).rglob('*') if p.is_file()}
    if actual != expected:
        raise ValueError('Snapshot file list differs from its manifest')
    for relative, expected_hash in manifest['files'].items():
        path = (snapshot / relative).resolve()
        if snapshot.resolve() not in path.parents or path.is_symlink() or digest(path) != expected_hash:
            raise ValueError('Snapshot file verification failed')
    state = db_state(snapshot / 'data/inventory.db')
    if 'state' in manifest and state != manifest['state']:
        raise ValueError('Snapshot logical database state differs')
    return manifest, state


def completed(root):
    result = []
    for path in root.glob('*'):
        if not path.name.startswith('.') and path.is_dir() and (path / 'COMPLETE').is_file() and (path / 'manifest.json').is_file():
            meta = json.loads((path / 'manifest.json').read_text())
            result.append((meta['created_at'], path, meta))
    return sorted(result, key=lambda row: row[0], reverse=True)


def retention_keep(entries):
    """Keep daily dates, ISO weeks and months; never prune manual/deploy snapshots."""
    keep, days, weeks, months = set(), set(), set(), set()
    for created, path, meta in sorted(entries, key=lambda row: row[0], reverse=True):
        if meta.get('label') != 'daily':
            keep.add(path)
            continue
        date = datetime.strptime(created, '%Y%m%dT%H%M%SZ')
        day, week, month = date.date(), date.isocalendar()[:2], (date.year, date.month)
        if ((day not in days and len(days) < 7) or
                (week not in weeks and len(weeks) < 4) or
                (month not in months and len(months) < 3)):
            keep.add(path)
        days.add(day)
        weeks.add(week)
        months.add(month)
    return keep


def wait_health(build=None):
    failure = None
    for _ in range(30):
        try:
            with urllib.request.urlopen('http://127.0.0.1:8000/api/build', timeout=3) as response:
                value = json.load(response)
            if build is not None and value['build_number'] != build:
                raise ValueError('Unexpected running build')
            return value
        except Exception as error:
            failure = error
            time.sleep(1)
    raise RuntimeError('Portal health check failed: ' + type(failure).__name__)


def image_id():
    return command([DOCKER, 'inspect', CONTAINER, '--format', '{{.Image}}'], capture=True)


def env_digest():
    # Values stay in process memory; only the digest is retained.
    raw = command([DOCKER, 'inspect', CONTAINER, '--format', '{{json .Config.Env}}'], capture=True)
    values = sorted(v for v in json.loads(raw) if v.startswith(('ANTHROPIC_', 'OPENAI_')))
    return hashlib.sha256(json.dumps(values).encode()).hexdigest()


def backup(root, label, quiesce=False):
    if not re.fullmatch(r'[a-z0-9-]+', label):
        raise ValueError('Invalid snapshot label')
    backup_root = root / 'backups/managed'
    backup_root.mkdir(parents=True, exist_ok=True, mode=0o700)
    stamp = now().strftime('%Y%m%dT%H%M%SZ')
    destination = backup_root / (stamp + '-' + label + '-' + uuid.uuid4().hex[:6])
    partial = destination.with_name('.partial-' + destination.name)
    partial.mkdir(mode=0o700)
    previous = completed(backup_root)
    old = previous[0][1] if previous else None
    old_hashes = previous[0][2]['files'] if previous else {}
    was_running = command([DOCKER, 'inspect', CONTAINER, '--format', '{{.State.Running}}'], capture=True) == 'true'
    current_image = image_id()
    stopped = False
    try:
        if quiesce and was_running:
            command([DOCKER, 'stop', '--timeout', '30', CONTAINER])
            stopped = True
        (partial / 'data').mkdir()
        source = sqlite3.connect((root / 'data/inventory.db').as_uri() + '?mode=ro', uri=True, timeout=30)
        target = sqlite3.connect(partial / 'data/inventory.db')
        try:
            source.backup(target)
        finally:
            target.close()
            source.close()
        # Uploads have UUID names and the application retains old files. Snapshot
        # the DB first, then copy every artifact, including unreferenced uploads.
        for path in sorted((root / 'data').rglob('*')):
            relative = path.relative_to(root)
            if path.is_symlink():
                raise ValueError('Unexpected symlink in runtime data')
            if path.name.startswith('inventory.db'):
                continue
            out = partial / relative
            if path.is_dir():
                out.mkdir(exist_ok=True)
            elif path.is_file():
                out.parent.mkdir(parents=True, exist_ok=True)
                key = str(relative)
                if (old and str(relative).startswith('data/uploads/') and
                        old_hashes.get(key) == digest(path) and
                        (old / relative).is_file() and digest(old / relative) == old_hashes[key]):
                    os.link(old / relative, out)
                else:
                    shutil.copy2(path, out)
        config = partial / 'config'
        config.mkdir()
        for name in ('.env', 'docker-compose.yml', 'release.json'):
            if (root / name).is_file():
                shutil.copy2(root / name, config / name)
        state = db_state(partial / 'data/inventory.db')
        files = {str(p.relative_to(partial)): digest(p) for folder in ('data', 'config')
                 for p in sorted((partial / folder).rglob('*')) if p.is_file()}
        manifest = {'format': 1, 'created_at': stamp, 'label': label, 'image': current_image,
                    'mode': 'container-stopped' if stopped else 'sqlite-online-backup-then-artifacts',
                    'state': state, 'files': files}
        write_json(partial / 'manifest.json', manifest)
        (partial / 'COMPLETE').write_text(stamp + '\n')
        verify(partial)
        os.rename(partial, destination)
        write_json(root / 'backup-status.json', {'ok': True, 'checked_at': now().isoformat(),
                   'snapshot': str(destination), 'created_at': stamp})
        return destination
    except Exception as error:
        write_json(root / 'backup-status.json', {'ok': False, 'checked_at': now().isoformat(),
                   'error': type(error).__name__, 'partial': str(partial)})
        raise
    finally:
        if stopped:
            command([DOCKER, 'start', CONTAINER])
            wait_health()


def daily(root):
    try:
        entries = completed(root / 'backups/managed')
        if not entries or (now() - datetime.strptime(entries[0][0], '%Y%m%dT%H%M%SZ').replace(tzinfo=timezone.utc)).total_seconds() >= 23 * 3600:
            backup(root, 'daily')
        entries = completed(root / 'backups/managed')
        keep = retention_keep(entries)
        for _, path, meta in entries:
            if meta.get('label') == 'daily' and path not in keep:
                shutil.rmtree(path)
        return status(root)
    except Exception as error:
        write_json(root / 'backup-status.json', {'ok': False, 'checked_at': now().isoformat(),
                   'error': type(error).__name__})
        raise


def status(root):
    entries = completed(root / 'backups/managed')
    age = None
    if entries:
        age = (now() - datetime.strptime(entries[0][0], '%Y%m%dT%H%M%SZ').replace(tzinfo=timezone.utc)).total_seconds() / 3600
    last = json.loads((root / 'backup-status.json').read_text()) if (root / 'backup-status.json').is_file() else {}
    result = {'ok': age is not None and age < 30 and last.get('ok', False),
              'latest_snapshot_age_hours': round(age, 2) if age is not None else None,
              'managed_snapshots': len(entries), 'last_operation': last}
    return result


def deploy(root, image, build, source):
    if not re.fullmatch(r'inventory-portal:[a-zA-Z0-9_.-]+', image):
        raise ValueError('Use a tagged local inventory-portal image')
    info = json.loads(command([DOCKER, 'image', 'inspect', image], capture=True))[0]
    if info['Architecture'] != 'arm64' or info['Os'] != 'linux':
        raise ValueError('Expected a Linux ARM64 image')
    actual = command([DOCKER, 'run', '--rm', '--network', 'none', '--entrypoint', 'python',
                      image, '-B', '-c', SOURCE_PROBE], capture=True)
    if actual != source:
        raise ValueError('Packaged source differs from the source Mac')
    provider_settings = env_digest()
    old_image = image_id()
    recovery = backup(root, 'pre-deploy', quiesce=True)
    before=db_state(recovery/'data/inventory.db')
    projection=database_projection(recovery/'data/inventory.db')
    environment = dict(os.environ, PORTAL_IMAGE=image)
    command([DOCKER, 'compose', '--project-name', 'inventory-portal', '--project-directory', str(root),
             '-f', str(root / 'docker-compose.yml'), 'up', '-d', '--no-build', '--pull', 'never', 'inventory'], env=environment)
    running = wait_health(build)
    after = db_state(root / 'data/inventory.db')
    preservation=verify_database_preservation(projection,root/'data/inventory.db',build)
    if provider_settings != env_digest():
        raise RuntimeError('Provider configuration changed; preserved backup requires investigation')
    if image_id() != info['Id']:
        raise RuntimeError('Running image differs from the verified release')
    manifest = json.loads((recovery / 'manifest.json').read_text())
    photos = {k: v for k, v in manifest['files'].items() if k.startswith('data/uploads/')}
    for relative, expected in photos.items():
        if digest(root / relative) != expected:
            raise RuntimeError('A retained photograph changed during deployment')
    if digest(root / '.env') != manifest['files']['config/.env']:
        raise RuntimeError('Private configuration file changed during deployment')
    record = {'deployed_at': now().isoformat(), 'image': image, 'image_id': image_id(),
              'previous_image_id': old_image, 'source_manifest_sha256': source,
              'build': running, 'backup': str(recovery), 'logical_data_unchanged': preservation['original_fields_unchanged'],
              'full_database_fingerprint_unchanged':before==after, 'schema_additions':preservation['schema_additions'],
              'retained_photos_verified': len(photos), 'private_configuration_unchanged': True}
    write_json(root / 'release.json', record)
    return record


def main():
    os.umask(0o077)
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--root', type=Path, default=ROOT)
    sub = parser.add_subparsers(dest='action', required=True)
    p = sub.add_parser('backup')
    p.add_argument('--label', default='manual')
    p.add_argument('--quiesce', action='store_true')
    sub.add_parser('daily')
    sub.add_parser('status')
    sub.add_parser('list')
    p = sub.add_parser('verify')
    p.add_argument('snapshot', type=Path)
    p = sub.add_parser('deploy')
    p.add_argument('--image', required=True)
    p.add_argument('--build', type=int, required=True)
    p.add_argument('--source', required=True)
    args = parser.parse_args()
    with (nullcontext() if args.action in ('status', 'list') else locked(args.root)):
        if args.action == 'backup':
            result = {'snapshot': str(backup(args.root, args.label, args.quiesce))}
        elif args.action == 'daily':
            result = daily(args.root)
        elif args.action == 'status':
            result = status(args.root)
        elif args.action == 'list':
            result = [{'name': path.name, 'created_at': stamp} for stamp, path, _ in completed(args.root / 'backups/managed')]
        elif args.action == 'verify':
            meta, state = verify(args.snapshot)
            result = {'ok': True, 'files': len(meta['files']), 'state': state}
        else:
            result = deploy(args.root, args.image, args.build, args.source)
    print(json.dumps(result, indent=2))
    if isinstance(result, dict) and result.get('ok') is False:
        return 1
    return 0


if __name__ == '__main__':
    try:
        sys.exit(main())
    except Exception as error:
        print('Inventory operation failed: ' + type(error).__name__ + ': ' + str(error), file=sys.stderr)
        sys.exit(1)
