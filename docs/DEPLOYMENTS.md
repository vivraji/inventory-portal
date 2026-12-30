# Inventory Portal deployment history

This document records verified deployments. [Release notes](RELEASE_NOTES.md)
describe source changes and do not, by themselves, establish what is running.
Dates below are 2026-11-11 in Pacific time unless stated otherwise; backup directory
timestamps are UTC. Keep backup contents, inventory values and secrets out of Git.

## Current and prepared versions

- **Latest verified runtime, 2026-12-30:** Build 11 image
  `inventory-portal:build11-saved-identify-20261230-candidate1`, deployed at
  `2026-12-30T11:43:39.746902+00:00`. Image ID:
  `sha256:631b71713a75549c76a947cfa062c2ec24a58f2745c37115a15834e6ebda9a5b`.
  Fresh backup: `20261230T114333Z-pre-deploy-2b1e8d`. Logical data and full
  database fingerprint were unchanged; schema additions were empty; 233 retained
  photos and private configuration were verified. Source manifest:
  `4ac7bb13c8cfbc188dfcbc356dc89adc40daa94fc434890110ff9105e634aebd`.
- **2026-12-29 source/runtime migration:** Arrakis is the authoritative repository
  and deployment origin. The migration initially reused the exact previously
  running Build 4 image with image-only Compose. Daily checked backups and an independent
  hourly Mac copy are installed. See the migration evidence below and
  [operations](OPERATIONS.md).
- Latest deployed application release: **Build 11**. Previous images are retained
  for recovery.
- Before Build 1 there was no displayed application build number. Do not assign
  historical numbers retroactively or confuse a documentation commit with image code.

## Verified Build 7 conservative matching — 2026-12-29

The owner reported a LiDAR assembly incorrectly labeled as a high-confidence
relative of a TFT LCD. Read-only inspection of the saved review confirmed that
Claude said different, OpenAI failed response validation, and the post-processing
rules overwrote the combined uncertain verdict with related while retaining high
confidence. Generic specification differences also made an unrelated component
enter the local shortlist. The saved LCD identity contained conflicting evidence.
No merge occurred in that review. Original reviews/metadata were not repaired or
rewritten during this investigation; the captured evidence stays private.

- Changes prepared locally: positive family evidence before related, hard
  distinctions for known different functions, no positive promotion of negative
  or incomplete findings, and confidence capped by the weaker reviewer. A genuine
  exact-to-related downgrade for established same-chip board variants remains
  supported, with stock separate. Generic chips and partial board names cannot
  authorize exact merges. Conflicting original/photo identity is flagged.
- Current rules are applied to saved review reads and merge authorization without
  changing immutable review payloads or calling AI. Confirmed, unresolved and
  rejected results have separate UI sections; rejected comparisons are collapsed.
  Latest completed drafts can be recovered without another AI charge. Already
  merged arrivals cannot add stock a second time.
- All **152 checks passed before deployment**: 104 Python, 24 JavaScript, 22 fixture-browser checks
  and 2 full HTTP browser workflows in Chromium/WebKit. The HTTP tests use the
  real API, database, uploads, recovery and merge transactions in temporary
  storage; only provider responses are mocked. Existing details/Edit tests pass.
- Replayed the actual saved incident against both an isolated local API and the
  actual candidate image: zero positive matches, one different/excluded item,
  confidence not established, merge blocked, failed reviewer explicit, raw saved
  history unchanged, and draft recovery successful. No new paid calls or live
  inventory writes occurred. All 104 Python checks also passed inside the image.
- Final candidate: `inventory-portal:build7-conservative-matching-20261229-candidate4`,
  image ID `sha256:ac417a3575e89c4a9a9128714d39e71b9d5f73b38481d32c3351f71b16c5ddae`.
  Source manifest: `b49af4f6806a273fd0bd7e57e7a1b1b4014da64b460bb5f15628f267b424841f`.
  Earlier candidates were not deployed. The final candidate includes the owner's
  high-confidence-only requirement, collapsed unresolved findings, safe snapshot
  labels and category evidence in relationship-cache keys.
