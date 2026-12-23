# Broom (was Calamansi): repair guide

## 1. What it is
The owner's home app: chores fitted around their shifts and shared with flatmates, household supplies that run out, bills and renewals, the owner's own papers with their end dates. Live at https://broom.citrusgrove.dev/ (repo Amaerys/Broom). Split from Citrus Maxima on 16/11/2026, renamed Broom on 26/11/2026; food moved to Zest and the car to Vehicular in 2.0. The old id `calamansi` stays in the storage keys, the Drive tag and `app` fields, because the owner's data is found by it. In the code Mandarin = Opus, Autolime = Vehicular, Clementine = Sudachi (people).

## 2. Map of the code
Plain ES modules in `docs/`, no build step, no dependencies.
- `docs/index.html` (shell, look before first paint, `interactive-widget` keeps sheets above the keyboard), `docs/css/app.css` (newest rules at the end).
- `docs/js/app.js`: start, tabs, sheets, search, sync loop, calendar, backups, Settings, deep links (`?do=`), `VERSION`.
- Rules without a screen: `chores.js` (due dates, turns, planner, `STARTERS`, fresh start), `house.js` (flatmates, supplies), `life.js` (bills, renewals, `PAPER_PRESETS`), `day.js` and `roster.js` (what a shift means at home), `custom.js` (card order).
- Screens: `today-ui.js` (Today), `home-ui.js` (Chores, Supplies, The flat), `life-ui.js` (Bills).
- `chores-cal.js`: one calendar copy per planned chore. `others.js`: links and cards for Zest and Vehicular. `hub.js`: what Citrus reads. `store.js`: state, clean-up, merge. `google.js`: sign-in, Drive, calendar. `migrate.js`: once, from Citrus.
- `docs/sw.js`: offline copy. `tools/icons.mjs` redraws the PNG icons from `docs/icons/icon.svg`.

## 3. Run, test, release
- Look at it: `cd docs && python3 -m http.server 8080`, open http://localhost:8080/.
- Test: `bash test/all.sh`. It must pass before every release. Browser tests need Playwright (path at the top of `test/helpers.mjs`), pin the clock (`page.clock.install`) and run in Asia/Riyadh. `test/taps.mjs` guards the short paths, `test/hub.mjs` the sync. `tools/check-imports.mjs` must stay green: every named import and `X.name` must exist.
- Release: raise `VERSION` in `docs/js/app.js` and `version` in `package.json`, run `sh scripts-bump.sh` (module list and cache name in `docs/sw.js`; without it devices keep old files), commit, push to main. Cloudflare Workers Builds deploys every push to main (Worker `broom`, `wrangler.jsonc`).
- Check: on GitHub open the latest commit and look for the "Workers Builds" check; then Settings in the app shows the version.
- Go back: Cloudflare > the Worker > Deployments > Rollback, or `git revert` and push.
- Seminal upgrades also go in the App Building Master Log (skill: app-master-log).

## 4. Data
- Device: localStorage only (no IndexedDB): `calamansi.state.v1`, `calamansi.state.v1.bak`, `calamansi.state.corrupt.<time>`, `calamansi.preRestore`, `calamansi.shifts`, `calamansi.hub`, `calamansi.events`, `calamansi.ui`, `calamansi.google`, `calamansi.drive.*`.
- Drive: the folder tagged `appProperties.citrusApp = calamansi` (the old `My Apps/hub/calamansi` is only the fallback). In it: `state.json` (everything, one file), `status.json`, `backups/` (newest 14 days and copies before risky steps). Only Broom's own folder is ever created, and tagged at once. Contract: `HUB.md` in the Citrus repo; layout: project doc `claude/drive-layout.md`.
- Records: `chores` {title, icon, every (days), mins, lastDone, hist, turns, doneBy: [[date, who]], next {date, start, mins, eventId}}, `supplies` {name, icon, level: ok|low|out, lowAt, bought, shared}, `bills` {title, kind: bill|renewal|subscription, amount, every (months, 0 = once), due, day, remind, autopay, paid, note}, `settings.house.people` (names only). Each carries `at`, the edit time that decides merges. `recipes`, `meals`, `pantry`, `shopping`, `cars` are the old kitchen and car records, kept as a fallback; the owner can clear them in Settings.
- One owner per kind: chores, supplies, bills and flatmates here. Read, never written: Opus `shifts.json`, Citrus `plan.json` (blocks with `app: "calamansi"`), `status.json` of Zest and Vehicular, and once Citrus `state.json` (chores, with a backup before and Undo).
- Citrus reads `status.json` (contract 2, `drive.byTag`): summary, next, inbox (bills as dated tasks), metrics, `dates` (`hub.js buildDates`, bills and renewals for the owner's phone's calendar), `extra` {chores, supplies.need, bills}. Zest puts `extra.supplies.need` on its list; what it reports in `extra.shopping.bought` stocks the supply here.

