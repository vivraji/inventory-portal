#!/usr/bin/env python3
"""Run on the source Mac: build, deploy, check, or copy verified private backups."""
import argparse
from datetime import datetime, timezone
import fcntl
import hashlib
import json
import os
from pathlib import Path
import re
import shlex
import shutil
import subprocess
import sys
import time

sys.path.insert(0, str(Path(__file__).resolve().parent))
import remote

PRIVATE = Path.home() / 'Library/Application Support/InventoryPortal'
CONFIG = json.loads(Path(__file__).with_name('target.json').read_text())


def ssh_args():
    return ['ssh', '-o', 'BatchMode=yes', '-o', 'ConnectTimeout=10',
            '-o', 'ServerAliveInterval=15', '-o', 'ServerAliveCountMax=3',
            '-o', 'HostName=' + CONFIG['ssh_address'], CONFIG['ssh_alias']]


def remote_command(*args):
    return ['/usr/bin/python3', CONFIG['runtime_root'] + '/ops/remote.py', *args]


def run_remote(*args):
    text = subprocess.check_output(ssh_args() + [shlex.join(remote_command(*args))], text=True)
    return json.loads(text[text.find('{'):])


def local_source(source):
    paths = sorted(source.glob('*.py')) + sorted((source / 'static').rglob('*'))
    files = {str(p.relative_to(source)): remote.digest(p) for p in paths if p.is_file()}
    return hashlib.sha256(json.dumps(files, sort_keys=True).encode()).hexdigest()


def notify_failure(previous_ok):
    if previous_ok is not False:
        subprocess.run(['/usr/bin/osascript', '-e',
            'display notification "Backup copy failed or is stale. Run Inventory Portal backup status for details." with title "Inventory Portal backups"'],
            capture_output=True, check=False)


def sync_backups():
    PRIVATE.mkdir(parents=True, exist_ok=True, mode=0o700)
    status_path = PRIVATE / 'backup-sync-status.json'
    previous = json.loads(status_path.read_text()) if status_path.is_file() else {}
    try:
        # This copies all legacy backups too. There is deliberately no --delete.
        destination = PRIVATE / 'backups'
        destination.mkdir(exist_ok=True, mode=0o700)
        transport = shlex.join(ssh_args()[:-1])
        subprocess.run(['/usr/bin/rsync', '-a', '--partial', '--delay-updates',
                        '--exclude=.partial-*', '-e', transport,
                        CONFIG['ssh_alias'] + ':' + CONFIG['runtime_root'] + '/backups/',
                        str(destination) + '/'], check=True)
        state = run_remote('status')
        if not state['ok']:
            raise RuntimeError('Mini backup status is failed or stale')
        verified = previous.get('verified', {})
        candidates = [p for p in destination.glob('migration-to-mac-*') if (p / 'COMPLETE').is_file()]
        candidates += [p for _, p, _ in remote.completed(destination / 'managed')]
        checked = 0
        for snapshot in candidates:
            manifest_hash = remote.digest(snapshot / 'manifest.json')
            key = str(snapshot.relative_to(destination))
            stamp = verified.get(key, {})
            if stamp.get('manifest') != manifest_hash or time.time() - stamp.get('checked_at', 0) > 86400:
                remote.verify(snapshot)
                verified[key] = {'manifest': manifest_hash, 'checked_at': time.time()}
                checked += 1
        entries = remote.completed(destination / 'managed')
        keep = remote.retention_keep(entries)
        for _, path, meta in entries:
            if meta.get('label') == 'daily' and path not in keep:
                shutil.rmtree(path)
                verified.pop(str(path.relative_to(destination)), None)
        value = {'ok': True, 'checked_at': remote.now().isoformat(), 'verified': verified,
                 'snapshots_verified_this_run': checked, 'mini': state}
        remote.write_json(status_path, value)
        return value
    except Exception as error:
        value = dict(previous, ok=False, checked_at=remote.now().isoformat(),
                     error=type(error).__name__ + ': ' + str(error))
        remote.write_json(status_path, value)
        notify_failure(previous.get('ok'))
        raise


def check_status():
    path = PRIVATE / 'backup-sync-status.json'
    value = json.loads(path.read_text()) if path.is_file() else {'ok': False, 'error': 'No off-host backup has been verified'}
    if value.get('checked_at'):
        age = (datetime.now(timezone.utc) - datetime.fromisoformat(value['checked_at'])).total_seconds() / 3600
        value['sync_age_hours'] = round(age, 2)
        if age > 30:
            value.update(ok=False, error='Off-host verification is older than 30 hours')
    value.pop('verified', None)
    return value


