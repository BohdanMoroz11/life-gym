import type { Color, DB, Entry, Exercise, Kind, Light, Mode, Muscle, Program, Session, SetLog, Target, Work } from "./types.ts";
import { LIBRARY, STARTER_PROGRAMS } from "./library.ts";

// ---------- muscles ----------

export type Region = "Chest" | "Shoulders" | "Back" | "Arms" | "Core" | "Legs";
export const MUSCLES: { id: Muscle; label: string; region: Region; hint?: string }[] = [
  { id: "chest", label: "Chest", region: "Chest" },
  { id: "front-delts", label: "Front delts", region: "Shoulders", hint: "front of the shoulder, pressing" },
  { id: "side-delts", label: "Side delts", region: "Shoulders", hint: "width, lateral raises" },
  { id: "rear-delts", label: "Rear delts", region: "Shoulders", hint: "back of the shoulder, rows and reverse flies" },
  { id: "lats", label: "Lats", region: "Back", hint: "pulldowns, rows to the hip" },
  { id: "upper-back", label: "Upper back", region: "Back", hint: "rhomboids and mid traps, rows" },
  { id: "traps", label: "Traps", region: "Back", hint: "upper traps, shrugs" },
  { id: "lower-back", label: "Lower back", region: "Back" },
  { id: "biceps", label: "Biceps", region: "Arms" },
  { id: "forearms", label: "Forearms", region: "Arms", hint: "hammer curls, grip" },
  { id: "triceps", label: "Triceps", region: "Arms" },
  { id: "abs", label: "Abs", region: "Core", hint: "crunches" },
  { id: "obliques", label: "Obliques", region: "Core", hint: "rotation, side bends" },
  { id: "quads", label: "Quads", region: "Legs" },
  { id: "hamstrings", label: "Hamstrings", region: "Legs" },
  { id: "glutes", label: "Glutes", region: "Legs" },
  { id: "calves", label: "Calves", region: "Legs" },
];
export const MUSCLE_LABEL = Object.fromEntries(MUSCLES.map((m) => [m.id, m.label])) as Record<Muscle, string>;
export const REGIONS: Region[] = ["Chest", "Shoulders", "Back", "Arms", "Core", "Legs"];
/** Main targets first, then the ones that help. */
export const workList = (w: Work) =>
  (Object.entries(w) as [Muscle, 1 | 0.5][]).sort((a, b) => b[1] - a[1] || MUSCLES.findIndex((m) => m.id === a[0]) - MUSCLES.findIndex((m) => m.id === b[0]));
/** "Lats; helps upper back, biceps". */
export function workLabel(w: Work): string {
  const main = workList(w).filter(([, v]) => v === 1).map(([m]) => MUSCLE_LABEL[m]);
  const helps = workList(w).filter(([, v]) => v === 0.5).map(([m]) => MUSCLE_LABEL[m].toLowerCase());
  return [main.join(", "), helps.length && `helps ${helps.join(", ")}`].filter(Boolean).join("; ") || "No muscles set";
}
/** Pull = back and biceps work, push = chest, front/side delts and triceps. */
const PULL: Muscle[] = ["lats", "upper-back", "traps", "rear-delts", "biceps"];
const PUSH: Muscle[] = ["chest", "front-delts", "side-delts", "triceps"];

export const LIGHT_DEFAULT: Light = { w: 80, r: 100 };
/** A break this long suggests a light session. */
export const COMEBACK_DAYS = 14;

const DAY_MS = 86_400_000;

// ---------- formatting ----------

export const fmtW = (w: number) => (Number.isInteger(w) ? String(w) : w.toFixed(2).replace(/0+$/, ""));

/** "15kg × 10, 12.5kg × 13"; identical sets collapse to "48kg × 10 (2 sets)". Works for sets and targets alike. */
export function fmtSets(sets: { w: number; r: number }[]): string {
  const out: string[] = [];
  for (let i = 0; i < sets.length; ) {
    let n = 1;
    while (i + n < sets.length && sets[i + n].w === sets[i].w && sets[i + n].r === sets[i].r) n++;
    out.push(`${fmtW(sets[i].w)}kg × ${sets[i].r}${n > 1 ? ` (${n} sets)` : ""}`);
    i += n;
  }
  return out.join(", ");
}
export const fmtTargets = (ts: Target[]) => fmtSets(ts);

export const ordinal = (n: number) => `${n}${n % 10 === 1 && n !== 11 ? "st" : n % 10 === 2 && n !== 12 ? "nd" : n % 10 === 3 && n !== 13 ? "rd" : "th"}`;

// ---------- equipment ----------

/** The dumbbell rack: 1-10 kg in 1 kg steps, then 12.5-30 in 2.5 kg steps. Dumbbell weights move along it. */
export const DUMBBELLS = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 12.5, 15, 17.5, 20, 22.5, 25, 27.5, 30];
export const RACK_LABEL = "1–10 kg by 1, then 12.5–30 kg by 2.5";