## 5. Never change
- The id `calamansi` anywhere, the storage keys, the folder tag, the contract field names, the Google client id in `store.js`, and the address `https://broom.citrusgrove.dev` listed at Google.
- Folders are found by tag, never by path. Never rename or move a folder (Citrus does), never write into another app's folder.
- `status.json` never holds flatmates' names or notes; `dates` holds no amounts.
- The planner proposes. Nothing is saved until the owner taps. Every delete and plan has Undo (`ctx.undoTo(before)`, which holds on every device). Broom only reminds; it pays nothing.
- The repo is public: no real names, phone numbers, addresses, plates or amounts. Tests use `test/fixture.mjs`; `test/data/` is git-ignored.
- UI: plain English, dd/mm/yyyy, metric, SAR. The owner works 12-hour shifts, days and nights.

## 6. Known traps
- `addChore`, `saveBill` and the supply functions rebuild a record from known fields: a new field not added there is silently lost.
- While nothing is set up Today shows small jobs (`STARTERS`, `addPlanned` finds a day off) and the dates that matter (passport, iqama, SCFHS). The card stays for the visit once touched, so it doesn't vanish under the owner's thumb.
- After a long gap `stale` chores are never counted as overdue; "Fresh start" spreads them.
- Repeating bills keep their day of the month (`bill.day`: the 31st comes back after February). `catchUp` settles several periods. Auto-pay moves on by itself in `current`, which is a view only and saves nothing.
- Old links (`?do=recipes`, `?do=car`) go on to Zest or Vehicular (`others.js movedTo`). Their cards show on Today only once their status has been read; otherwise one quiet line. `cleanStatus` checks every field, because it is outside input.
- Unsent edits are marked only in memory. That is safe here because every start reads `state.json` once and sends what is newer (`stateLoaded`). Don't skip that read.
- Sign-in uses Google's popup only. An installed app on Android can lose the popup's answer; MyLibrary and Vehicular go to Google and back instead (`redirectMode`), Broom doesn't yet.
- Cloudflare redirects /index.html to /: the worker, manifest and shortcuts use `./` only.
- On a weak signal each file used to wait 2.5 s in turn, about 10 s to start. `weakUntil` in `docs/sw.js` makes the first wait the only one.
- A sheet opened by a tap does not focus a field on touch screens. `typeIn` in `home-ui.js` does it for sheets that exist to type.
- Shared with the family, the same in every app (change it everywhere or nowhere): `docs/js/quiet.js` and the one-line script at the top of `index.html` that hands Google's answer to it. Without that line Broom would start a second time inside the hidden frame. `test/quiet.mjs`.
- The one backup in Citrus: `checkBackup` takes Broom's part out of a file of `kind: 'family-backup'`, and `?do=restore&file=<Drive id>` opens the usual preview with it. Citrus's `test/family.mjs` runs that against this repo. A collection added to `RECORD_MAPS` in `store.js` must also be in `MAPS` in `backup-check.js`, or a restore loses it.

## 7. If X breaks, look at Y
- Won't sync: Settings > Diagnostics lists the last problems; then `refreshAll` in `app.js`, `google.js`.
- Asks for Google again: since this release `quiet.js` fetches the next hour's key in a hidden frame, so a tap is only needed when that fails (the browser blocks Google's cookies in frames, or Google wants its yes again). tokens last an hour and renew on the next tap (`renewOnTap`). While the shared Google project is in Testing mode, Google itself may end a sign-in after 7 days.
- Shows an old version: was `scripts-bump.sh` run, did the Workers build pass? Then close and reopen the app.
- White screen: a broken screen shows a card with the error; a fully white page is a module that failed to load (`node tools/check-imports.mjs`).
- Lost data: Settings > Daily backups (Drive), Undo restore, `calamansi.state.v1.bak`, `calamansi.state.corrupt.*`.
- Nothing in Citrus: `publish()` in `app.js`, `hub.js`; is the folder tagged? Settings > Check Drive.
- "Rota not loaded": Opus must have written `shifts.json`; `roster.js`, `calamansi.shifts`.

## Changes
- 2.4 (23/12/2026): what you bought is one tap on Today; new chore, supply and flatmate open ready to type and save on Enter; full-size supply buttons with the right words; sheets stay above the keyboard; faster start on a weak signal. `test/taps.mjs`.
- 2.3 (23/12/2026): a useful first screen, a calm return, dates for Citrus. `test/start.mjs`.