- The owner approved deployment with a fresh backup and live verification. The
  isolated pre-deployment snapshot `20261229T191138Z-pre-build7-validation-793006`
  had 107 components and 1144 units. The stopped-container deployment backup is
  `20261229T192717Z-pre-deploy-3a6e52`. At the image swap the database and schema
  were identical, 217 existing uploads were hash-verified, and provider settings
  were unchanged. Build 7 was deployed at `2026-12-29T19:27:24.197431+00:00`.
- Live checks at `http://10.0.0.54:8000` passed in Chromium/WebKit at desktop and
  phone widths: all 107 saved card details and populated Edit forms, the incident
  excluded from positive matches, only high-confidence results in the main list,
  and latest-draft recovery via GET without provider calls or writes.
- The owner then added one component and one review. Comparison against the
  original rows showed all original components, ledger entries, reviews and 217
  prior photo files unchanged. Fresh online snapshot
  `20261229T193738Z-post-build7-c3a58f` captured 108 components and 1152 units,
  was copied and verified locally, and is the Build 8 recovery fixture. No live
  data was restored or overwritten.
- **Verified Build 8:** adds transactional provenance checks so a
  separately saved arrival cannot be recovered and merged as new stock. The
  candidate image `inventory-portal:build8-arrival-recovery-20261229-candidate1`
  has ID `sha256:f167630c031f2b8f01702d60e18c0ac8746aed18d8f1d7af1e198a51778c125a` and
  source manifest `98769ead5fe7914f1dd1dac64c7999640376c66f5212b5972c0086ca6484eef9`.
  Before deployment, its backend run passed 106 Python tests and all 24 browser
  tests. The saved incident replay against the actual image returned zero matches,
  one excluded result and no merge. Offline restore from the post-Build-7 snapshot
  verified 108 components, 1152 units, 207 photo references, unchanged original
  fields, schema and files, current draft recovery and all static assets. No AI
  calls were made for these checks.
- The owner approved deployment with a fresh backup. At swap, the full database
  fingerprint and schema were unchanged; 227 retained photos and private
  configuration were verified. Fresh backup:
  `20261230T092201Z-pre-deploy-98082a`. Build 8 was deployed at
  `2026-12-30T09:22:40.080556+00:00`, image ID
  `sha256:f167630c031f2b8f01702d60e18c0ac8746aed18d8f1d7af1e198a51778c125a`.
- Post-deploy Chromium/WebKit checks at desktop/phone sizes verified full details
  and Edit forms for all 111 components then present (1166 units), recovered the
  saved LiDAR review without writes, kept it excluded and displayed only
  high-confidence positives. The browser check made no POST/PUT/DELETE requests.
- **Build 9 deployment, 2026-12-30T10:21:55Z:** Gemini leads photo identification,
  intake and selected-item reviews, polished descriptions, and grounded use-case
  research. Claude/OpenAI remain independent reviewers; failure or disagreement
  blocks merges. The release restores finite classification/confidence choices
  in provider schemas. It passed 112 Python, 24 JavaScript and 24 Chromium/WebKit
  tests. Fresh backup: `20261230T102116Z-pre-deploy-561bce`. Image ID:
  `sha256:31e5f7abf24a11e1085cde3c198c4ed498a0f5a1ba5e82249fed25a333eda390`.
  Source manifest: `479c4ddbf6359c8b96dcd03aa7554afeaf14f9ad0a315121c6b2812294d21811`.
  Deployment preserved the full database fingerprint and schema, verified 233
  retained photos and preserved private config.
- The first live retry reused the latest saved failed intake under a new review
  ID. Gemini returned HTTP 429 for identification and comparison; Claude/OpenAI
  completed comparison, but the combined result stayed uncertain and
  merge-disabled. After credits were added, a second retry used another new
  review ID. Gemini, Claude and OpenAI all completed. They all classified the
  candidate as exact, but Claude confidence was medium while Gemini/OpenAI were
  high, so the final result remained uncertain and merge-disabled. The
  screenshot’s TFT entry `INV-000108` was not selected as a candidate. Inventory
  remained at 111 records / 1166 units. No stock merge or component edit
  occurred. Check Google AI Studio Usage and Rate Limits before further Gemini
  calls; the earlier 429 did not expose which quota/billing condition applied.
  No credentials or inventory descriptions belong here.