export const KINDS: { value: Kind; label: string; hint: string }[] = [
  { value: "stack", label: "Machine, pin stack", hint: "Moves by its stack step" },
  { value: "plates", label: "Machine, plates", hint: "0.5 kg steps, ±2.5 and ±5 jumps" },
  { value: "cable", label: "Cable", hint: "Moves by its stack step" },
  { value: "dumbbell", label: "Dumbbells", hint: `Weight per dumbbell, steps through the rack: ${RACK_LABEL}` },
  { value: "barbell", label: "Barbell", hint: "Total weight on the bar" },
  { value: "bodyweight", label: "Bodyweight", hint: "Added weight, 0 for none" },
];
export const KIND_LABEL = Object.fromEntries(KINDS.map((k) => [k.value, k.label])) as Record<Kind, string>;

export const isFree = (ex: Exercise) => ex.kind === "dumbbell" || ex.kind === "barbell" || ex.kind === "bodyweight";
/** Pin stacks and cables move by the stack step; plates and free weights by 0.5, with jump buttons for big changes. */
export const isStack = (ex: Exercise) => ex.kind === "stack" || ex.kind === "cable";
export const stepOf = (ex: Exercise) => (isStack(ex) ? ex.inc || 1 : 0.5);
const onRack = (ex: Exercise) => ex.kind === "dumbbell";
/** One stepper tap heavier: the next dumbbell on the rack, the next pin, or +0.5. Stays put at the top. */
export function stepUp(ex: Exercise, w: number): number {
  const next = onRack(ex) ? (DUMBBELLS.find((d) => d > w + 1e-9) ?? w) : +(w + stepOf(ex)).toFixed(2);
  return Math.max(w, capW(ex, next));
}
/** One stepper tap lighter. */
export function stepDown(ex: Exercise, w: number): number {
  if (onRack(ex)) return [...DUMBBELLS].reverse().find((d) => d < w - 1e-9) ?? w;
  return Math.max(0, +(w - stepOf(ex)).toFixed(2));
}
/** What "+weight" next time means: the next dumbbell, or the exercise's usual jump. */
export const heavier = (ex: Exercise, w: number) => (onRack(ex) ? stepUp(ex, w) : capW(ex, +(w + ex.inc).toFixed(2)));
/** A real weight near w that is lighter than (or equal to) from: the nearest dumbbell, or from minus whole jumps. */
export function lighterNear(ex: Exercise, from: number, w: number): number {
  if (from <= 0) return 0;
  if (onRack(ex)) {
    const ok = DUMBBELLS.filter((d) => d <= from + 1e-9);
    if (!ok.length) return from;
    // Ties go to the lighter one: it's a light day.
    return ok.reduce((best, d) => (Math.abs(d - w) < Math.abs(best - w) - 1e-9 || (Math.abs(Math.abs(d - w) - Math.abs(best - w)) < 1e-9 && d < best) ? d : best));
  }
  // Take off whole plates or pins, so the result is something the machine can actually be set to.
  const step = ex.kind === "bodyweight" ? 0.5 : ex.inc || 0.5;
  const out = +(from - Math.round((from - w) / step) * step).toFixed(2);
  return out > 0 ? out : Math.min(from, step);
}
/** The machine's top weight, if set: nothing goes past it. */
export const capW = (ex: Exercise, w: number) => (ex.max ? Math.min(ex.max, w) : w);
export const atMax = (ex: Exercise, w: number) => !!ex.max && w >= ex.max;
/** Maxed out: the heaviest target is at the machine's top weight, so only reps can go up. */
export const maxedOut = (ex: Exercise, ts: Target[]) => ts.some((t) => atMax(ex, t.w));

/** "Dumbbells, both arms together", "Machine, pin stack · one side at a time". */
export function equipLabel(ex: Exercise): string {
  if (ex.kind === "dumbbell") return ex.side === "each" ? "Dumbbell, one arm at a time" : "Dumbbells, both arms together";
  return KIND_LABEL[ex.kind] + (ex.side === "each" ? ", one side at a time" : "");
}
/** What the weight number means, shown under the stepper. */
export function weightMeaning(ex: Exercise): string | undefined {
  if (ex.kind === "dumbbell") return "kg per dumbbell";
  if (ex.side === "each") return "kg per side, reps per side";
  if (ex.kind === "bodyweight") return "added kg";
  return undefined;
}

// ---------- programs ----------

export const COLORS: Color[] = ["blue", "red", "yellow", "chalk"];
export const programOf = (db: DB, id: string | null | undefined) => (id ? db.programs.find((p) => p.id === id) : undefined);
export const sessionLabel = (db: DB, s: Session) => programOf(db, s.day)?.name ?? "Session";
/** Programs an exercise is in, by name. */
export const programsWith = (db: DB, exId: string) => db.programs.filter((p) => p.items.includes(exId));

// ---------- dates ----------

