# Inventory Portal runtime

The canonical source is on Arrakis at:

`/Users/viveksundararaman/Library/Mobile Documents/com~apple~CloudDocs/Personal/Projects/inventory-portal`

Build and deploy there with `ops/mac.py`; the mini loads and runs images only.
This folder deliberately has no development Git checkout, test dependencies or
editable application source. Existing source/Git recovery archives and the
preserved Build 4 image are on Arrakis in private InventoryPortal recovery storage.

- `data/`: live SQLite inventory, all uploads, logs and private reports.
- `.env`: private settings; retain it and never print/commit it.
- `docker-compose.yml`: image-only service, persistent data and existing port 8000.
- `ops/`: operational helpers maintained in the canonical repository.
- `backups/`: retained legacy, migration, daily and pre-deployment snapshots.
- `release.json`, `backup-status.json`, `logs/`: deployment and backup evidence.

`local.inventory-portal.backup` checks hourly in simba's login session and creates
a daily SQLite/API-consistent snapshot plus all artifacts. Arrakis copies and
verifies those snapshots hourly when awake/connected. Automatic daily snapshots
retain seven daily dates, four weeks and three months; other recovery copies and
legacy backups remain preserved. No automatic live restore is performed.

Local status: `/usr/bin/python3 -B ops/remote.py status`.
From Arrakis: `/usr/bin/python3 -B ops/mac.py status` or `mini-status`.
Read the canonical `docs/OPERATIONS.md` before recovery or deployment.
