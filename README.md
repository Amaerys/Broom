# Broom: home and daily life

The home app of the citrus family (called Calamansi until 26/11/2026), live at https://broom.citrusgrove.dev/. It plans home life around your shifts (12-hour days and night stretches, read from Opus):

- **Today**: the flat as a picture (press a room, or hold it to rescue only that one), a rescue by the minutes you have, your shift and what it means at home, chores due, supplies running out, bills, cards from Zest and Vehicular, and the blocks Citrus planned for Broom.
- **Home**: chores that repeat every N days, fitted around your shifts and shared with flatmates, put on your calendar; Done with Undo and "It was yesterday". Household supplies (full, low, out); what you bought is one tap on Today.
- **Bills**: bills, renewals and subscriptions; Paid moves a repeating one to its next date. Broom only reminds; it pays nothing.

Food lives in Zest and the car in Vehicular since 2.0.

## Names kept on purpose

Only the name on screen changed. Inside, the app is still `calamansi`: the storage keys, the Drive tag (`citrusApp = calamansi`), `app` in `state.json` and `status.json`, and the `?from=` links. In the same way `mandarin` is Opus, `autolime` is Vehicular and `clementine` is Sudachi. Changing these would cut the app off from its data.

## How it fits with the other apps

Broom finds its own Drive folder by tag, wherever Citrus puts it, and writes only there:

| File | For | What is in it |
|---|---|---|
| `state.json` | Broom on your other devices | everything Broom keeps (merged per record, newest edit wins) |
| `status.json` | Citrus (contract v2) | chores due, supplies to buy, bills as dated tasks, deep links |
| `backups/state-YYYY-MM-DD.json` | you | one copy a day, newest 14, plus a copy before a migration or restore |

It reads `mandarin/shifts.json` (your shifts), `citrus/plan.json`, the status files of Zest and Vehicular and, once, `citrus/state.json` to bring old chores over.

Google sign-in goes to Google and back (`quiet.js`, the same in every app of the family).

## Development and release

How it works and how to repair it: `CLAUDE.md`.

Plain ES modules in `docs/`, no build step. Repo: Amaerys/Broom (before 23/12/2026: Calamansi-Food/Calamansi). Every push to main goes live through Cloudflare Workers Builds (Worker `broom`, `wrangler.jsonc`).

```
bash test/all.sh      # every test (the browser ones need Playwright)
sh scripts-bump.sh    # before each release: module list and cache name in the service worker
```