export function daysBetween(a: string | Date, b: string | Date = new Date()): number {
  const d = (x: string | Date) => {
    const t = new Date(x);
    return Date.UTC(t.getFullYear(), t.getMonth(), t.getDate());
  };
  return Math.round((d(b) - d(a)) / DAY_MS);
}

export function agoLabel(date: string): string {
  const d = daysBetween(date);
  if (d <= 0) return "today";
  if (d === 1) return "yesterday";
  if (d < 14) return `${d} days ago`;
  if (d < 60) return `${Math.round(d / 7)} weeks ago`;
  return `${Math.round(d / 30)} months ago`;
}

export const fmtDate = (iso: string, opts: Intl.DateTimeFormatOptions = { weekday: "short", day: "numeric", month: "short" }) =>
  new Date(iso).toLocaleDateString("en-GB", opts);

// ---------- lookups ----------

export const exMap = (db: DB) => new Map(db.exercises.map((e) => [e.id, e]));
export const done = (db: DB) => db.sessions.filter((s) => s.end).sort((a, b) => b.date.localeCompare(a.date));
/** Sessions logged in the app. Imported old notes (approx) are unreliable: guessed dates, typos, missing sets.
 *  They seed targets but never count toward records, streaks, balance or tips. */
export const logged = (db: DB) => done(db).filter((s) => !s.approx);
export const active = (db: DB) => db.sessions.find((s) => !s.end);
export const isLight = (s: Pick<Session, "mode">) => s.mode === "light";
/** What counts in records, trends, charts and muscle balance: logged, normal sessions. Light ones still count as showing up (streak, calendar). */
export const baseline = (db: DB) => logged(db).filter((s) => !isLight(s));
export const lightLabel = (l: Light = LIGHT_DEFAULT) => `${l.w}% weight, ${l.r}% reps`;

export function roundTo(w: number, inc: number): number {
  if (!inc) return Math.max(0, Math.round(w));
  return Math.max(inc, Math.round(w / inc) * inc);
}

export interface HistoryItem {
  session: Session;
  entry: Entry;
}

/** Entries with at least one set, newest first. */
export function history(db: DB, exId: string, skipSession?: string): HistoryItem[] {
  const out: HistoryItem[] = [];
  for (const s of done(db)) {
    if (s.id === skipSession) continue;
    const e = s.entries.find((x) => x.ex === exId && x.sets.length);
    if (e) out.push({ session: s, entry: e });
  }
  return out;
}

// ---------- reps and progression ----------

/** Rep goals people actually pick. "+reps" moves to the next one. */
export const AIMS = [5, 6, 8, 10, 12, 15, 18, 20];
export const nextAim = (r: number) => AIMS.find((a) => a > r) ?? r + 5;

/** At or over the goal = hit. One or two short = close (fine). Further short = a miss. */
export type Verdict = "hit" | "close" | "short";
export const verdict = (r: number, aim: number): Verdict => (r >= aim ? "hit" : r >= aim - 2 ? "close" : "short");

/** Today's target for set i, extending the plan with its last set when more sets are done than planned. */
export function targetAt(entry: Entry, ex: Exercise, i: number): Target {
  const plan = entry.plan ?? [];
  const t = plan[i] ?? plan[plan.length - 1];
  return { w: plan[i]?.w ?? entry.sets[i - 1]?.w ?? t?.w ?? ex.inc * 2, r: t?.r ?? ex.aim };
}

/** Next time, unchanged: the weights done today (or planned, for sets not done) with today's goals. */
export function sameNext(entry: Entry, ex: Exercise): Target[] {
  const n = Math.max(entry.plan?.length ?? 0, entry.sets.length);
  return Array.from({ length: n }, (_, i) => ({ w: entry.sets[i]?.w ?? targetAt(entry, ex, i).w, r: targetAt(entry, ex, i).r }));
}

export const nextOf = (entry: Entry, ex: Exercise) => entry.next ?? sameNext(entry, ex);

export interface NextOption {
  key: string;
  label: string;
  ts: Target[];
}

/**
 * The owner's progression, as one-tap choices. Usual path for 10kg × 10 (2 sets):
 * weight up on set 1 → reps up on set 2 (12, 15) → weight up on set 2 → repeat. Set 2 is never heavier than set 1.
 * Anything else (both up, lower the goal) goes through the per-set editor.
 */
