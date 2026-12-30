# Inventory Portal

Electronics and microcontroller inventory hosted on a Mac mini and used from Mac
and iPhone. FastAPI, SQLite, vanilla JavaScript/CSS and Docker Compose keep records,
photographs and review history in local persistent storage.

**Access:** [Mini loopback](http://localhost:8000) · [Home network](http://mahdi.local:8000) · [Private VPN HTTPS](https://mahdi-home-vpn.tail94fad6.ts.net:8445/).
The Mac's current local hostname is `Mahdi`. An IP address also works:
`http://YOUR_MAC_LAN_IP:8000`. Devices must be on the trusted home network, and
Bonjour/mDNS must resolve `.local` for LAN access. Outside home, connect Tailscale
on the approved Mac or iPhone and use the private VPN HTTPS link.

**No authentication:** anyone who can reach the service can view and modify
inventory and make configured AI requests. Do not publish port 8000 to the internet.
The Mac mini must remain running and connected. Owner-approved private Tailscale
HTTPS access was enabled on 2026-12-30 for Arrakis and the owner iPhone only;
public Funnel remains off. Existing LAN access is preserved.

## Documentation and release status

- [Project specification](docs/PROJECT_SPEC.md): architecture, contracts and roadmap.
- [Release notes by build](docs/RELEASE_NOTES.md): feature history from the packaged manifest.
- [Deployment history](docs/DEPLOYMENTS.md): verified deployments and recovery references.
- [Contributor instructions](AGENTS.md): preservation, tests and approval rules.

The Mac mini runs **Build 11**, deployed on 2026-12-30 as
`inventory-portal:build11-saved-identify-20261230-candidate1`. Saved-item
identification enrichment requires high-confidence Gemini plus a corroborating
independent high/medium review. See [deployment evidence](docs/DEPLOYMENTS.md).

Build 7 fixed a critical matching error that could overwrite a negative/incomplete AI finding with a
confident related label. Different functions are excluded; differences alone do
not prove a shared family. Failed/disagreeing reviews remain unconfirmed and
combined confidence cannot exceed the weaker reviewer. Only high-confidence exact
or related results appear as matches. Excluded and unresolved comparisons are
collapsed separately, with failures shown explicitly when inspected.
Saved reviews are re-evaluated without new AI calls or rewriting their original
evidence. **Recover last comparison · no AI charge** restores the latest completed
draft; a merged arrival cannot add quantity twice. Conflicting metadata is flagged
for review and is never silently changed. Live Chromium/WebKit checks opened all
107 pre-deployment saved components and verified every detail and populated edit
field at desktop and phone widths. Build 8 then blocked reuse of an arrival
already saved separately. Post-deployment checks verified every component card
and edit form then present (111 components, 1166 units) at desktop and phone
widths. See [deployment evidence](docs/DEPLOYMENTS.md).

Build 11 allows a high-confidence Gemini Identify plus a corroborating independent
high/medium reviewer to enrich a saved item.
It adds exact manufacturer markings and fills missing identity fields without
changing stock or replacing existing identity fields/notes. Other Identify results
remain suggestions. Comparisons and stock merges still require review.

Build numbers identify application releases, not individual Docker rebuilds or
documentation commits. The footer shows the server's packaged build
on Mac and iPhone; select it to read the release history. `/api/build` and
`/api/releases` return the same packaged metadata without depending on Git being
installed in the container. Inventory reads do not depend on build lookup success.

## Source, setup and deployment

This repository on Arrakis is the authoritative source. The Mac mini keeps only
the deployed image, persistent private data/configuration, backups and operational
helpers at `/Users/simba/Workspace/inventory-portal`. Future builds and deployments
are initiated here. The source and complete Git history were migrated from the
mini, including the newer `feat/bin-lookup` work absent from GitHub main.

See [operations and recovery](docs/OPERATIONS.md) for the full workflow. With
Colima running on this Mac, use a unique image tag and the intended build number:

```sh
.venv/bin/python ops/mac.py build --image inventory-portal:build-N-COMMIT
.venv/bin/python ops/mac.py deploy --image inventory-portal:build-N-COMMIT
```

Run the isolated restore check documented in the operations guide before applying
a release. The mini uses Docker Desktop and image-only Compose; it never builds
or pulls application source. The initial migration reuses the exact running
Build 4 image. Port 8000, the existing data path and provider settings are retained.
The mini's verified LAN address during migration was `10.0.0.52`; operational SSH
uses its existing stable Tailscale address without changing the system SSH alias.

**For an existing deployment, obtain explicit owner approval before building,
starting, stopping, restarting or recreating its containers to apply changes.**
Prepare and test changes on a feature branch first, inspect Git status, retain the
previous image, and take a consistent full backup before replacement. Do not
change Docker configuration, environment settings or network access implicitly.
See [deployment safeguards](docs/DEPLOYMENTS.md#deployment-and-recovery-safeguards).

`./data/` is mounted at `/app/data`; container recreation preserves it. No sample
inventory is inserted. Never delete or reset this directory as a setup shortcut.

## Inventory, search and comparison

- Create, edit and delete component records; keep descriptive metadata, quantities,
  storage, projects, vendor, price and datasheet URL.
- Permanent `INV-000001`-style inventory numbers supplement UUIDs. Numbers survive
  edits/restarts and are not reused after deletion; cards, forms, comparisons,
  search and CSV expose them.
- Search all textual/numeric metadata, including notes/description, category,
  manufacturer, model, vendor, storage, project, dates and inventory numbers.
  Partial terms work: `photo` finds `photoresistor`, `Amaz` finds `Amazon`; common
  typos such as `phoot`, `phto` and `Amzon` are supported. Multiword queries can
  match across fields. Category and location filters still apply. Search does not
  inspect photo pixels or upload paths and does not call AI providers.
- Enter `03` in **Bin number** to see all components at `03`, `Bin 03` or
  `Drawer A / Bin 03`. The lookup uses existing storage locations and combines with
  the other filters. Enter the bin number as written, including any leading zeros.
- Enter `a1a2` in **Bin number** or **Storage location** to format it as `A-1A.2`.
  Search for `A-1A` to see both slots. Expand **Open bins** to see unassigned
  slots in rack A, columns 1–5, rows A–E. Each bin has slots `.1` and `.2`.
  Any saved component assigned to a slot occupies it, including at zero stock.
  A parent location without a slot suffix is flagged when a slot could be occupied.
  To move a part, edit its storage location and save. Open bins updates in the
  current portal and on other connected devices. A slot opens after its last
  assigned component moves or is removed.
- Build 3 adds full-size photo viewing to component details. Tap a photo to
  fit it to the screen, or choose **Original size** to inspect it at full
  resolution. Cards and linked components open read-only. The
  **Use case / example** appears near the top, and **Edit component** opens the
  form to add an example, change details or replace a photo.
- Browse the collapsible, searchable **Categories** list with item counts in
  the desktop sidebar. The category dropdown offers the same inventory filtering
  on phone and desktop.
- Categories use readable Title Case with spaces (`Sensor Module`), preserving
  acronyms such as USB, LEDs, ICs and I2C. Case/spacing variants share a filter label;
  distinct functional subcategories are retained.
- New records default to quantity 1 and low-stock threshold 1. A positive threshold
  alerts when quantity is at or below it; explicit zero disables the alert.
  Existing thresholds are preserved.
- Select **Compare** on two saved cards, then **Compare selected**. The responsive
  view highlights different fields and includes front/back photographs. Similar-save
  warnings also offer comparison with an unsaved draft.
- Stock/status and Compare controls align across each row of cards despite long
  names, wrapped categories or expanded similar-item lists.
- Export CSV from the menu. CSV contains metadata and image references, not photo
  bytes or complete review/decision history; it is not a full backup.

## Photos and AI identification

Store primary front/back photographs per component, up to 10 MiB
each, in JPEG, PNG, WebP or HEIC format. Clearing a slot or deleting a component
retains the underlying files. Photo cleanup requires separate explicit permission.

**Identify only** combines 1–6 JPEG/PNG/WebP views of the same component, at most
10 MiB each and 20 MiB total. Add temporary close-ups under **Additional photos for
AI identification**; they are not saved unless chosen as front/back. HEIC can be
stored but must be converted before identification. Dedicated camera capture,
HEIC conversion and physical iPhone camera verification remain planned.

Legacy identification tries Gemini first when configured, then Claude with OpenAI backup,
request failure, timeout or unusable output. Low confidence alone does not trigger
a second call. The UI discloses routing and labels the provider and fallback reason.
Ordinary photo storage stays local; only the explicit Identify action sends photos.

AI prefills name, category, manufacturer, model and notes for review. Empty
suggestions preserve existing form fields. Quantity, storage, project, vendor,
price and datasheet remain user-controlled. Identification alone does not save a
record. Verify physical markings and electrical specifications before use.

All providers use a structured metadata contract, validated on the server:

| Field | Maximum characters |
| --- | ---: |
| Name | 180 |
| Category | 80 |
| Manufacturer / model | 120 each |
| Notes | 5000 |
| Uncertainty | 2000 |

Unknown descriptive metadata is blank. Confidence is high, medium, low or unknown.
Overlong labels are shortened with full suggestions retained in notes when limits
allow; unusable results are rejected. Save validation names the field and constraint
while keeping unsaved values and photo choices available for correction/retry.

## Build 5: precise intake, merging and use cases

The component form starts with name, quantity, storage and photos, followed by
identity, description and use cases. Detailed identity and purchasing/project
fields are collapsible. Every existing field remains available.

**Identify and compare** explicitly saves the selected original views as references
and sends metadata and prepared image copies to configured providers. The catalog
identity scan considers all records, then compares up to 16 shortlisted candidates
in visual batches. Candidate cards show inventory numbers, bins and quantities.
When multiple keys are configured, independent Gemini/Claude/OpenAI comparison is
enabled by default. Gemini leads wording and the base result; any configured
reviewer failure or disagreement keeps the result unresolved and blocks a merge.
ESP32-C5/C6 are different; C3 DevKit/Mini are related with separate stock. Specific
board/SKU evidence and photographs on both sides are required for exact merges.

Only an explicit exact-match **Merge** preview/confirmation changes existing stock.
It adds the entered quantity once, keeps the existing inventory number and bin,
and proposes a polished description. A different incoming bin requires confirming
that those added units will be placed in the existing bin; otherwise save a
separate entry. Stale target/draft checks prevent outdated confirmations. Original
descriptions, complete old/new snapshots, labels and all original photo references
remain in arrival history/reference details. Changing primary photos does not
delete these originals. Reference uploads remain on disk even after cancellation.

**Research use cases** explicitly makes paid native web/GitHub search calls, seeks
6–12 supported applications where evidence permits, and previews requirements,
limitations, compatibility caveats and retrieved HTTPS references. Append only
after review; existing use-case text is retained. The field supports 30,000
characters. Generated links absent from search evidence are rejected. Source
retrieval is recorded, but claims and hardware compatibility still need review.
This action sends identifying metadata and manufacturer labels; ordinary edits
do not send data. Account/model search availability has only been mocked in tests.
Use-case research and comparison may make multiple paid calls; failures leave
stock unchanged. Recover a saved intake status before starting a new paid review.

The build link is visible at the top and footer and opens the packaged release
notes. Existing metadata-only selected-component reviews remain a separate workflow.

## AI configuration

Copy the names in [.env.example](.env.example) into the private runtime `.env`,
keeping existing values. The Gemini key belongs in the mini's private runtime
configuration only. Never paste keys into chat or commit them. API use requires
provider billing.

| Setting | Current default / purpose |
| --- | --- |
| `GEMINI_API_KEY` | Gemini primary reviewer and grounded research; optional until configured |
| `GEMINI_MODEL` | `gemini-4-carbon`, the lead structured multimodal model |
| `ANTHROPIC_API_KEY` | Claude identification and optional independent reviews |
| `ANTHROPIC_MODEL` | `claude-sonnet-5-5` |
| `ANTHROPIC_WORKSPACE_ID` | Optional workspace routing for a key that needs it |
| `OPENAI_API_KEY` | Identification backup and optional independent reviews |
| `OPENAI_MODEL` | `gpt-4.1-mini` |

Gemini receives the same selected component metadata and photos as the other
configured reviewers. Use-case research uses Gemini for both Search grounding and
structured synthesis, with Claude as its only fallback and no OpenAI fallback.
The result includes cited URLs. Compose passes these settings; changes take effect
after an approved container recreation.
Model availability depends on each account. Automated tests mock all providers
and use no real keys.

## Similarity links and AI reclassification

Automatic matching is local and advisory: part/model numbers, normalized names,
electronics synonyms, hardware families and resistor-value notation. It separates
explicitly different sensor functions and does not treat a common support IC such
as LM393 as a sensor module identifier. It is not an electrical compatibility check.

Possible matches warn before ordinary photo upload and again transactionally at
save. Compare, keep editing, or explicitly save separately. No automatic merge or
stock adjustment occurs. Changing a draft invalidates its prior confirmation.
Stock/location-only edits do not repeat identity warnings.

Each detected relationship appears on both cards as **🔗 N similar**, with numbered
links and Compare actions. Expanded lists survive refresh. Copied
`#component=UUID` links open the saved entry; deleted peers disappear on refresh.

To review classifications:

1. Open **AI similarity review** in the sidebar, or **AI review** at the top on phone
   or desktop. Search and select 2–8 components.
2. Choose all configured reviewers, Gemini, Claude or OpenAI, then press **Run AI review**. This makes paid calls
   for every selected pair, including pairs the automatic matcher did not link.
   All selected providers receive the same inventory numbers, names, categories,
   manufacturers, models and notes independently. Photos, UUIDs, stock, storage,
   projects and purchase details are not sent. This is metadata-only review.
3. Compare verdicts, confidence, reasons, differences and missing evidence. Failures
   are explicit; there is no automatic fallback or retry. A successful independent
   provider can still be reviewed if the other fails.
4. Choose a classification and check **Apply this pair** for each intended change,
   then press **Apply checked classifications**. Possible duplicate/related creates
   a reciprocal reviewed link and warning; different suppresses them; automatic
   removes the override. Applying does not call AI or edit component fields.

A decision belongs only to those two existing UUIDs and their reviewed identifying
metadata. Changing name/category/manufacturer/model/notes restores automatic
matching; a stale/deleted pair cannot be applied. Stock/storage edits retain the
decision. Applying multiple checked pairs is atomic and publishes SSE after commit.
New records still receive ordinary duplicate checks.

Saved reviews retain snapshots and provider findings; reopen the latest 20 from
the menu or download their self-contained HTML reports. Reports describe AI
findings, not necessarily applied classifications. Full database backups include
reviews and decisions. One-off local catalog/photo HTML exports under
`data/reports/` are separate private artifacts, not a portal export feature.

## Synchronization and responsive behavior

`/api/events` sends an initial inventory invalidation and notifications after
successful inventory/relationship commits. Browsers reconnect automatically with a
three-second retry hint. Focus, visibility and network return refresh current data;
reads are serialized/coalesced and failures retry. Filters, draft values and photo
choices survive background inventory updates.

Events are transient and process-local: use the single Uvicorn worker in the
current Docker image. Multiple workers/replicas need shared event delivery. Direct
SQLite edits do not publish events; concurrent full-record saves remain last-write-wins.

The UI follows the visual viewport, safe areas, rotation and browser chrome, with
scrollable modals, readable inputs and touch controls. Chromium/WebKit tests cover
phone through desktop widths and simulated keyboard/zoom changes. Physical iPhone
Safari camera and background/resume verification are still outstanding.

## Data protection, diagnostics and backup

- SQLite: `data/inventory.db`; photographs: `data/uploads/`.
- Private AI diagnostics: `data/logs/ai-identification.jsonl`, created on the first
  identification/review attempt that logs an event. They include provider responses,
  request IDs, model, HTTP/timing and fallback details. Keys and image data are
  redacted; files are owner-only, rotate at 2 MiB with three older copies, and are
  not served over HTTP. Events from before logging existed cannot be reconstructed.
- Private manual reports can live under `data/reports/`. Review history and active
  classifications are stored in SQLite, not in those HTML artifacts.
- Never commit `.env`, database files/journals, uploads, reports or backups. Never
  reset the database, overwrite uploads or deploy without approval.
- Scheduled snapshots use SQLite online backup followed by all private artifacts,
  checksum/integrity checks and retention of seven daily dates, four ISO weeks and
  three calendar months. Pre-deployment backups stop/restart only this portal.
- An hourly Mac job copies/verifies backups to private storage outside iCloud/Git:
  `~/Library/Application Support/InventoryPortal/backups/`. Existing legacy backups
  remain preserved on both machines. Run `python3 ops/mac.py status` for freshness.
- Restore first into isolated storage; live restore requires explicit approval and
  a recovery copy. The operational restore check is implemented; an in-app restore
  feature remains planned. See [operations](docs/OPERATIONS.md) for session/sleep
  limitations, alerts and the recovery procedure.

Follow diagnostics locally after an AI attempt:

```sh
tail -f data/logs/ai-identification.jsonl
```

If the file does not exist, no diagnostic event has been written yet. The portal
identification result shows its log ID. Review history supplies separate review IDs.

## Development and build numbering

Use feature branches and small reviewable commits. Python 3.12+ and Node.js 20+:

```sh
python3 -m venv .venv
.venv/bin/pip install -r requirements-runtime.lock -r requirements-dev.txt
.venv/bin/python -m unittest discover -s tests -v
node --test tests/*.test.cjs
npm ci
npx playwright install chromium webkit
npm run test:layout
python3 scripts/render_release_notes.py --check
git diff --check
```

On Linux browser setup may need `npx playwright install --with-deps chromium webkit`.
Tests copy application/static source into temporary storage; never import workspace
`app.py` against live data. Providers are mocked. CI uses Python 3.12, Node 24 and
Chromium/WebKit, with read-only repository permissions and no deployment secrets.
The HTTP intake browser tests start the real application using `.venv/bin/python`
and a disposable database/upload tree. They exercise uploads, negative/incomplete
reviews, draft recovery, a genuine exact merge and merge-once behavior with mocked
providers; they never connect to the mini or use real provider credentials.

[static/release-notes.json](static/release-notes.json) is the single release manifest.
For the next application release, prepend the next integer build, retain prior
entries, summarize changes, and run `python3 scripts/render_release_notes.py`.
Do not invent commit hashes for unreleased code. Documentation-only updates and
rebuilding the same source keep its number. API/UI/tests read the packaged manifest;
never derive the runtime number from the host's current Git branch or `.env`.

## Still planned

Dedicated iPhone camera capture/HEIC conversion, QR generation/scanning and
confirmed stock updates, storage-bin entities, structured projects/BOM allocation,
and an in-app backup/restore workflow. Scheduled operational backups and isolated
recovery verification are implemented. Locations and projects are free text today;
there are no accounts, cloud sync, purchase-order workflows or public hosting.
