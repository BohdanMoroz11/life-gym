# AGENTS.md

Context for coding agents (and future me). Read this before changing things.

**Also read `private/CONTEXT.md` if it exists** (gitignored): who the owner is, their training history, routine, shorthand and what they want. It shapes most UX decisions here. Never copy its contents into committed files.

## What this is

A personal gym log for one person. Sibling of `~/projects/nba-tracker` and `~/projects/football-tracker` (same stack and spirit, own design). The owner cares about **UI/UX**, not the code.

The point: **as little logging overhead as possible.** The owner isn't disciplined about tracking, and heavy tracking has failed before. The app's job is the bookkeeping they used to do in an iPhone note: show what they did last time, prefill today, log a set in one tap, and turn "go up / stay / drop on the second" into a structured plan for next time.

## Privacy rules (repo is public)

- Personal data is gitignored: `.reference` (old iPhone note), `data/` (the database and backups), `private/` (context, shorthand aliases).
- Committed code stays generic. The starter exercise library (`shared/library.ts`) is fine; weights, logs, notes, the owner's history and shorthand are not.
- Before committing, run `git status` and make sure nothing from those paths shows up.

## Stack

- **Server**: Node + Express, TypeScript via `tsx`. `server/`. See Deployment below. Outside the container, the API defaults to `127.0.0.1:5200` (Courtside 5180, Touchline 5190).
- **Frontend**: React 18 + Vite + Tailwind v4 + TanStack Query. `web/`. Dev server on 5203 proxies `/api`.
- **Shared**: `shared/types.ts` (the contract), `shared/logic.ts` (progression, formatting, stats, tips; used by both sides), `shared/library.ts` (starter exercises with their muscles).
- **Storage**: one JSON file, `data/gym.json` (override the folder with `GYM_DATA`). Atomic writes (tmp + rename), first write each day copies to `data/backups/gym-YYYY-MM-DD.json`. Small data and one user, so no DB engine needed. If it ever outgrows this, `node:sqlite` is built in.
- Hash routing: `#/` today/live session, `#/program`, `#/exercises`, `#/history`, `#/s/:id` session detail/edit, `#/progress`, `#/ex/:id` exercise.
- `data/gym.json` is versioned (`version: 2`); `migrate()` in logic.ts upgrades older files on load.

## Layout

```
server/
  index.ts    GET /api/db (everything), PUT/DELETE /api/sessions/:id, PUT /api/exercises/:id, PUT/DELETE /api/programs/:id, serves dist/
  store.ts    JSON file load/save + daily backup
  import.ts   one-off: parse the old note (.reference) into sessions (npm run import -- --force)
shared/
  types.ts    Exercise, Program, Session, Entry, SetLog, Target
  logic.ts    nextOptions/sameNext/targetsFor, stepUp/stepDown/heavier/lighterNear (dumbbell rack), markStarted/followProgram, startSession, migrate,
              prsIn, series/strength/change/trend/stalledFor/bestSets/recentBests, muscleSets, windows, weekStreak, tips
  library.ts  starter exercises and the two starter programs
web/src/
  lib.ts      useDB, offline-tolerant saving (localStorage "gym.pending" queue), router, helpers
  export.ts   CSV (one row per set) and JSON backup, from the History tab; phones get the share sheet, not a blob link
  components/ Today (start screen + live session), Session (SessionEditor, ExerciseCard, SetInput, NextTime, SessionBar, FinishSheet),
              Program (page, ProgramEditor, ProgramSheet), Exercises (database page, ExerciseForm/Sheet, ExercisePicker),
              History (list + SessionPage editing), Progress (tiles, calendar, muscles, tips, bests, exercise trends), ExercisePage (summary, chart, history, setup),
              Chart (ProgressChart with the metric switch, SessionRows; also used in the mid-session history sheet), ui
```

## Domain model