export function nextOptions(entry: Entry, ex: Exercise): NextOption[] {
  const base = sameNext(entry, ex);
  const out: NextOption[] = [{ key: "same", label: "Same", ts: base }];
  if (!base.length) return out;
  // Capped at the machine's max: weight options vanish there and reps take over.
  const up = (w: number) => heavier(ex, w);
  const first = base[0];
  const rest = base.slice(1);
  const restName = rest.length > 1 ? `Sets 2–${base.length}` : "Set 2";
  const canUp1 = up(first.w) > first.w;
  if (canUp1) out.push({ key: "w1", label: rest.length ? `Set 1 → ${fmtW(up(first.w))}kg` : `→ ${fmtW(up(first.w))}kg`, ts: [{ ...first, w: up(first.w) }, ...rest] });
  if (!rest.length || !canUp1) out.push({ key: "r1", label: rest.length ? `Set 1 → ${nextAim(first.r)} reps` : `→ ${nextAim(first.r)} reps`, ts: [{ ...first, r: nextAim(first.r) }, ...rest] });
  if (!rest.length) return out;
  const sameAim = rest.every((t) => t.r === rest[0].r);
  out.push({ key: "r2", label: `${restName} → ${sameAim ? `${nextAim(rest[0].r)} reps` : "more reps"}`, ts: [first, ...rest.map((t) => ({ ...t, r: nextAim(t.r) }))] });
  // Heavier on set 2 starts over at set 1's rep goal (15kg × 10, 12.5kg × 15 → 15kg × 10 on both).
  const bumped = rest.map((t) => {
    const w = Math.max(t.w, Math.min(first.w, up(t.w)));
    return w > t.w ? { w, r: first.r } : t;
  });
  if (bumped.some((t, i) => t.w !== rest[i].w)) {
    const sameW = bumped.every((t) => t.w === bumped[0].w);
    out.push({ key: "w2", label: `${restName} → ${sameW ? `${fmtW(bumped[0].w)}kg × ${bumped[0].r}` : "heavier"}`, ts: [first, ...bumped] });
  }
  return out;
}

/** The last normal session with this exercise, before the given one. Light sessions never set targets. */
export function lastNormal(db: DB, exId: string, session?: Session): HistoryItem | undefined {
  return history(db, exId, session?.id).find((x) => !isLight(x.session) && (!session || x.session.date < session.date));
}

/** A light session newer than the last normal one: shown as info only. */
export function lastLight(db: DB, exId: string, session?: Session): HistoryItem | undefined {
  const h = history(db, exId, session?.id).find((x) => !session || x.session.date < session.date);
  return h && isLight(h.session) ? h : undefined;
}

/** What the last normal session said to do now. */
export function targetsFor(db: DB, ex: Exercise, skipSession?: string): Target[] {
  const h = history(db, ex.id, skipSession).find((x) => !isLight(x.session));
  if (!h) return [];
  return nextOf(h.entry, ex);
}

/** The note left last time for this exercise, if the last time had one. It's for one session only. */
export function noteFromLast(db: DB, exId: string, session: Session): HistoryItem | undefined {
  // A light session in between doesn't use up the note: it waits for the next normal one.
  for (const h of history(db, exId, session.id).filter((x) => x.session.date < session.date)) {
    if (h.entry.note) return h;
    if (!isLight(h.session)) return undefined;
  }
  return undefined;
}

/** Light session targets: weight and reps scaled separately, weight rounded to what the equipment can do. */
export function applyMode(ts: Target[], s: Pick<Session, "mode" | "light">, ex: Exercise): Target[] {
  if (!isLight(s)) return ts;
  const l = s.light ?? LIGHT_DEFAULT;
  return ts.map((t) => ({ w: l.w === 100 ? t.w : lighterNear(ex, t.w, (t.w * l.w) / 100), r: Math.max(1, Math.round((t.r * l.r) / 100)) }));
}

/** The program least recently trained (never trained first). */
export function suggestDay(db: DB): string | null {
  if (!db.programs.length) return null;
  const last = (p: Program) => done(db).find((s) => s.day === p.id)?.date ?? "";
  return [...db.programs].sort((a, b) => last(a).localeCompare(last(b)))[0].id;
}

export const newId = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
export const slug = (name: string) => name.toLowerCase().trim().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "") + "-" + Date.now().toString(36).slice(-4);

export function startSession(db: DB, day: string | null, mode: Mode, light?: Light): Session {
  const m = exMap(db);
  const ids = (programOf(db, day)?.items ?? []).filter((id) => m.has(id));
  const s: Session = { id: newId(), day, date: new Date().toISOString(), mode, ...(mode === "light" && { light: light ?? LIGHT_DEFAULT }), planned: ids, entries: [] };
  return { ...s, entries: ids.map((id) => newEntry(db, m.get(id)!, s)) };
}

export function newEntry(db: DB, ex: Exercise, s: Pick<Session, "mode" | "light">): Entry {
  let plan = targetsFor(db, ex);
  if (!plan.length) plan = [0, 1].map(() => ({ w: isStack(ex) ? ex.inc * 2 : 10, r: ex.aim }));
  return { ex: ex.id, sets: [], plan: applyMode(plan.map((t) => ({ ...t, w: capW(ex, t.w) })), s, ex) };
}

/** The light % changed mid-session: what isn't started yet gets re-scaled. */
export function relight(db: DB, s: Session, light: Light): Session {
  const m = exMap(db);
  const next = { ...s, light };
  return { ...next, entries: s.entries.map((e) => (started(e) || !m.has(e.ex) ? e : { ...e, plan: newEntry(db, m.get(e.ex)!, next).plan })) };
}

