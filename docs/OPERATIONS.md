# Source, deployment and recovery

The authoritative repository is on Arrakis at
`/Users/viveksundararaman/Library/Mobile Documents/com~apple~CloudDocs/Personal/Projects/inventory-portal`.
Keep development, tests, build definitions, Git history and operational helper
sources here. The mini hosts deployed images and persistent runtime files.

The mini runtime remains `/Users/simba/Workspace/inventory-portal`:

| File/directory | Purpose |
| --- | --- |
| `data/inventory.db` | Components, permanent-number ledger, review history and decisions |
| `data/uploads/` | Every saved photograph, including retained unreferenced files |
| `data/logs/`, `data/reports/` | Private diagnostics and reports |
| `.env` | Existing private provider configuration; never commit or print it |
| `docker-compose.yml` | Image-only runtime definition; existing data mount and port 8000 |
| `ops/remote.py` | Installed operational helper, maintained in this repository |
| `backups/` | Existing legacy backups, migration recovery copy and managed snapshots |
| `release.json`, `backup-status.json`, `logs/` | Deployment evidence and backup status |

Application source remains inside its Docker image as required to run Python and
serve assets. The mini has no development checkout after migration.

## Connection and access

`ops/target.json` uses the existing SSH alias/key/host-key checks and the stable
Tailscale address `100.111.66.16`. It does not change the system SSH configuration,
network grants, routes or portal exposure. The saved SSH alias's LAN address
`10.0.0.54` was stale during migration; Tailscale reported the mini at `10.0.0.52`.
HTTP port 8000 retains trusted-home-network access. On 2026-12-30 the owner
approved private VPN HTTPS at https://mahdi-home-vpn.tail94fad6.ts.net:8445/
for Arrakis and the owner iPhone only, using Tailscale Serve to loopback port
8000. Connect Tailscale before using that URL outside home. Funnel is off.
The application was not redeployed or restarted for this access change.

## Build and deployment from this Mac

Obtain owner approval before each live deployment, per AGENTS.md. From this
repository, with Colima running and the local Python environment prepared:

```sh
colima start
.venv/bin/python ops/mac.py build --image inventory-portal:build-N-COMMIT
.venv/bin/python ops/restore_check.py --snapshot '/absolute/private/snapshot' --image inventory-portal:build-N-COMMIT --expected-build N
.venv/bin/python ops/mac.py deploy --image inventory-portal:build-N-COMMIT
```

Replace the image tag, snapshot path and build number with the intended release.
The build command runs Python and JavaScript tests and builds Linux ARM64 locally.
Run `npm run test:layout` before releases that change the interface. The restore
check mounts a disposable copy, uses no provider keys, disables networking and
verifies inventory, photo bytes, static assets, CSV and SSE. It never mounts live
data or changes the chosen snapshot.

The deploy command verifies packaged application files against this Mac's source,
transfers the image over SSH, retains the previous image reference, takes a
consistent pre-deployment backup, and applies Compose with `--no-build --pull never`.
It checks Build API, database integrity/logical state and provider-setting hashes,
records the result, and copies/verifies backups on this Mac. No database is uploaded
from this Mac to the mini. New releases must use unique tags; do not overwrite tags
that are already referenced by a deployment/recovery record.

Operational helper or Compose changes also originate here. Install reviewed
`ops/remote.py` updates into the mini's existing `ops/` directory and validate a
changed Compose file before replacing its runtime copy; preserve `.env`. Update
the private installed Mac helper copies from this repository after helper changes.
Application deployment alone does not distribute changed operational helpers.

Build 5 requires the reviewed helper updates before its approved deployment:
source verification now includes every root Python module, and backup validation
includes retained reference photos. The deployment/recovery projection permits
only Build 5's exact additive metadata column and initially empty intake/merge
tables; it still requires every original column definition, row and value to
match. A whole-database hash can change during this schema migration, so record
both original-data preservation and full-schema equality. Unexpected schema or
data changes fail verification. Install helpers only with deployment approval.
The installed mini/Mac copies were upgraded from canonical source during the
approved Build 5 deployment; their previous versions were retained privately.

Initial migration reuses `inventory-portal:preserved-build4-8cc7005`, the exact
previous running image. `requirements-runtime.lock` captures that runtime's
installed packages for subsequent full local rebuilds. The initial migration keeps
Build 4 because application files and behavior have not changed.

If application startup fails, inspect `release.json`, the retained image IDs and
the pre-deployment backup before recovery. No automatic data restore or schema
rollback runs. A source/image rollback does not imply that an old schema is safe.
Legitimate user edits during checks are never overwritten to force preservation.

## Automatic backups and status

The mini's user LaunchAgent `local.inventory-portal.backup` checks hourly and
creates a snapshot once its most recent managed snapshot is at least 23 hours old.
It uses SQLite's online backup API, then copies all private artifacts. UUID photo
filenames and retained old uploads make DB-first photo capture safe with this
application. No daily portal stop is needed. Pre-deployment backups stop/restart
only this portal for a stronger consistent recovery boundary.

Each snapshot contains `data/`, private recovery configuration, a checksum
manifest and a completion marker. Integrity, foreign keys, referenced-photo
existence and every file hash are checked before publication. Partial snapshots
are excluded from listings/copying. Uploads can share hardlinks between completed
snapshots; live uploads are always separate. Never edit a snapshot in place.

Automatic daily snapshots retain the latest seven distinct daily dates, four
ISO weeks and three calendar months. One snapshot may satisfy several periods.
Migration, manual and pre-deployment snapshots and all older legacy backups are
preserved independently; the daily retention job never prunes them.

This Mac's `local.inventory-portal.backup-sync` checks hourly and at login. It
copies backups over the existing SSH connection with no mirror deletion, verifies
new snapshots and rechecks file hashes daily, and applies daily retention locally.
The private destination is outside iCloud and Git:

`~/Library/Application Support/InventoryPortal/backups/`

Original source/Git and Build 4 image recovery archives are under the sibling
`recovery/` directory. This Mac also holds a current source Git bundle there.
The parent directory is owner-only; recovery configurations can contain keys.
Never attach, commit or publish these private backups.

```sh
/usr/bin/python3 -B ops/mac.py status
/usr/bin/python3 -B ops/mac.py mini-status
/usr/bin/python3 -B ops/mac.py sync-backups
```

Status fails if backup or copying failed, or verification is older than 30 hours.
Local copy failures submit a macOS notification once per failure transition;
delivery depends on Notification/Focus settings. Logs and status JSON remain
under the respective runtime roots. Scheduled jobs require their user's login
session. This Mac cannot copy while asleep/offline and catches up on subsequent
runs; the mini continues its own backups while its runtime/session is available.
Two Macs provide independent device copies, not protection against a loss of both
machines. No external/off-site backup service has been configured.

## Recovery

First run the isolated restore check above against a verified snapshot and its
matching retained image. Use `docker image load -i` on the private saved image
archive when the image is missing locally. The check validates every recorded
artifact, all tables and permanent numbering, and serves every referenced photo.
Its successful report is private `recovery/restore-verification.json`.

A live restore requires explicit approval. Preserve the mini's then-current data
and configuration, stop only the inventory container, restore the verified entire
`data/` tree and required private configuration, then start its matching image and
repeat preservation/HTTP checks. Never replace live data with an untested copy or
use CSV as a full backup; CSV omits photos and review/decision history.

The migration-specific checklist and verified results are in [DEPLOYMENTS.md](DEPLOYMENTS.md).
