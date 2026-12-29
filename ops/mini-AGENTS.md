# Inventory Portal runtime

Owner approval is required before inspection or changes unless the current
session or a specific standing authorization already covers the operation.

This directory is runtime-only. The authoritative source and full Git history
are on Arrakis under Personal/Projects/inventory-portal in iCloud Drive. Read
that repository's AGENTS.md and docs/OPERATIONS.md for project work. Develop,
test and build on Arrakis and deploy from there with ops/mac.py. Do not create
a development checkout here or edit the application inside its image.

Preserve data/inventory.db, every upload, logs/reports, .env and all backups.
Never reset a database, remove retained photos, expose secrets, send paid AI
requests for verification or copy test data over live storage. Live restoration,
container replacement/restarts and network/configuration changes need explicit
operational approval. Never infer that an image rollback permits a data restore.

ops/remote.py and ops/install.py are installed operational dependencies. Maintain
their canonical sources on Arrakis first. Docker images contain the application
files needed to execute it. Keep port 8000 and the data mount unless an approved
task explicitly changes them. No automatic live restore is configured.
