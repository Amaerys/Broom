# Broom (was Calamansi): repair guide

## 1. What it is
The owner's home app: chores fitted around their shifts and shared with flatmates, household supplies that run out, bills and renewals, the owner's own papers with their end dates. Live at https://broom.citrusgrove.dev/ (repo Amaerys/Broom). Split from Citrus Maxima on 16/11/2026, renamed Broom on 26/11/2026; food moved to Zest and the car to Vehicular in 2.0. The old id `calamansi` stays in the storage keys, the Drive tag and `app` fields, because the owner's data is found by it. In the code Mandarin = Opus, Autolime = Vehicular, Clementine = Sudachi (people).

## 2. Map of the code
Plain ES modules in `docs/`, no build step, no dependencies.
- `docs/index.html` (shell, look before first paint, `interactive-widget` keeps sheets above the keyboard), `docs/css/app.css` (newest rules at the end).
- `docs/js/app.js`: start, tabs, sheets, search, sync loop, calendar, backups, Settings, deep links (`?do=`), `VERSION`.
- Rules without a screen: `chores.js` (due dates, turns, planner, `STARTERS`, fresh start), `house.js` (flatmates, supplies), `life.js` (bills, renewals, `PAPER_PRESETS`), `day.js` and `roster.js` (what a shift means at home), `custom.js` (card order).
- Screens: `today-ui.js` (Today), `home-ui.js` (Chores, Supplies, The flat), `life-ui.js` (Bills).
- The flat as a picture: `rooms.js` (rooms in `settings.house.rooms`, which chore belongs where, how dusty), `flat-art.js` (pure SVG strings), `flat-ui.js`. The rescue: `rescue.js` (jobs and the planner, kept in `settings.rescue`), `rescue-ui.js` (list, running screen; a running one is kept on the device).
- The flat's memory: `memory.js` (rules: things, repairs, people to call, notes, photo records, when a check is due, what is out of use), `trouble.js` ("Something's wrong": first steps, numbers, the Arabic message), `memory-ui.js` (Home > Things, every sheet, the card on Today), `photos.js` (small pictures in IndexedDB, then on Drive), `extra-ui.js` ("only until" and "to check", on everything), `take.js` and `take-ui.js` (a file with facts, picked with ticks).
- Shared money: `costs.js` (sums in halalas, the fewest payments, the message for the flat's group), `money-ui.js` (Home > The flat, a cost, a shared bill). Citrus's one box: `onebox.js` (rules), `onebox-ui.js` (the card that asks, the sheet a link opens).
- `lists.js` and `lists-ui.js`: lists to tick off (ready-made ones become a record `list-<id>` with the first tick), the washing machine's clock (`settings.machine`, rings through the calendar), the card Coming up (`coming.js`: everything with a date).
- Small shared parts: `art.js` (every picture; `pic(icon, size)`), `seventies.js` (the family's drawings, never edit here), `fold.js` (`data-fold="id"` on a card gives it the corner), `hint.js` (the "?"), `hold.js` (hold, right click, swipe), `menu.js` (what a hold opens), `keep.js` (what a screen remembers), `updates.js` (a new release takes over quietly).
- `chores-cal.js`: one calendar copy per planned chore. `others.js`: links and cards for Zest and Vehicular. `hub.js`: what Citrus reads. `store.js`: state, clean-up, merge. `google.js`: sign-in, Drive, calendar. `migrate.js`: once, from Citrus.
- `docs/sw.js`: the app starts from the device; a release is fetched whole, checked file by file and only then takes over. `tools/icons.mjs` redraws the PNG icons from `docs/icons/icon.svg`.
- `docs/js/feedback.js` (24/12/2026, shared by all the apps, the same file everywhere): "Needs a fix or an idea", the last thing in Settings and a row in the hold menus. It keeps a line (and a picture) here and sends it to the owner's own Drive, tag `citrusFeedback`; Claude reads it only when the owner asks. The apps never call Claude. Its key is `calamansi.feedback`.

## 3. Run, test, release
- Look at it: `cd docs && python3 -m http.server 8080`, open http://localhost:8080/.
- `start`, `smoke`, `taps` and `hub` press the screens of 2.4 and were not run for 3.0 (no Playwright where it was written): bring their selectors up to date the next time a browser is at hand; `walk`, `rooms`, `memory`, `money`, `onebox`, `lists`, `updates` and `calamansi` cover 3.3.
- No browser at hand: `JSDOM_DIR=/folder/with/jsdom node test/walk.mjs` walks the whole app with made-up data and checks that a 2.4 device keeps everything; push a branch with `[skip ci]` and open `/lab?ref=<commit>&w=390&seed=busy&ui=paper&view=today` on the live site to see it (write `#` in `do=` as `%23`).
- Test: `bash test/all.sh`. It must pass before every release. Browser tests need Playwright (path at the top of `test/helpers.mjs`), pin the clock (`page.clock.install`) and run in Asia/Riyadh. `test/taps.mjs` guards the short paths, `test/hub.mjs` the sync. `tools/check-imports.mjs` must stay green: every named import and `X.name` must exist.
- Release: raise `VERSION` in `docs/js/app.js` and `version` in `package.json`, run `sh scripts-bump.sh` after the last edit (the sum of every file in `docs/sw.js` and the release's name in `index.html`; with a wrong sum no device ever takes the release), commit, push to main. Cloudflare Workers Builds deploys every push to main (Worker `broom`, `wrangler.jsonc`).
- Check: on GitHub open the latest commit and look for the "Workers Builds" check; then Settings in the app shows the version.
- Go back: Cloudflare > the Worker > Deployments > Rollback, or `git revert` and push.
- Seminal upgrades also go in the App Building Master Log (skill: app-master-log).

## 4. Data
- Device: photos in IndexedDB `broom.photos` until Drive has them; everything else in localStorage: `calamansi.state.v1`, `calamansi.state.v1.bak`, `calamansi.state.corrupt.<time>`, `calamansi.preRestore`, `calamansi.shifts`, `calamansi.hub`, `calamansi.events`, `calamansi.ui`, `calamansi.view` (filters and parts), `calamansi.folded`, `calamansi.run` (a rescue that is running), `calamansi.google`, `calamansi.drive.*`.
- Drive: the folder tagged `appProperties.citrusApp = calamansi` (the old `My Apps/hub/calamansi` is only the fallback). In it: `state.json` (everything, one file), `status.json`, `photos/<kind>/` (the pictures), `backups/` (newest 14 days and copies before risky steps). Only Broom's own folder is ever created, and tagged at once. Contract: `HUB.md` in the Citrus repo; layout: project doc `claude/drive-layout.md`.
- Records (a chore may also have room, once, snooze (not before), note; `icon` is a drawing's key or an old emoji, which stays as it was saved and is only shown as its drawing): `chores` {title, icon, every (days), mins, lastDone, hist, turns, doneBy: [[date, who]], next {date, start, mins, eventId}}, `supplies` {name, icon, level: ok|low|out, lowAt, bought, shared}, `bills` {title, kind: bill|renewal|subscription, amount, every (months, 0 = once), due, day, remind, autopay, paid, note}, `settings.house.people` (names only). Each carries `at`, the edit time that decides merges. `recipes`, `meals`, `pantry`, `shopping`, `cars` are the old kitchen and car records, kept as a fallback; the owner can clear them in Settings.
- `things` {name, kind, icon, room, where, brand, model, serial, bought, shop, price, warranty, note, care: [{title, every (days), last, snooze, how, who}], stop {why, at}}, `repairs` {title, thing, room, type, date, status: open|booked|unsure|done, danger, when (the visit), fixedAt, by, cost, paidBy, warranty, note, checked}, `pros` {name, trade, phone, note}, `notes` {title, text}, `photos` {of: 'thing:<id>' or 'repair:<id>', kind, file (Drive id), name, date}. A backup file holds the photo records, not the pictures.
- `lists` {title, icon, items: [{id, t, on}]}. A bill may be `varies` (asked each time) and keeps `amounts` [[date, SAR]].
- `costs` {title, icon, date, amount, paidBy ('me' or a flatmate's id), who: [ids], exact {id: SAR} or null, kind: cost|settle, to, bill, supply, note}. A bill may have `split` [ids] and `payer`, a supply `turns` and `doneBy`. `settings.house.past` keeps the names of those who moved out, so old sums still say whose they are. `cx` {'cx-<item id>': {s: done|ask|no, why, url, item}}: what became of each line from Citrus.
- Any item may have `until` (temporary: it steps aside after that day and stays under Over, or longer once the day is changed), `check` (what is not sure) and `src`.
- A file with facts: `{app: 'calamansi', kind: 'broom-add', contract: 1, title, things, repairs, pros, notes, bills, supplies, chores}`, each item with a fixed `id`. A second import never doubles, overwrites or brings back. Such a file is the owner's own data and never goes in this repo.
- One owner per kind: chores, supplies, bills and flatmates here. Read, never written: Opus `shifts.json`, Citrus `plan.json` (blocks with `app: "calamansi"`) and `outbox.json` (contract 1: bill-paid, bill, chore-done, supply), `status.json` of Zest and Vehicular, and once Citrus `state.json` (chores, with a backup before and Undo).
- Citrus reads `status.json` (contract 2, `drive.byTag`): summary, next, inbox (bills as dated tasks), metrics, `dates` (`hub.js buildDates`, bills and renewals for the owner's phone's calendar), `extra` {chores, supplies.need, bills}. Zest puts `extra.supplies.need` on its list; what it reports in `extra.shopping.bought` stocks the supply here.

## 5. Never change
- The id `calamansi` anywhere, the storage keys, the folder tag, the contract field names, the Google client id in `store.js`, and the address `https://broom.citrusgrove.dev` listed at Google.
- Folders are found by tag, never by path. Never rename or move a folder (Citrus does), never write into another app's folder.
- `status.json` never holds flatmates' names or notes; `dates` holds no amounts.
- Safety (`trouble.js`, `KINDS` in `memory.js`): something dangerous is out of use until the owner says a professional checked it; "fixed" alone never brings it back. No workaround, no repair to do yourself. A changed line needs a source and a second reader. Rested on in December 2026: Saudi Civil Defense, 911 and Red Crescent pages, the Saudi Electricity Company, Saudi and Gulf standards for water heaters and residual-current devices, the UK Health and Safety Executive, NHS, Electrical Safety First, the US CPSC and NFPA, WHO on tanks, and makers' manuals. Only a professional can judge the owner's own heater and panel; a native speaker should read the Arabic once.
- Shared money: neutral words only, never who does less or who is late. Broom sends nothing and asks nobody; the owner sends the message. Names and sums never go in `status.json`.
- A line from Citrus that came only by link waits for a press. Only what Citrus's own file holds goes in at once. A name that fits none or several is asked, never guessed.
- The planner proposes. Nothing is saved until the owner taps. Every delete and plan has Undo (`ctx.undoTo(before)`, which holds on every device). Broom only reminds; it pays nothing.
- The repo is public: no real names, phone numbers, addresses, plates or amounts. Tests use `test/fixture.mjs`; `test/data/` is git-ignored.
- UI: plain English, dd/mm/yyyy, metric, SAR. The owner works 12-hour shifts, days and nights.

## 6. Known traps
- No emoji anywhere on a screen or in what other apps read: the owner's rule. A picture comes from `pic()`, a line for a message or the calendar simply has none (`plain()`).
- `node tools/css-prune.mjs --write` drops rules whose classes no script names; build class names so that the word or its start can be found.
- `startUpdates({ used: true })` when a link opened something: a waiting release then asks instead of restarting under it.
- An update must not reload while Google's answer or a `?do=` link is being handled: `startUpdates` waits for both.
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
- 3.6.0 (25/12/2026): the tablet (Galaxy Tab S8 Ultra, 1480 x 924 CSS px sideways, 924 x 1480 upright, 735 or 985 in split screen): the last block of `app.css`, 900 to 1599 px or for fingers, so the phone and the large monitor keep their page; Today has two columns from 900 px; `turn.js` (the same file as in Citrus, Opus and Sudachi) redraws on turning and keeps typed words and the place. Look before a release: `citrus.citrusgrove.dev/lab?app=Broom&seed=busy&ref=<pushed commit>`, `against=<commit>` compares.
- 3.4.1 (23/12/2026): the logo plays when pressed (`logoplay.js`, made for all twelve apps from one source in the logo task: don't edit it here), and the name opens Today, or goes to its top.
- 3.3.1 (23/12/2026): 32 faults a second reader found. Kept from it: a device is out of use as long as a danger on it has no professional's word, whatever its own record says (`M.withStop`, `M.thing`); edit sheets write onto the record as it is now, never the copy they opened with; `store.rebase` lets Undo leave in what a sync brought meanwhile; flatmates, rooms, list lines and checks merge one by one; "1,250" is a thousand; photos wait in a bin that empties at the next sync. `test/faults.mjs`.
- 3.3 (23/12/2026): Coming up in Bills, lists (going away, moving in, moving out, somebody new, your own), the washing machine's clock, bills whose amount changes and what they were. `test/lists.mjs`.
- 3.2 (23/12/2026): shared money: costs, bills and turns split between flatmates, one press when it is even, a message for the flat's group in English or Arabic; lines from Citrus's one box; `?do=cost`, `?do=take`, `?do=open&id=`. `test/money.mjs`, `test/onebox.mjs`.
- 3.1 (23/12/2026): Home > Things: devices with their checks, warranties and photos; Something's wrong (emergencies first, a message for the technician in Arabic, a time for the visit when the owner is home); repairs with who, when and how much; people to call; notes; to check; temporary items; a file with facts. `test/memory.mjs`, `test/walk.mjs`.
- 3.0 (23/12/2026): the flat as a picture, the rescue, drawn pictures instead of emoji, cards that fold, "?" for explanations, hold and swipe, one-time chores, "not now", rooms, filters that stay, a "+" beside the tabs, updates that never mix two releases. `test/walk.mjs`, `test/updates.mjs`.
- 2.4.1: the family's Google sign-in from the top button.
- 2.4 (23/12/2026): what you bought is one tap on Today; new chore, supply and flatmate open ready to type and save on Enter; full-size supply buttons with the right words; sheets stay above the keyboard; faster start on a weak signal. `test/taps.mjs`.
- 2.3 (23/12/2026): a useful first screen, a calm return, dates for Citrus. `test/start.mjs`.

`docs/js/typing.js` is the same file in seven apps (Citrus tests it for all: `../citrus-maxima/test/typing.mjs`): a redraw goes between `holdTyping(el)` and its answer, and every new sheet calls `giveBack(box)`. Change it in all of them or in none.

`docs/js/inbox.js` is the same file in Sudachi, Broom, MyLibrary and Zest: picks from Claude (`picks-<app>.json` in the Drive folder tagged `claude`, read only) as one line on Today with Add, See them, Not now and Undo. What was taken is kept in `settings['inbox:<file id>']`. Test for all four: `../citrus-maxima/test/inbox.mjs`.

`docs/js/syncsign.js` (the same file in seven apps, test: `../citrus-maxima/test/sign.mjs`): the sync sign is green only when Drive has everything; a ring means not sent yet, red means the last try failed.