- **Program** (a day type: "Back day", "Chest day"): name, plate color, and the **exercise ids in order. Nothing else.** Weights and rep goals are *state* and live in the sessions; the owner was explicit about that split. Programs are edited on the Program tab, or mid-session (Edit switch → "Edit the … program" sheet). A mid-session edit rearranges what isn't started yet (`followProgram`); done exercises stay. There is no legs day: the owner adds day types themselves when they want one (+ New day type).
- **Session**: `day` = program id (null = free session), `mode` (`normal` or `light`, see below), `planned` = program order at the start, `entries` = **actual order**: the first set on an exercise moves it right behind the done ones (`markStarted`), so done-order and program-order are both recorded. Past sessions can be reordered ("Fix order"). `end` missing = in progress, `feel` = body and head ratings 1–5 asked at finish. Only one session is open at a time. The finish sheet picks the end time ("Now", "After last set" = last set + 5 min, ±5 min) and asks why each not-done exercise wasn't done. One left open more than 4 h after its last set closes itself.
- **Exercise**: proper names only (no shorthand). `kind`: `stack` (pin-selected machine), `plates` (plate-loaded machine), `cable`, `dumbbell`, `barbell`, `bodyweight`. Stack and cable steppers move by `inc` (e.g. 6 kg); dumbbells move along the rack (`DUMBBELLS`: 1–10 by 1, then 12.5–30 by 2.5, `stepUp`/`stepDown`); everything else by 0.5 kg with ±2.5/±5 jumps. `inc` is what "+weight" adds next time (dumbbells: the next one on the rack, `heavier`). `muscles` = main muscles (1) and helpers (½), edited as tap-to-cycle chips; old single `group`s migrate from the library by id. `side: "each"` = one arm/leg at a time, same weight and reps per side, logged once; shown in the equipment label ("Dumbbells, both arms together" is explicit too, and dumbbell weight is per dumbbell). `aim` = usual rep goal for a new set. `max` = the machine's top weight (optional): steppers stop there, `nextOptions` drops weight choices for sets at it and offers reps instead (`capW`/`atMax`), and the card, next time and exercise page show "Maxed out" (`maxedOut`). `note` = the note that stays. `oneoff` = typed in for one session, hidden from lists and stats. Edited on the Exercises tab, the exercise page, or mid-session (Edit switch).
- **Entry**: one exercise in a session. `plan` = targets snapshotted at start, `sets` = what was done, `next` = targets for next time (absent = the same as today, `sameNext`), `note` = note for next time only (shown once, on the next session's card, as "You left this for today"), `skip` = `skipped` (owner's call) or `unavailable` (machine broken/taken: not the owner's fault).
- **Target**: `{ w, r }`: weight and a **rep goal** (a number, not a range). More is fine. 1–2 short is okay. Further short means the goal or weight is off, or it's just a bad day (`verdict`).
- **Next time** defaults to **the same**. The owner's progression (`nextOptions`), e.g. from 10kg × 10 (2 sets): set 1 heavier (12/10) → more reps on set 2 (12, then 15) → set 2 heavier, back at set 1's rep goal (12 × 10) → repeat. Set 2 is never heavier than set 1. These are the one-tap choices; anything else (both up, lower the goal) is the per-set editor. No auto-suggestion beyond "Goal hit on every set".
- **Bests** (`prsIn`, `bestAt`): set by set, each set position against what it did before (set 2 vs earlier set 2s). A best = the goal was hit **and** it beats that set: heavier, or the same weight for more reps. A heavier set that misses the goal is an attempt, not a best, and doesn't become the bar (`bestAt` counts goal-hit sets, falling back to all sets only if the goal was never hit there). A planned target above the best shows "Going for a best" on the card and the set input. Normal, logged sessions only.
- **Order last time** (`orderShift`): the "Last time" box says "done earlier/later (3rd, planned 1st)" when an exercise moved, counting only what was done that day. Earlier = fresher, later = more tired.
- **Aim mid-session**: each set's goal can be changed while logging ("Goal 10 reps · Change"). It rewrites that set in `plan`, and next time starts from it.
- **Light sessions** (`mode: "light"`, `light: { w, r }` = percent of the normal targets, 10–100 in 10% steps, picked separately): for sick days, deloads, comebacks. Same program, targets scaled (`applyMode` → `lighterNear`: the nearest real dumbbell, or the target minus whole `inc` jumps so plates and pins land on something loadable), changeable mid-session behind Edit (`relight` re-scales what isn't started). They never set targets (no next-time choices, only the note), skipping needs no reason, and they're out of records, charts, trends and muscle balance (`baseline()`), but count for the streak and the calendar (outlined instead of filled, `markStyle`). The next normal card shows the last normal session plus "Light session, …" as info (`lastNormal`/`lastLight`). A note for next time waits through light sessions for the next normal one (`noteFromLast`). Old comeback/deload sessions migrate to light.
- **Stats** (normal, logged sessions only). `strength(set)` = estimated one-rep max (Epley), so a rep gain and a weight gain both count; a session's `score` = average over its usual number of sets. Never chart only the heaviest set: the owner usually progresses set 2 first, so set 1 stays flat for weeks. `series` finds bests in one chronological pass (same rule as `prsIn`). Trend = last 3 scores vs the 3 before (`change`); "stalled" = sessions since the last new best. Charts draw one line per set position with a metric switch (strength, weight, reps, volume). Sets per muscle = fractional sets per week over 4 weeks (main 1, helper ½), with a per-muscle breakdown on tap.
- **Targets for today** (`targetsFor`): the `next` of the latest normal entry for that exercise with sets.
- **Imported old notes** (`approx: true`): unreliable (forgotten logs, wrong numbers, inconsistent format, guessed dates). They seed targets and show in history, but are excluded from records, trends, tips, streaks, the calendar and muscle balance (`logged()` in logic.ts). Each one has a "these numbers are right" button that clears the flag.

## Design

Direction: **"plates on rubber"**. Rubber-floor charcoal (`floor`, `mat`, `bench`, `rule`), chalk text, **competition plate colors as the only accents, each with a meaning**: program colors (blue, red, yellow or chalk; back = blue, chest = red), green = goal hit / done / changed for next time, amber = short of the goal. Yellow left bar = the note left last time. Numbers are the loud element: Big Shoulders Display (`.num`, tabular) for weights, reps and headings; Barlow for UI text. Fonts are self-hosted via @fontsource so they work on flaky connections.

- **One tap per set.** The set input is a weight stepper (prefilled) plus a strip of rep numbers; the goal chip has a green ring. Tapping a number logs the set. Don't add confirm steps.
- **Weights always carry the unit**: "15kg × 10" (`fmtSets`, `<Kg>`).
- **Every tappable thing looks tappable**: filled `pill` buttons (44px+), dashed outlines for "add" actions, no bare text links. Rep chips and the weight stepper are 56px. Keep rings `ring-inset` and give scrollers vertical padding so outlines aren't clipped. On phones, use stacked/equal-width grids instead of squeezing a title and buttons into one row.
- **Rare things stay out of the way.** Editing the program, reordering, removing and editing exercises mid-session sit behind the session bar's Edit switch. The normal card only shows logging, next time, and Skip / Machine not available.
- The "Last time" box on a session card opens a sheet with that exercise's chart and every past session.
- **Two notes, clearly labelled.** "Note that stays" (`exercise.note`, chalk bar, tap to edit the exercise) and "You left this for today" (last entry's `note`, yellow bar, also previewed on collapsed up-next cards). The input is "Note for next time only (gone after that)", available from the first set.
- **Nothing is required.** Notes, finishing all sets, finishing the session: all optional. Unlogged exercises just carry over.
- **The app makes the decision, the owner can override it.** "Next time" is pre-filled with the suggestion; the owner only taps when they disagree.
- **Never lose a set.** Saves go to localStorage first, then the server, retried until they stick. The session bar shows saved / saving / "saved on phone, will sync".
- Phone first (iPhone via home screen, PWA manifest + apple meta). Bottom tab bar on phones, top bar from `sm`. Session column max-w-2xl; start screen and progress use two columns at `lg`.
- Tone: no guilt about gaps. A light session is suggested after 14+ days off, the streak counts weeks (not days). No legs nudges (owner asked to remove them).
- Tips (`tips()` in logic.ts) are rule-based and specific: stalled 4+ sessions, gains this month, push/pull imbalance, long break, 6 solid weeks → a light session.
- Charts: one line per set (set 1 chalk solid, set 2 mute dashed, set 3 faint dotted) with end labels and a legend, green dots = new bests, hollow dots for imported points, crosshair readout on hover/tap. Calendar cells carry the program's first letter as well as color (yellow vs red is weak for some color vision).
- Motion: only the `settle` flash when a set is logged. Reduced motion respected.
- Check at 390×844 (iPhone) and 1440×900.

## Conventions

- Small files, functional components, Tailwind inline, minimal comments explaining *why*.
- Run `npm run typecheck` and `npm run build` before committing.
- To eyeball UI: `npm start`, then screenshot with Playwright (chromium is in `~/.cache/ms-playwright`).

## Ideas for later

- Plate calculator / per-machine weight lists (dumbbells already follow one fixed rack; a different gym would need it configurable).
- Program blocks (time periods): tag sessions to a block ("hypertrophy, Oct–Nov"), compare blocks.
- Rest timer goal per exercise with a gentle vibration (Android only; iOS web can't vibrate).
- Body weight log, if the owner wants it.

<!-- platform:start -->
## Deployment

Live at https://gym.bohdanmoroz.com, behind the shared hub login. Do not add auth to this app.

The hub also shows this app in an iframe at https://apps.bohdanmoroz.com/gym, next to a sidebar of all apps. `inHub` (exported from `web/src/lib.ts`) is true there. Use it for anything that should differ inside the hub. For now it hides the "Open hub" link, because the sidebar already does that job.

- The `gym-tracker` container mounts this repo's primary checkout and runs `npm run live`. Caddy reaches it at `gym-tracker:3000`. No host port is published.
- There is no build or deploy step. Files changed in the primary checkout go live automatically, so `main` there is production.
- Worktree changes are not live until merged into the primary checkout's `main`. If merged on GitHub, run `git pull` in the primary checkout.
- Preview in a worktree with `npm run dev`. Don't use the primary checkout for experiments.
- If dependencies change, once they're on `main` run `npm install` in the primary checkout, on the host, then `docker restart gym-tracker`.
- If `compose.yml` changes, run `docker compose up -d` in the primary checkout.
- Logs: `docker logs -f gym-tracker`.
- Never use root or an Alpine image: files and `node_modules` are shared with the host.
- Routing, login and the app list belong to the `hub` repo. Don't change them from here.
- `data/` is the only copy of real user data. Never delete or overwrite it.
<!-- platform:end -->