- Mocked regression checks cannot establish recognition accuracy for every real
  component. The policy applies across categories and requires a high-confidence
  positive identity/family anchor; uncertain or unreviewed evidence stays outside
  the main match list. The old OpenAI error's invalid fields were not retained;
  new failures record field paths/types without model inputs or credentials.

## Verified Build 6 card-details fix — 2026-12-29

The owner reported missing card details and Edit component after Build 5. That
release added `componentCatalog` to the shared comparison script and used it in
card details, but left the script URL at `compare.js?v=2`, the same as Build 4.
Returning browsers could therefore use the previous script and fail before
opening the details dialog. Initial live checks covered fresh sessions and photo
viewing; they did not exercise the Edit action or the cached-upgrade path.

- The fix changes the script URL to `compare.js?v=3`; application
  API/database code is identical to Build 5. No data migration or restoration is
  part of this fix. The owner explicitly approved deployment with a fresh backup
  and live verification after reviewing the prepared fix.
- Added a preserved Build 4 script fixture and Chromium/WebKit upgrade regressions
  at desktop/phone widths. They fail before the fix and pass after it, checking
  every original detail and populated edit-form field without API writes.
- All 131 checks pass: 87 Python, 24 JavaScript and 20 browser tests.
- Read-only live checks reproduced the failure with the previous script in both
  engines (`componentCatalog` missing), while fresh sessions displayed every
  saved detail and opened the correctly populated edit form. All non-GET API
  requests were blocked. The data was present throughout.
- An offline disposable run of the actual candidate verified Build 6 metadata,
  the new script URL, required helper and Edit action. Packaged source matched
  the canonical checkout; no provider calls or live storage were used.
- Released image: `inventory-portal:build6-card-details-20261229-candidate1`, Linux ARM64,
  image ID `sha256:aa53f67de85419e0a231004e21aace267b962b3c0f72848f367e238a83d047ba`.
  Source manifest: `2aa05922bfa21a6cfee7f04f0049dc508b5f93150716b8bb54d0d8c5f6e4e17a`.
- Before replacement, independently copied/verified current-inventory snapshot
  `backups/managed/20261229T181454Z-pre-build6-validation-6aea14` to Arrakis and
  booted Build 6 against a disposable copy without network/provider keys. The
  entire database was unchanged; all 201 primary photo references, static assets,
  CSV and SSE passed.
- Deployed at **2026-12-29 18:21:06 UTC** with another consistent stopped-container
  snapshot, `backups/managed/20261229T182030Z-pre-deploy-eed76e`. The complete database
  fingerprint remained identical, with no schema additions: 106 components, 1139
  units, 107 ledger rows, 3 reviews and 17 decisions. All 207 retained photo files,
  all 224 private non-database artifacts and the private configuration matched.
  The previous Build 5 image remains retained, ID
  `sha256:9c705c44d726b35ff95587c33c9da5ec0d4bda20433585a7c709fc11e3fd3c2e`.
- Live Chromium and WebKit checked **every one of the 106 entries**, at 1440px
  desktop and 390px phone widths. Each card opened, all displayed fields matched
  saved values, and Edit component loaded every editable field correctly.
  Serving the previous script at its old URL confirmed that Build 6 bypassed it.
  Release notes passed; non-GET API requests were blocked throughout.
- Final preservation/HTTP check passed at **18:22:40 UTC**: exact database/private
  file preservation, source/image match, all primary photo references, every static
  asset, CSV and SSE. Private evidence is retained in mini `build6-verification.json`
  and Mac `recovery/build6-live-verification.json`. Existing browser tabs need one
  ordinary reload to use the corrected script URL.

## Verified Build 5 deployment — 2026-12-29

After reviewing the locally tested candidate, the owner explicitly approved
deployment with a fresh backup and live verification. The live baseline was
**106 components, 1139 units**; the earlier 101-component test snapshot was never
restored to production. Installed deployment/backup helpers on both Macs now match
canonical source, with their previous copies retained privately.