export const started = (e: Entry) => e.sets.length > 0;

/** The first set on an exercise puts it right after the ones already done, so entries keep the real order. */
export function markStarted(entries: Entry[], i: number): Entry[] {
  const out = [...entries];
  const [e] = out.splice(i, 1);
  const at = out.findIndex((x) => !started(x));
  out.splice(at < 0 ? out.length : at, 0, e);
  return out;
}

/** After the program changed mid-session: what's not started yet follows the new program. Done exercises stay put. */
export function followProgram(db: DB, s: Session, program: Program): Session {
  const m = exMap(db);
  const begun = s.entries.filter((e) => started(e) || e.skip);
  const waiting = new Map(s.entries.filter((e) => !begun.includes(e)).map((e) => [e.ex, e]));
  const fromProgram = program.items.filter((id) => m.has(id) && !begun.some((e) => e.ex === id)).map((id) => waiting.get(id) ?? newEntry(db, m.get(id)!, s));
  // Exercises added by hand today (never in the plan) stay too.
  const added = [...waiting.values()].filter((e) => !program.items.includes(e.ex) && !s.planned?.includes(e.ex));
  return { ...s, planned: program.items.filter((id) => m.has(id)), entries: [...begun, ...fromProgram, ...added] };
}

/** Defaults for a fresh database. */
export const emptyDB = (): DB => ({ version: 2, exercises: structuredClone(LIBRARY), programs: structuredClone(STARTER_PROGRAMS), sessions: [] });

// ---------- migration ----------

/** v1 had rep ranges, a fixed back/chest/legs day list and "machine" for every machine. */
export function migrate(raw: any): DB {
  const db = raw.version === 2 ? (raw as DB) : migrateV1(raw);
  // The old lighter (comeback, ~15% off) and deload (~40% off) modes became light sessions.
  for (const s of db.sessions as any[]) {
    if (s.mode === "comeback" || s.mode === "deload") Object.assign(s, { mode: "light", light: { w: s.mode === "deload" ? 60 : 90, r: 100 } });
  }
  // One muscle group per exercise became main and helping muscles.
  for (const e of db.exercises as (Exercise & { group?: string })[]) {
    if (e.muscles) continue;
    e.muscles = structuredClone(LIBRARY.find((l) => l.id === e.id)?.muscles ?? FROM_GROUP[e.group ?? "other"] ?? {});
    delete e.group;
  }
  return db;
}

const FROM_GROUP: Record<string, Work> = {
  back: { lats: 1, "upper-back": 1, biceps: 0.5 },
  traps: { traps: 1 },
  biceps: { biceps: 1 },
  chest: { chest: 1, "front-delts": 0.5, triceps: 0.5 },
  shoulders: { "front-delts": 1, "side-delts": 0.5 },
  triceps: { triceps: 1 },
  core: { abs: 1 },
  legs: { quads: 1, glutes: 1, hamstrings: 0.5 },
  other: {},
};

function migrateV1(raw: any): DB {
  const toT = (ts?: any[]) => ts?.map((t) => ("r" in t ? t : { w: t.w, r: t.hi }));
  const exercises: Exercise[] = raw.exercises
    .filter((e: { day?: string; group: string }) => e.day !== "legs")
    .map(({ day: _d, range, kind, ...e }: Exercise & { day?: string; range: [number, number] }) => ({ ...e, kind: (kind as string) === "machine" ? "stack" : kind, aim: e.aim ?? range?.[1] ?? 10 }));
  const sessions: Session[] = raw.sessions.map((s: Session) => ({
    ...s,
    day: s.day === "legs" ? null : s.day,
    entries: s.entries.map((e) => ({ ...e, plan: toT(e.plan), next: toT(e.next) })),
  }));
  const programs: Program[] = (["back", "chest"] as const).map((d, i) => {
    const last = sessions.filter((s) => s.end && s.day === d).sort((a, b) => b.date.localeCompare(a.date))[0];
    const items = last?.entries.length ? last.entries.map((e) => e.ex) : STARTER_PROGRAMS[i].items;
    return { ...STARTER_PROGRAMS[i], items: items.filter((id) => exercises.some((e) => e.id === id)) };
  });
  return { version: 2, exercises, programs, sessions };
}

// ---------- records & stats ----------

export const e1rm = (s: SetLog) => (s.r ? s.w * (1 + s.r / 30) : 0);
const better = (a: SetLog, b: SetLog) => a.w > b.w || (a.w === b.w && a.r > b.r);
export const topSet = (sets: SetLog[]) => sets.reduce<SetLog | undefined>((t, s) => (!t || better(s, t) ? s : t), undefined);

/**
 * The best a set position (set 1, set 2…) has done before this session, counting only sets that hit their goal:
 * a failed attempt (24kg × 7 against a goal of 10) doesn't become the bar, unless the goal was never hit there. Normal, logged sessions only.
 */