def build(source, tag):
    # The existing suites use temporary storage and mocked providers.
    python = source / '.venv/bin/python'
    if not python.exists():
        raise RuntimeError('Create .venv with Python 3.12 and requirements-dev.txt first')
    subprocess.run([str(python), '-m', 'unittest', 'discover', '-s', 'tests', '-v'], cwd=source, check=True)
    tests = sorted(str(p.relative_to(source)) for p in (source / 'tests').glob('*.test.cjs'))
    subprocess.run(['node', '--test', *tests], cwd=source, check=True)
    subprocess.run(['docker', 'buildx', 'build', '--platform', 'linux/arm64', '--load',
                    '--tag', tag, '.'], cwd=source, check=True)
    return {'image': tag, 'source_manifest_sha256': local_source(source)}


def deploy(source, image):
    if not re.fullmatch(r'inventory-portal:[a-zA-Z0-9_.-]+', image):
        raise ValueError('Use a unique tagged inventory-portal image')
    manifest = local_source(source)
    build_number = json.loads((source / 'static/release-notes.json').read_text())[0]['build_number']
    # Compare packaged application files before any live operation.
    packaged = subprocess.check_output(['docker', 'run', '--rm', '--network', 'none',
        '--entrypoint', 'python', image, '-B', '-c', remote.SOURCE_PROBE], text=True).strip()
    if packaged != manifest:
        raise RuntimeError('Local image does not match the current application source')
    local_id = subprocess.check_output(['docker', 'image', 'inspect', image, '--format', '{{.Id}}'], text=True).strip()
    existing = subprocess.run(ssh_args() + [shlex.join([CONFIG['remote_docker'], 'image', 'inspect', image, '--format', '{{.Id}}'])],
                              text=True, capture_output=True)
    if existing.returncode == 0 and existing.stdout.strip() != local_id:
        raise RuntimeError('Remote tag already identifies another image; use a new unique tag')
    if existing.returncode not in (0, 1):
        raise RuntimeError('Unable to inspect remote images; deployment was not started')
    sender = subprocess.Popen(['docker', 'image', 'save', image], stdout=subprocess.PIPE)
    try:
        loaded = subprocess.run(ssh_args() + [shlex.join([CONFIG['remote_docker'], 'image', 'load'])],
                                stdin=sender.stdout, check=False)
        sender.stdout.close()
        code = sender.wait()
        if code or loaded.returncode:
            raise RuntimeError('Image transfer failed; deployment was not started')
    finally:
        if sender.poll() is None:
            sender.terminate()
            sender.wait()
    result = run_remote('deploy', '--image', image, '--build', str(build_number), '--source', manifest)
    remote.write_json(PRIVATE / 'last-deployment.json', result)
    sync_backups()
    return result


def main():
    os.umask(0o077)
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--source-root', type=Path, default=Path(__file__).resolve().parent.parent)
    sub = parser.add_subparsers(dest='action', required=True)
    sub.add_parser('sync-backups')
    sub.add_parser('status')
    sub.add_parser('mini-status')
    p = sub.add_parser('build')
    p.add_argument('--image', required=True)
    p = sub.add_parser('deploy')
    p.add_argument('--image', required=True)
    args = parser.parse_args()
    PRIVATE.mkdir(parents=True, exist_ok=True, mode=0o700)
    with (PRIVATE / '.mac-operations.lock').open('a') as lock:
        if args.action not in ('status', 'mini-status'):
            fcntl.flock(lock, fcntl.LOCK_EX | fcntl.LOCK_NB)
        if args.action == 'sync-backups':
            result = sync_backups()
            result = {k: v for k, v in result.items() if k != 'verified'}
        elif args.action == 'status':
            result = check_status()
        elif args.action == 'mini-status':
            result = run_remote('status')
        elif args.action == 'build':
            result = build(args.source_root, args.image)
        else:
            result = deploy(args.source_root, args.image)
    print(json.dumps(result, indent=2))
    return 0 if result.get('ok', True) else 1


if __name__ == '__main__':
    try:
        sys.exit(main())
    except Exception as error:
        print('Inventory Mac operation failed: ' + type(error).__name__ + ': ' + str(error), file=sys.stderr)
        sys.exit(1)