- Released image: `inventory-portal:build5-intake-20261229-candidate1`, Linux ARM64,
  image ID `sha256:9c705c44d726b35ff95587c33c9da5ec0d4bda20433585a7c709fc11e3fd3c2e`,
  image config ID `sha256:1c7feb481d74203f8dc00f28c013f1107614ec14681843a07103489021bba5b4`.
  Packaged application source manifest:
  `b59bfbd0d2677138e22aa75aaebf7ab3579856538d0dae1b8b923941b4345a80`.
- Implements precise visual intake, independent comparison, exact stock merges
  with destination confirmation and retained arrival evidence, native web/GitHub
  use-case research, reordered form and top release-notes build badge. No existing
  form fields were removed. See the Build 5 release notes and specification.
- Local regression checks passed: 87 Python, 24 JavaScript and 18 Chromium/WebKit
  browser fixtures (129 total), with all providers mocked and disposable storage.
  All 87 Python tests also passed inside the actual candidate image. The first
  image test invocation omitted README/AGENTS fixtures and failed only its
  documentation-link check; adding those read-only fixtures resolved it.
- Created an online current-inventory snapshot
  `backups/managed/20261229T174014Z-pre-build5-validation-b1ff7e`, independently
  copied/verified it on Arrakis, then booted the actual image against a disposable
  copy with networking disabled and no provider keys. Every original column and
  value survived: 106 components, 1139 units, 107 inventory-number rows, 3 saved
  reviews and 17 decisions. All private artifact hashes matched and all 201 primary
  photo references loaded; static assets, CSV and SSE passed. The snapshot and
  live database were never mounted for writes by this recovery test.
- Deployed from Arrakis at **2026-12-29 17:48:57 UTC** after taking another
  consistent stopped-container snapshot:
  `backups/managed/20261229T174818Z-pre-deploy-715a96`. The previous image
  `inventory-portal:build4-deploytest-20261229144658-457530c`, ID
  `sha256:a2188d5972e1976c6aec057192707139e86fcb9a31785d011fa0b673f103b1c3`,
  remains retained. Every original DB value, all 207 retained photos and provider
  settings matched the final pre-deployment backup; live data was never replaced.
- Live Chromium and WebKit passed at 1440px desktop and 390px phone widths:
  Build 5 badge/release notes, current totals, inventory-number search, read-only
  details/full-size photo viewing and Add Component layout/controls. These checks
  blocked every non-GET API request and made no inventory changes or paid calls.
- Explicit restart verification passed at **17:50:27 UTC**. The complete database
  logical fingerprint and provider settings remained identical; 224 non-database
  private artifacts matched the final backup. Packaged source/image, all 201 primary
  photo references, every static file, CSV and SSE passed again. Private evidence
  is in mini `build5-verification.json` and Mac
  `recovery/build5-live-verification.json` under Application Support/InventoryPortal.
- Migration added only `components.catalog_data` and empty `intake_reviews` /
  `merge_events`. Whole-schema logical hash changed as expected; original-field
  projection matched. Private recovery report:
  `recovery/restore-verification.json` under the Mac's Application Support folder.
- Real paid provider/search availability, image recognition accuracy and physical
  iPhone camera behavior remain unverified. No real provider calls were made.

## Verified rebuild and deployment test — 2026-12-29

The owner explicitly approved a fresh image deployment and brief restarts to
verify the Mac-to-mini workflow before making application changes.

- Built Linux ARM64 on Arrakis from local source commit `457530c`. Packaged
  application/static hashes matched the canonical checkout. The build manifest
  remains Build 4 because application files and features did not change.
- All 99 regression tests passed: 63 Python, 22 JavaScript and 14 Chromium/WebKit
  fixture tests. The same 63 Python backend/operational tests also passed inside
  the actual candidate image with disposable databases, mocked providers and
  networking disabled.
- Created the verified online pre-test snapshot
  `backups/managed/20261229T144714Z-pre-deploytest-44f884`, copied it independently
  to Arrakis, and booted its disposable restored data with the candidate image.
  Database logical state, every artifact, referenced photos, assets, CSV and SSE
  passed. The tested copy was discarded; live data was never replaced.