export function bestAt(db: DB, session: Session, exId: string, i: number): SetLog | undefined {
  const ex = db.exercises.find((e) => e.id === exId);
  if (!ex) return undefined;
  const before = history(db, exId).filter((h) => !h.session.approx && !isLight(h.session) && h.session.date < session.date && h.session.id !== session.id);
  const sets = before.flatMap((h) => (h.entry.sets[i] ? [{ s: h.entry.sets[i], hit: h.entry.sets[i].r >= targetAt(h.entry, ex, i).r }] : []));
  // Never hit the goal on this set yet: then the best attempt is what to beat.
  return topSet(sets.filter((x) => x.hit).map((x) => x.s)) ?? topSet(sets.map((x) => x.s));
}

/** Beats a best: heavier, or the same weight for more reps. */
export const beats = (s: { w: number; r: number }, best: SetLog | undefined) => !!best && better(s as SetLog, best);

/**
 * Bests in this entry, set by set: the goal was hit and it beats what that set did before.
 * A heavier set that missed the goal is an attempt, not a best. A first-ever set has nothing to beat.
 */
export function prsIn(db: DB, session: Session, entry: Entry, ex: Exercise): { i: number; set: SetLog }[] {
  if (isLight(session)) return [];
  return entry.sets.flatMap((set, i) => (set.r >= targetAt(entry, ex, i).r && beats(set, bestAt(db, session, entry.ex, i)) ? [{ i, set }] : []));
}

/** Where an exercise was done vs where the program had it, counting only what was done that day. */
export function orderShift(session: Session, exId: string): { done: number; planned: number } | undefined {
  if (!session.planned?.length) return undefined;
  const doneOrder = session.entries.filter(started).map((e) => e.ex);
  const plannedOrder = session.planned.filter((id) => doneOrder.includes(id));
  const done = doneOrder.indexOf(exId);
  const planned = plannedOrder.indexOf(exId);
  if (done < 0 || planned < 0) return undefined;
  return { done: done + 1, planned: planned + 1 };
}

export interface BestSet {
  i: number; // set position
  set: SetLog;
  was?: SetLog; // the bar it beat
}

/** One normal session with this exercise, worked out for charts and trends. */
export interface Point {
  session: Session;
  entry: Entry;
  date: string;
  approx?: boolean;
  /** Sets that were a new best for their position, same rule as prsIn. */
  bests: BestSet[];
  /** Average strength of the working sets (see strength()). */
  score: number;
  /** kg × reps, all sets. */
  volume: number;
}

/**
 * One number per set that folds weight and reps together: the estimated one-rep max (Epley).
 * 25kg × 18 and 27.5kg × 15 land close, so a rep gain and a weight gain both show as progress.
 * Bodyweight with nothing added: just the reps.
 */
export const strength = (s: { w: number; r: number }) => (s.w > 0 ? e1rm(s as SetLog) : s.r);

const mean = (xs: number[]) => (xs.length ? xs.reduce((a, b) => a + b, 0) / xs.length : 0);

/**
 * Every normal session with this exercise, oldest first. Light ones would read as drops.
 * Bests are found in one pass, set position by set position, the same way prsIn does it live.
 */
export function series(db: DB, exId: string): Point[] {
  const ex = db.exercises.find((e) => e.id === exId);
  const items = history(db, exId)
    .filter(({ session }) => !isLight(session))
    .reverse();
  // The usual number of sets: a one-off extra finisher shouldn't drag the average down.
  const counts = items.filter((h) => !h.session.approx).map((h) => h.entry.sets.length);
  const usual = counts.length ? [...counts].sort((a, b) => counts.filter((c) => c === b).length - counts.filter((c) => c === a).length || b - a)[0] : 2;
  const hit: (SetLog | undefined)[] = [];
  const any: (SetLog | undefined)[] = [];
  return items.map(({ session, entry }) => {
    const bests: BestSet[] = [];
    if (!session.approx && ex) {
      entry.sets.forEach((set, i) => {
        const goal = set.r >= targetAt(entry, ex, i).r;
        const bar = hit[i] ?? any[i];
        if (goal && beats(set, bar)) bests.push({ i, set, was: bar });
      });
      entry.sets.forEach((set, i) => {
        if (set.r >= targetAt(entry, ex, i).r) hit[i] = topSet([hit[i], set].filter((x): x is SetLog => !!x));
        any[i] = topSet([any[i], set].filter((x): x is SetLog => !!x));
      });
    }
    return {
      session,
      entry,
      date: session.date,
      approx: session.approx,
      bests,
      score: mean(entry.sets.slice(0, Math.max(1, usual)).map(strength)),
      volume: entry.sets.reduce((a, s) => a + s.w * s.r, 0),
    };
  });
}

export type Trend = "up" | "flat" | "down" | "new";
const real = (points: Point[]) => points.filter((x) => !x.approx);

