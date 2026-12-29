#!/usr/bin/env python3
"""Install runtime helpers; run --mini on the mini or --mac on the source Mac."""
import argparse
import os
from pathlib import Path
import plistlib
import shutil
import subprocess


def install(source, mini):
    os.umask(0o077)
    home = Path.home()
    if mini:
        root = home / 'Workspace/inventory-portal'
        destination = root / 'ops'
        label = 'local.inventory-portal.backup'
        program = ['/usr/bin/python3', '-B', str(destination / 'remote.py'), 'daily']
        names = ['remote.py']
    else:
        root = home / 'Library/Application Support/InventoryPortal'
        destination = root / 'bin'
        label = 'local.inventory-portal.backup-sync'
        program = ['/usr/bin/python3', '-B', str(destination / 'mac.py'), 'sync-backups']
        names = ['remote.py', 'mac.py', 'target.json']
    destination.mkdir(parents=True, exist_ok=True, mode=0o700)
    for name in names:
        if (source / name).resolve() != (destination / name).resolve():
            shutil.copy2(source / name, destination / name)
        os.chmod(destination / name, 0o600)
    log = root / 'logs'
    log.mkdir(exist_ok=True, mode=0o700)
    agents = home / 'Library/LaunchAgents'
    agents.mkdir(exist_ok=True)
    plist = agents / (label + '.plist')
    if plist.exists():
        raise RuntimeError('Agent already exists; inspect before replacing it: ' + str(plist))
    definition = {'Label': label, 'ProgramArguments': program, 'RunAtLoad': True,
                  'StartInterval': 3600, 'ProcessType': 'Background', 'Umask': 0o077,
                  'WorkingDirectory': str(root),
                  'StandardOutPath': str(log / (label + '.stdout.log')),
                  'StandardErrorPath': str(log / (label + '.stderr.log')),
                  'EnvironmentVariables': {'PATH': '/usr/bin:/bin:/usr/sbin:/sbin'}}
    plist.write_bytes(plistlib.dumps(definition))
    os.chmod(plist, 0o600)
    subprocess.run(['/bin/launchctl', 'bootstrap', 'gui/' + str(os.getuid()), str(plist)], check=True)
    print('Installed', label)


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    group = parser.add_mutually_exclusive_group(required=True)
    group.add_argument('--mini', action='store_true')
    group.add_argument('--mac', action='store_true')
    parser.add_argument('--source', type=Path, default=Path(__file__).resolve().parent)
    args = parser.parse_args()
    install(args.source, args.mini)