- Deployed with `ops/mac.py deploy` from Arrakis at **2026-12-29 14:56:18 UTC**.
  Current image ID:
  `sha256:a2188d5972e1976c6aec057192707139e86fcb9a31785d011fa0b673f103b1c3`.
  The previous original image remains retained as
  `inventory-portal:preserved-build4-8cc7005`, ID
  `sha256:b9ddbf38b27dad4ec44b5004af7f653dbd227cd8d479e4f4a69e86589adeeff6`.
- Took another stopped-container snapshot immediately before replacement:
  `backups/managed/20261229T145613Z-pre-deploy-ea40de`. It was copied and verified on
  Arrakis. Compressed archives of both the original and new image remain in the
  private Mac recovery directory.
- Verified the running image, provider environment/configuration hashes, original
  persistent data mount, port 8000 and restart policy. Repeated the complete
  database/artifact/HTTP audit after an explicit restart at **15:00:03 UTC**.
  All 101 components, 1,118 units, 102 ledger entries, three saved reviews and
  17 decisions matched their pre-deployment state. All 214 private artifacts,
  including all 197 uploaded files, retained their hashes. All 191 referenced
  photos were fetched through the live portal and matched file hashes.
- Live APIs, all static assets, CSV, SSE, relationship lookup and saved review
  JSON/HTML reports passed before and after restart. Database integrity and
  foreign-key checks passed; the mini still has no development checkout.
- Live Chromium and WebKit each passed at **1440×900** and **390×844**: inventory
  counts, inventory-number search, category filters, selected comparison,
  read-only details, full-size/original-size photos, bin lookup and release notes.
  There were no JavaScript page errors in these checks. The earlier live WebKit
  offline result was not reproduced. Physical iPhone Safari and live paid AI
  provider availability were not tested; AI workflows used mocks.

Private audit records are retained on the mini as
`verification-deploytest-20261229.json` and
`verification-deploytest-20261229-restart.json`, with independent Mac copies.
The runtime `release.json` records the image, previous image and recovery snapshot.

## Verified source/runtime migration — 2026-12-29

The owner explicitly approved the read-only audit, then implementation including
backup scheduling, local build setup and the required short portal interruptions.

- Imported the complete clean mini checkout and Git history at `16e0344`, including
  `feat/bin-lookup` work absent from origin/main. The original private source archive
  was extracted separately and passed `git fsck --full`; its branch resolved to
  `16e034430b6ae45ea90c4e4bcca58b245a804285`.
- Took a stopped-container full backup in
  `backups/migration-to-mac-20261229T132923Z` and copied it and every existing legacy
  backup to private Mac storage outside iCloud/Git. Its 218 recorded data/configuration
  artifacts passed checksums and database integrity/foreign-key checks independently.
- Preserved the exact image as `inventory-portal:preserved-build4-8cc7005` and saved
  an independent compressed image archive on Arrakis. Image ID before/after:
  `sha256:b9ddbf38b27dad4ec44b5004af7f653dbd227cd8d479e4f4a69e86589adeeff6`.
- Verified isolated recovery locally with the preserved image, then with a fully
  rebuilt ARM64 image made on Arrakis. Both retained all 101 components, 1,118 units,
  102 permanent-number ledger entries, three review snapshots and 17 decisions;
  every referenced photo, static asset, CSV and SSE check passed. Provider keys were
  absent and container networking was disabled. These counts include two legitimate
  additions made after the earlier 99-record audit; older counts were not restored.
- Applied image-only Compose through `ops/mac.py deploy` from Arrakis. Its backup
  is `backups/managed/20261229T140358Z-pre-deploy-5a70c7`. Build 4, application/static
  source hashes, database logical state, provider environment and existing data
  mount/port were preserved. The pre-deployment snapshot was copied/verified on Mac.
- Removed the mini's development checkout and test dependencies only after recovery
  verification. Runtime rechecks retained all 197 uploaded files, including six
  unreferenced retained files; 191 references exist. `.env` hashes matched recovery.
  The mini's `retirement.json` records the checks; source and Git archives remain
  independently available on Arrakis. No live data or older backups were removed.