/** Strength change, last 3 sessions against the 3 before (as a fraction: 0.05 = 5% up). Undefined until 4 sessions. */
export function change(points: Point[]): number | undefined {
  const p = real(points);
  if (p.length < 4) return undefined;
  const recent = mean(p.slice(-3).map((x) => x.score));
  const before = mean(p.slice(-6, -3).map((x) => x.score));
  return before ? recent / before - 1 : undefined;
}

export function trend(points: Point[]): Trend {
  const c = change(points);
  if (c === undefined) return "new";
  if (c > 0.02) return "up";
  if (c < -0.03) return "down";
  return "flat";
}

/** Logged sessions since the last one with a new best. The very first session has nothing to beat. */
export function stalledFor(points: Point[]): number {
  const p = real(points);
  let n = 0;
  for (let i = p.length - 1; i > 0; i--) {
    if (p[i].bests.length) break;
    n++;
  }
  return n;
}

/** Strength from the first logged session to the latest (fraction). */
export function sinceStart(points: Point[]): number | undefined {
  const p = real(points);
  if (p.length < 2 || !p[0].score) return undefined;
  return p[p.length - 1].score / p[0].score - 1;
}

/** The best each set position has done (goal hit; failed attempts only if the goal was never hit there). */
export function bestSets(db: DB, exId: string): SetLog[] {
  const ex = db.exercises.find((e) => e.id === exId);
  if (!ex) return [];
  const p = real(series(db, exId));
  const n = Math.max(0, ...p.map((x) => x.entry.sets.length));
  return Array.from({ length: n }, (_, i) => {
    const sets = p.flatMap((x) => (x.entry.sets[i] ? [{ s: x.entry.sets[i], hit: x.entry.sets[i].r >= targetAt(x.entry, ex, i).r }] : []));
    return topSet(sets.filter((x) => x.hit).map((x) => x.s)) ?? topSet(sets.map((x) => x.s))!;
  }).filter(Boolean);
}

export interface BestEvent extends BestSet {
  ex: Exercise;
  session: Session;
}

/** New bests across all exercises in the last `days`, newest first. */
export function recentBests(db: DB, days = 30): BestEvent[] {
  return db.exercises
    .filter((e) => !e.oneoff)
    .flatMap((ex) => series(db, ex.id).flatMap((p) => (daysBetween(p.date) <= days ? p.bests.map((b) => ({ ...b, ex, session: p.session })) : [])))
    .sort((a, b) => b.session.date.localeCompare(a.session.date) || a.i - b.i);
}

// ---------- muscles worked ----------

export interface MuscleRow {
  m: Muscle;
  /** Counted sets: a main target counts 1 per set, a helper ½. */
  total: number;
  perWeek: number;
  from: { ex: Exercise; sets: number; share: 1 | 0.5 }[];
}

/**
 * Sets per muscle over the last `days`, normal logged sessions only. A set counts fully for each main muscle
 * and half for each helping one (a pulldown: 1 for lats, ½ for upper back and biceps).
 */
export function muscleSets(db: DB, days = 28): { weeks: number; rows: Record<Muscle, MuscleRow>; uncounted: Exercise[] } {
  const rows = Object.fromEntries(MUSCLES.map(({ id }) => [id, { m: id, total: 0, perWeek: 0, from: [] }])) as unknown as Record<Muscle, MuscleRow>;
  const m = exMap(db);
  const sets = new Map<string, number>();
  for (const s of baseline(db)) {
    if (daysBetween(s.date) >= days) continue;
    for (const e of s.entries) if (e.sets.length) sets.set(e.ex, (sets.get(e.ex) ?? 0) + e.sets.length);
  }
  // Fewer weeks of history than the window: average over what there is.
  const first = logged(db).at(-1);
  const weeks = Math.max(1, Math.min(days, first ? daysBetween(first.date) + 1 : days) / 7);
  const uncounted: Exercise[] = [];
  for (const [id, n] of sets) {
    const ex = m.get(id);
    if (!ex) continue;
    const work = workList(ex.muscles ?? {});
    if (!work.length) uncounted.push(ex);
    for (const [muscle, share] of work) {
      rows[muscle].total += n * share;
      rows[muscle].from.push({ ex, sets: n, share });
    }
  }
  for (const r of Object.values(rows)) {
    r.perWeek = r.total / weeks;
    r.from.sort((a, b) => b.share - a.share || b.sets * b.share - a.sets * a.share);
  }
  return { weeks, rows, uncounted };
}

// ---------- summary ----------

export interface Window {
  sessions: number;
  sets: number;
  bests: number;
  /** Median session length in minutes. */
  minutes?: number;
}

/** The last `days` and the `days` before them, for "vs before" comparisons. */
export function windows(db: DB, days = 28): { now: Window; before: Window } {
  const bests = db.exercises.filter((e) => !e.oneoff).flatMap((ex) => series(db, ex.id).filter((p) => p.bests.length).map((p) => ({ date: p.date, n: p.bests.length })));
  const win = (from: number, to: number): Window => {
    const ss = logged(db).filter((s) => daysBetween(s.date) >= from && daysBetween(s.date) < to);
    const mins = ss
      .map((s) => (new Date(s.end!).getTime() - new Date(s.date).getTime()) / 60000)
      .filter((x) => x > 5 && x < 240)
      .sort((a, b) => a - b);
    return {
      sessions: ss.length,
      sets: ss.reduce((a, s) => a + s.entries.reduce((b, e) => b + e.sets.length, 0), 0),
      bests: bests.filter((b) => daysBetween(b.date) >= from && daysBetween(b.date) < to).reduce((a, b) => a + b.n, 0),
      minutes: mins.length ? Math.round(mins[Math.floor(mins.length / 2)]) : undefined,
    };
  };
  return { now: win(0, days), before: win(days, days * 2) };
}

/** Monday of the week containing d (local time). */
export function weekStart(d: Date): Date {
  const x = new Date(d.getFullYear(), d.getMonth(), d.getDate());
  x.setDate(x.getDate() - ((x.getDay() + 6) % 7));
  return x;
}

/** Weeks in a row (up to this one) with at least one session. This week only breaks it once it's over. */
export function weekStreak(db: DB): number {
  const weeks = new Set(logged(db).map((s) => weekStart(new Date(s.date)).getTime()));
  const w = weekStart(new Date());
  let n = weeks.has(w.getTime()) ? 1 : 0;
  for (;;) {
    w.setDate(w.getDate() - 7);
    if (!weeks.has(w.getTime())) return n;
    n++;
  }
}

// ---------- tips ----------

export interface Tip {
  id: string;
  tone: "good" | "info" | "nudge";
  text: string;
  ex?: string;
}

export function tips(db: DB): Tip[] {
  const out: Tip[] = [];
  const sessions = logged(db);
  const last = done(db)[0];

  if (last) {
    const gap = daysBetween(last.date);
    if (gap >= COMEBACK_DAYS)
      out.push({ id: "gap", tone: "info", text: `${gap} days since the last session. Showing up matters more than the weight today, so a light session (say 80% weight) is a good way back in.` });
  }

  for (const ex of db.exercises) {
    if (ex.archived || ex.oneoff) continue;
    const p = series(db, ex.id).filter((x) => !x.approx);
    if (!p.length || daysBetween(p[p.length - 1].date) > 45) continue;
    const stuck = stalledFor(p);
    if (stuck < 4) continue;
    const w = p[p.length - 1].entry.sets[0]?.w ?? 0;
    const down = ex.kind === "dumbbell" ? stepDown(ex, w) : Math.max(0, +(w - ex.inc).toFixed(2));
    const text = atMax(ex, w)
      ? `${ex.name} is at the machine's max (${fmtW(ex.max!)} kg) and hasn't set a new best in ${stuck} sessions. Add a rep at a time, slow the lowering down, or swap to a harder variation.`
      : down < w
        ? `${ex.name} hasn't set a new best in ${stuck} sessions. Drop the first set to ${fmtW(down)} kg and build the reps back up.`
        : `${ex.name} hasn't set a new best in ${stuck} sessions. Try a different rep goal or a variation for a few weeks.`;
    out.push({ id: `stall-${ex.id}`, tone: "nudge", ex: ex.id, text });
  }

  const { rows } = muscleSets(db, 28);
  const sum = (ms: Muscle[]) => ms.reduce((a, m) => a + rows[m].total, 0);
  const pull = Math.round(sum(PULL));
  const push = Math.round(sum(PUSH));
  if (pull + push >= 20) {
    if (push > pull * 1.6) out.push({ id: "bal", tone: "nudge", text: `About ${push} pushing sets vs ${pull} pulling in 4 weeks. More pulling evens it out.` });
    else if (pull > push * 1.6) out.push({ id: "bal", tone: "nudge", text: `About ${pull} pulling sets vs ${push} pushing in 4 weeks. More pushing evens it out.` });
  }

  // Six straight weeks of 2+ sessions without a light one.
  const perWeek = new Map<number, Session[]>();
  for (const s of sessions) {
    const k = weekStart(new Date(s.date)).getTime();
    perWeek.set(k, [...(perWeek.get(k) ?? []), s]);
  }
  let solid = 0;
  const w = weekStart(new Date());
  for (let i = 0; i < 12; i++) {
    const ss = perWeek.get(w.getTime()) ?? [];
    if (ss.some(isLight)) break;
    if (ss.length >= 2) solid++;
    else if (i > 0) break;
    w.setDate(w.getDate() - 7);
  }
  if (solid >= 6) out.push({ id: "deload", tone: "info", text: `${solid} solid weeks in a row. A lighter week now tends to make the next block go better. Make the next one a light session.` });

  const order = { nudge: 0, info: 1, good: 2 };
  return out.sort((a, b) => order[a.tone] - order[b.tone]);
}