- Installed and exercised `local.inventory-portal.backup` on the mini and
  `local.inventory-portal.backup-sync` on Arrakis. Initial scheduled runs exited 0;
  fresh status and local snapshot checks passed. Retention/corruption/failed-copy
  tests use disposable databases and mocked Docker operations.
- Application regressions passed: 55 Python API/release/SSE tests, 22 JavaScript
  tests and 14 Chromium/WebKit fixture tests. Eight operational tests also passed.
  Full local ARM64 image creation succeeded with runtime packages captured in
  `requirements-runtime.lock`. The migration retained the original running image;
  the later deployment test above installed the fresh local rebuild.
- Live LAN HTTP and Chromium checks passed at desktop and phone viewport sizes,
  including read-only details, full-size photos, bin filtering and release notes.
  Live WebKit navigation reported an offline connection on this Mac; the combined
  Chromium/WebKit fixture suite passed, but a live Safari/iPhone path is not
  claimed as verified.
- The original `.54` SSH alias was stale. Tailscale observed the mini's current LAN
  endpoint at `10.0.0.52`; HTTP port 8000 there returned 200. Operational SSH uses
  the already-approved Tailscale address `100.111.66.16`, preserving alias key and
  host-key checks. No system SSH, Tailscale, route, grant or firewall change was made.

Private recovery root on Arrakis:
`~/Library/Application Support/InventoryPortal/`. Raw inventory, configuration
contents, snapshots, diagnostic logs and recovery archives are excluded from Git.
Application files did not change, so the release manifest remains Build 4.

## Verified application deployments

| Application source | Changes | Consistent local backup | Retained previous image tag |
| --- | --- | --- | --- |
| Build 4 / `8cc7005` | Collapsible, searchable category navigation and clickable use case references | `backups/pre-build-4-20261203T105023Z` | `inventory-portal-inventory:pre-build-4-20261203` |
| Build 3 / `cc2e35c` | Full-size photo viewer, read-only linked details, separate edit and upload controls | `backups/pre-build-3-20261203T103956Z` | `inventory-portal-inventory:pre-build-3-20261203` |
| Build 2 / `416fdca` | Live open bins, reverse bin search, category navigation, photo details and use case examples | `backups/pre-build-2-20261203T103123Z` | `inventory-portal-inventory:pre-build-2-20261203` |
| `721e296` / PR #9 | Selected AI similarity review, saved reports/decisions, aligned card controls | `backups/pre-selected-ai-review-20261112T000443Z` | `inventory-portal-inventory:pre-selected-ai-review` |
| `351dc5e` | Correct different-function sensor matching | `backups/pre-sensor-matcher-20261111T200500Z` | `inventory-portal-inventory:pre-sensor-matcher` |
| `649a035` / PR #8 | Inventory numbers, comparison, category normalization, broad/fuzzy search, reciprocal links | `backups/pre-related-search-20261111T194729Z` | `inventory-portal-inventory:pre-related-search` |
| `8252d2f` / PR #7 | Responsive viewport layout, new-record low-stock default 1 | `backups/pre-mobile-layout-20261111T185359Z` | `inventory-portal-inventory:pre-mobile-layout` |
| `e9d2de8` / PR #5 | Private AI diagnostics, metadata validation, actionable save errors | `backups/pre-ai-validation-20261111T112942Z` | `inventory-portal-inventory:pre-ai-validation` |
| `18282f5` / PR #2 | SSE synchronization and browser-focus fallback | `backups/pre-sse-20261111T100703Z` | `inventory-portal-inventory:pre-sse-18282f5` |

Earlier source entries, including multi-photo/Claude support (`21f0c31`), API/CI
coverage (`c474997`) and the initial portal (`e04aee0`), are recorded in the release
notes. Their presence in source history is not a claim of a separately verified
standalone deployment. Later verified images include their changes.

## Verification evidence

- Build 4: 91 automated tests passed, including a category list with 58 entries.
  The image booted offline with isolated data. Live LAN and Chromium/WebKit checks
  verified category search, bounded scrolling, source links, photos and SSE.
  All 99 records and 210 private artifacts matched the pre-deployment backup.
  A separate approved data-only update populated 99 sourced use cases before
  deployment and retained a private SQLite snapshot in
  `backups/pre-use-case-examples-20261203T104630Z`.
- Build 3: 91 automated tests passed. The image booted offline with isolated data.
  Read-only live LAN and Chromium/WebKit checks verified deep links, original-size
  photos, explicit editing, and the use case section. SQLite integrity and foreign
  keys passed, and the 99 existing records and all private files matched the backup.
- Build 2: 91 Python, JavaScript, Chromium and WebKit tests passed, including a
  saved bin move across two browser tabs. The image booted offline with isolated
  data. Live LAN HTTP, build, releases, assets, photos, SSE and read-only Chromium
  and WebKit portal checks passed. All 99 existing inventory records and numbers,
  reviews, decisions, private files and protected configuration matched the
  stopped-service backup. SQLite integrity and foreign-key checks passed.
- PR #9: all 81 tests and CI passed. The built image initialized offline in temporary
  storage. Live HTTP, assets, history, inventory/relationships, SSE and hostname
  access passed. Chromium/WebKit verified live card alignment and the phone review
  selector with mutation/AI requests blocked. Data checks preserved IDs/numbers,
  stock, photos, reports, `.env` and Docker files; a normal API name edit saved after
  startup was retained. SQLite integrity/foreign keys passed. No paid AI calls or
  test inventory writes were made during deployment verification.
- Sensor correction: 43 Python and 19 JavaScript tests passed. Read-only live checks
  excluded the ten reviewed pairs from both reciprocal links and save prechecks;
  data/private artifact/configuration preservation and HTTP/SSE/LAN checks passed.
- PR #8: 68 tests and CI passed, plus image/live read-only checks for numbers,
  search, assets, relationships, SSE and LAN access. Existing values/photos/settings
  were preserved through the additive number migration and category normalization.
- PR #7: 53 tests and CI passed. Backup/configuration hashes and live asset/API/SSE/LAN
  checks passed; existing thresholds were preserved.
- PR #5: 48 tests and CI passed, plus the built image's isolated API suite and live
  read-only UI/API/SSE/LAN checks. Data/photo/environment/Docker checksums matched.
- PR #2: approved image and read-only HTTP/SSE checks passed; database, photographs,
  environment and Docker-file checksums matched the consistent backup.

The owner-requested category cleanup was a separate authorized data-only transaction,
backed up at `backups/category-cleanup-20261111T193322Z/inventory.db`. It changed only
category spelling; non-category fields, IDs, timestamps and photos were verified
unchanged. It did not restart Docker. The later PR #8 deployment prevents new casing
variants. Other deployments require their own approval.

## Deployment and recovery safeguards

1. Inspect Git status without overwriting uncommitted changes. Prepare code on a
   feature branch, update the build manifest/release notes and run relevant tests/CI.
2. Obtain explicit owner approval before applying a deployment. Building, starting,
   stopping, restarting or recreating the live deployment to apply changes is part
   of that operational approval; isolated tests are not deployment.
3. Retain the prior image before replacement. After the approved stop, back up the
   entire `data/` directory, verify SQLite integrity, and retain a local manifest of
   photograph/private-artifact and protected-configuration hashes. Do not copy a
   running SQLite file as if it were a consistent backup. Never commit that backup.
4. Build/check the approved source and start it against the existing persistent
   mount. Preserve `.env`, Docker configuration, network access and upload files.
5. Verify `/api/build` and the displayed footer when available, HTTP/SSE/assets,
   logical inventory/number preservation, photos, review tables and protected files.
   Account for legitimate user edits made through the API after startup; never
   overwrite them to force a checksum comparison to pass. Avoid paid AI or live
   test writes in routine smoke checks.
6. Record application source/build, approval, backup/image references and actual
   checks here. Documentation-only follow-ups need no container restart. Keep source
   release notes and deployment status distinct.

For recovery, test the candidate database/photos in isolated storage first. Obtain
explicit approval before restoring or replacing live data and retain a recovery
copy of the then-current data. Previous image tags are references, not a guarantee
that an older image understands every newer schema or review feature. Never reset
SQLite or delete uploads as a recovery shortcut. Automatic rollback, scheduled
backups and an in-app restore flow are not implemented.
