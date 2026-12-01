import { useEffect, useMemo, useRef, useState } from "react";
import type { DB, Mode, Muscle } from "../../../shared/types.ts";
import {
  agoLabel,
  change,
  daysBetween,
  fmtDate,
  fmtSets,
  fmtW,
  isLight,
  logged,
  MUSCLES,
  muscleSets,
  programOf,
  programsWith,
  recentBests,
  REGIONS,
  sessionLabel,
  series,
  stalledFor,
  tips,
  trend,
  weekStart,
  weekStreak,
  windows,
  type Point,
  type Tip,
  type Trend,
} from "../../../shared/logic.ts";
import { cx, dayColor, go, markStyle } from "../lib.ts";
import { pill } from "./ui.tsx";

export function ProgressPage({ db }: { db: DB }) {
  const real = logged(db);
  const now = new Date();
  const thisMonth = real.filter((s) => new Date(s.date).getMonth() === now.getMonth() && new Date(s.date).getFullYear() === now.getFullYear()).length;
  const streak = weekStreak(db);
  const t = useMemo(() => tips(db), [db]);
  const monthName = now.toLocaleDateString("en-GB", { month: "long" });

  return (
    <div className="pt-4 pb-10">
      <h1 className="num text-5xl uppercase">Progress</h1>
      <p className="num mt-3 max-w-2xl text-3xl leading-tight text-mute">
        <span className="text-chalk">{thisMonth}</span> {thisMonth === 1 ? "session" : "sessions"} in {monthName}.{" "}
        {streak > 1 ? (
          <>
            <span className="text-chalk">{streak}</span> weeks in a row.
          </>
        ) : real.length ? (
          <>Every week with one session keeps the chain going.</>
        ) : (
          <>Stats start with the first session you log here.</>
        )}
      </p>

      <Tiles db={db} />

      <div className="mt-8 grid grid-cols-1 gap-8 lg:grid-cols-2 [&>*]:min-w-0">
        <div className="space-y-8">
          <section>
            <h2 className="mb-3 font-semibold">When you trained</h2>
            <Calendar db={db} />
          </section>
          {t.length > 0 && (
            <section>
              <h2 className="mb-3 font-semibold">Worth knowing</h2>
              <TipList tips={t} db={db} />
            </section>
          )}
          <section>
            <h2 className="mb-3 font-semibold">New bests, last 30 days</h2>
            <Bests db={db} />
          </section>
        </div>
        <section>
          <h2 className="mb-1 font-semibold">Sets per muscle, per week</h2>
          <p className="mb-3 text-sm text-mute">
            Average of the last 4 weeks. A set counts 1 for the muscles it mainly works and ½ for the ones that help (a pulldown: 1 for lats, ½ for upper back and biceps). Around 10 a
            week is where growth usually happens. Tap a muscle to see its exercises.
          </p>
          <Muscles db={db} />
        </section>
      </div>

      <section className="mt-8">
        <h2 className="mb-1 font-semibold">Exercises</h2>
        <p className="mb-3 text-sm text-mute">Trend = strength over the last 3 sessions vs the 3 before, every set counted, so more reps on the second set shows too. Tap one for its chart.</p>
        <ExerciseList db={db} />
      </section>
    </div>
  );
}

/** Last 4 weeks against the 4 before. */
function Tiles({ db }: { db: DB }) {
  const { now, before } = useMemo(() => windows(db, 28), [db]);
  if (!logged(db).length) return null;
  const tiles = [
    { label: "Sessions", v: now.sessions, was: before.sessions },
    { label: "Sets", v: now.sets, was: before.sets },
    { label: "New bests", v: now.bests, was: before.bests },
    { label: "Typical session", v: now.minutes, was: before.minutes, unit: "min" },
  ];
  return (
    <div className="mt-6">
      <h2 className="mb-2 text-sm text-mute">Last 4 weeks</h2>
      <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
        {tiles.map((t) => (
          <div key={t.label} className="min-w-0 rounded-2xl bg-mat px-4 py-3">
            <div className="text-sm text-mute">{t.label}</div>
            <div className="num text-4xl leading-tight">
              {t.v ?? "–"}
              {t.unit && t.v !== undefined && <span className="ml-1 font-sans text-base text-mute">{t.unit}</span>}
            </div>
            <div className="text-xs text-faint">{t.was !== undefined ? `${t.was}${t.unit ? ` ${t.unit}` : ""} the 4 weeks before` : "nothing the 4 weeks before"}</div>
          </div>
        ))}
      </div>
    </div>
  );
}

const half = (x: number) => {
  const h = Math.round(x * 2) / 2;
  if (!h) return x > 0 ? "<½" : "0";
  return `${Math.floor(h) || ""}${h % 1 ? "½" : ""}`;
};

function Muscles({ db }: { db: DB }) {
  const { rows, uncounted } = useMemo(() => muscleSets(db, 28), [db]);
  const [open, setOpen] = useState<Muscle | null>(null);
  // Legs only show up once there are leg sets.
  const shown = MUSCLES.filter((m) => m.region !== "Legs" || rows[m.id].total > 0);
  const max = Math.max(12, ...shown.map((m) => rows[m.id].perWeek)) * 1.08;
  const pos = (v: number) => `${(v / max) * 100}%`;
  return (
    <div className="rounded-2xl bg-mat p-4">
      {/* bar area starts after the label column: the 10-a-week marker lines up across rows */}
      <div className="mb-1 grid grid-cols-[6.5rem_1fr_2.5rem] gap-3 text-xs text-faint">
        <span />
        <span className="relative h-4">
          <span className="absolute -translate-x-1/2" style={{ left: pos(10) }}>
            10/wk
          </span>
        </span>
      </div>
      {REGIONS.filter((r) => shown.some((m) => m.region === r)).map((r) => (
        <div key={r} className="mb-2 last:mb-0">
          <div className="text-xs font-semibold text-faint uppercase">{r}</div>
          {shown
            .filter((m) => m.region === r)
            .map((m) => {
              const row = rows[m.id];
              const on = open === m.id;
              return (
                <div key={m.id}>
                  <button
                    onClick={() => setOpen(on ? null : m.id)}
                    aria-expanded={on}
                    className={cx("grid min-h-10 w-full grid-cols-[6.5rem_1fr_2.5rem] items-center gap-3 rounded-lg text-left active:bg-bench", on && "bg-bench")}
                  >
                    <span className="truncate pl-1 text-sm text-chalk">{m.label}</span>
                    <span className="relative h-3">
                      <span className="absolute inset-y-[-6px] w-px bg-rule" style={{ left: pos(10) }} />
                      {row.perWeek > 0 && <span className="absolute inset-y-0 left-0 rounded-r-[4px] bg-chalk/75" style={{ width: pos(row.perWeek) }} />}
                    </span>
                    <span className={cx("num pr-1 text-right text-lg", row.perWeek ? "text-chalk" : "text-faint")}>{half(row.perWeek)}</span>
                  </button>
                  {on && (
                    <div className="mt-1 mb-2 rounded-lg bg-floor/60 px-3 py-2 text-sm">
                      {m.hint && <p className="mb-1 text-faint">{m.hint}</p>}
                      {row.from.length ? (
                        <ul className="space-y-1">
                          {row.from.map((f) => (
                            <li key={f.ex.id} className="flex items-baseline gap-2">
                              <span className="min-w-0 flex-1 truncate">{f.ex.name}</span>
                              <span className="shrink-0 text-mute">
                                {f.sets} {f.sets === 1 ? "set" : "sets"}
                                {f.share === 0.5 ? ` × ½ (helps)` : ""}
                              </span>
                            </li>
                          ))}
                          <li className="border-t border-rule/60 pt-1 text-mute">
                            {half(row.total)} in 4 weeks, {half(row.perWeek)} a week
                          </li>
                        </ul>
                      ) : (
                        <p className="text-mute">Nothing in the last 4 weeks. Set the muscles an exercise works on its Edit page.</p>
                      )}
                    </div>
                  )}
                </div>
              );
            })}
        </div>
      ))}
      {uncounted.length > 0 && <p className="mt-2 text-sm text-faint">Not counted (no muscles set): {uncounted.map((e) => e.name).join(", ")}.</p>}
    </div>
  );
}

function Bests({ db }: { db: DB }) {
  const all = useMemo(() => recentBests(db, 30), [db]);
  const [more, setMore] = useState(false);
  if (!all.length) return <p className="rounded-2xl bg-mat p-4 text-sm text-mute">None in the last 30 days. A best is a set that hits its goal and beats what that set did before.</p>;
  const shown = more ? all : all.slice(0, 6);
  return (
    <div>
      <div className="divide-y divide-rule/60 rounded-2xl bg-mat">
        {shown.map((b) => (
          <button key={`${b.session.id}-${b.ex.id}-${b.i}`} onClick={() => go(`/ex/${b.ex.id}`)} className="flex w-full items-center gap-3 px-4 py-2.5 text-left hover:bg-bench active:bg-bench">
            <span className="text-green" aria-hidden>
              ▲
            </span>
            <span className="min-w-0 flex-1">
              <span className="block truncate font-medium">{b.ex.name}</span>
              <span className="block text-sm text-mute">
                Set {b.i + 1} · {agoLabel(b.session.date)}
                {b.was && (
                  <>
                    {" "}
                    · was {fmtW(b.was.w)}kg × {b.was.r}
                  </>
                )}
              </span>
            </span>
            <span className="num shrink-0 text-xl">
              {fmtW(b.set.w)}kg × {b.set.r}
            </span>
          </button>
        ))}
      </div>
      {all.length > 6 && (
        <button onClick={() => setMore(!more)} className={cx(pill, "mt-2 w-full")}>
          {more ? "Show fewer" : `Show all ${all.length}`}
        </button>
      )}
    </div>
  );
}

export function TipList({ tips, db }: { tips: Tip[]; db: DB }) {
  const color = { good: "var(--color-green)", info: "var(--color-blue)", nudge: "var(--color-amber)" };
  const icon = { good: "▲", info: "i", nudge: "!" };
  return (
    <ul className="space-y-2">
      {tips.map((t) => (
        <li key={t.id}>
          <button disabled={!t.ex} onClick={() => t.ex && go(`/ex/${t.ex}`)} className="flex w-full gap-3 rounded-2xl bg-mat p-4 text-left enabled:hover:bg-bench">
            <span className="grid h-6 w-6 shrink-0 place-items-center rounded-full text-xs font-bold text-floor" style={{ background: color[t.tone] }} aria-hidden>
              {icon[t.tone]}
            </span>
            <span className="text-sm leading-relaxed">{t.text}</span>
          </button>
        </li>
      ))}
      {!tips.length && db.sessions.length > 0 && <li className="text-sm text-mute">Nothing to flag.</li>}
    </ul>
  );
}

/** Week columns (Mon at the top), newest on the right. Imported sessions are left out: their dates are guesses. */
function Calendar({ db }: { db: DB }) {
  const WEEKS = 26;
  const byDay = new Map<string, { day: string | null; mode: Mode; id: string; label: string }>();
  for (const s of logged(db)) byDay.set(new Date(s.date).toDateString(), { day: s.day, mode: s.mode, id: s.id, label: sessionLabel(db, s) + (isLight(s) ? ", light" : "") });
  const anyLight = logged(db).some(isLight);
  const start = weekStart(new Date());
  start.setDate(start.getDate() - (WEEKS - 1) * 7);
  const ref = useRef<HTMLDivElement>(null);
  const [hover, setHover] = useState<string | null>(null);
  useEffect(() => {
    if (ref.current) ref.current.scrollLeft = ref.current.scrollWidth;
  }, []);

  const weeks = Array.from({ length: WEEKS }, (_, w) =>
    Array.from({ length: 7 }, (_, d) => {
      const x = new Date(start);
      x.setDate(start.getDate() + w * 7 + d);
      return x;
    }),
  );

  return (
    <div className="rounded-2xl bg-mat p-4">
      <div ref={ref} className="no-scrollbar overflow-x-auto">
        <div className="flex w-max gap-[3px]">
          {weeks.map((days, w) => (
            <div key={w} className="flex flex-col gap-[3px]">
              <span className="h-4 w-[18px] overflow-visible text-xs whitespace-nowrap text-faint">{days.some((d) => d.getDate() === 1) || w === 0 ? days[6].toLocaleDateString("en-GB", { month: "short" }) : ""}</span>
              {days.map((d) => {
                const s = byDay.get(d.toDateString());
                const future = d > new Date();
                const label = `${fmtDate(d.toISOString())}: ${s ? s.label : "rest"}`;
                return s ? (
                  <button
                    key={d.getTime()}
                    onClick={() => go(`/s/${s.id}`)}
                    onMouseEnter={() => setHover(label)}
                    onFocus={() => setHover(label)}
                    onMouseLeave={() => setHover(null)}
                    className={cx("grid h-[18px] w-[18px] place-items-center rounded-[4px] text-[10px] font-bold", isLight(s) ? "text-chalk" : "text-floor")}
                    style={markStyle(db, s)}
                    aria-label={label}
                  >
                    {programOf(db, s.day)?.name.charAt(0).toUpperCase() ?? ""}
                  </button>
                ) : (
                  <span key={d.getTime()} className={cx("h-[18px] w-[18px] rounded-[4px]", future ? "bg-transparent" : "bg-bench/70")} />
                );
              })}
            </div>
          ))}
        </div>
      </div>
      <div className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-1 text-sm text-mute">
        {db.programs.map((p) => (
          <span key={p.id} className="flex items-center gap-1.5">
            <span className="h-3 w-3 rounded-[3px]" style={{ background: dayColor(db, p.id) }} />
            {p.name}
          </span>
        ))}
        {anyLight && (
          <span className="flex items-center gap-1.5">
            <span className="h-3 w-3 rounded-[3px]" style={{ boxShadow: "inset 0 0 0 2px var(--color-mute)" }} />
            Light
          </span>
        )}
        <span className="flex-1" />
        <span className="text-chalk">{hover ?? "Last 6 months"}</span>
      </div>
    </div>
  );
}

const TREND: Record<Trend, { label: string; icon: string; cls: string }> = {
  up: { label: "climbing", icon: "▲", cls: "text-green" },
  flat: { label: "steady", icon: "=", cls: "text-mute" },
  down: { label: "slipping", icon: "▼", cls: "text-amber" },
  new: { label: "new", icon: "", cls: "text-faint" },
};

function ExerciseList({ db }: { db: DB }) {
  const rows = db.exercises
    .filter((e) => !e.archived && !e.oneoff)
    .map((e) => ({ e, p: series(db, e.id) }))
    .filter((x) => x.p.length);
  const groups = [...db.programs.map((p) => ({ id: p.id, name: p.name })), { id: "other", name: "Other" }];
  const home = (exId: string) => programsWith(db, exId)[0]?.id ?? "other";
  if (!rows.length) return <p className="text-sm text-mute">Log a few sessions and each exercise gets its own trend here.</p>;
  return (
    <div className="grid grid-cols-1 gap-6 md:grid-cols-2">
      {groups.map((g) => {
        const rs = rows.filter((x) => home(x.e.id) === g.id);
        if (!rs.length) return null;
        return (
          <div key={g.id}>
            <h3 className="mb-2 flex items-center gap-2 text-sm text-mute">
              <span className="h-3 w-1.5 rounded-full" style={{ background: dayColor(db, g.id === "other" ? null : g.id) }} />
              {g.name}
            </h3>
            <div className="divide-y divide-rule/60 rounded-2xl bg-mat">
              {rs.map(({ e, p }) => {
                const real = p.filter((x) => !x.approx);
                const tr = TREND[trend(p)];
                const c = change(p);
                const last = p[p.length - 1];
                const stuck = stalledFor(p);
                const lastBest = [...real].reverse().find((x) => x.bests.length);
                return (
                  <button key={e.id} onClick={() => go(`/ex/${e.id}`)} className="flex w-full items-center gap-3 px-4 py-3 text-left hover:bg-bench active:bg-bench">
                    <div className="min-w-0 flex-1">
                      <div className="font-medium">{e.name}</div>
                      <div className="num text-lg leading-snug text-chalk">{fmtSets(last.entry.sets)}</div>
                      <div className="text-sm text-mute">
                        {last.approx ? "old notes" : agoLabel(last.date)}
                        {real.length > 1 && (
                          <>
                            {" · "}
                            {!lastBest ? "no new best yet" : stuck === 0 ? <span className="text-green">new best last time</span> : `no new best in ${stuck}`}
                          </>
                        )}
                      </div>
                    </div>
                    <Spark points={real} />
                    <div className={cx("w-[4.5rem] shrink-0 text-right text-sm leading-tight", tr.cls)}>
                      <span className="block">
                        <span aria-hidden>{tr.icon}</span> {tr.label}
                      </span>
                      {c !== undefined && <span className="num block text-lg">{`${c >= 0 ? "+" : "−"}${Math.abs(Math.round(c * 100))}%`}</span>}
                    </div>
                  </button>
                );
              })}
            </div>
          </div>
        );
      })}
    </div>
  );
}

/** Strength per session (average over the working sets), last 12 sessions. */
function Spark({ points }: { points: Point[] }) {
  const p = points.slice(-12);
  const W = 64;
  const H = 28;
  if (p.length < 2) return <span className="w-16 shrink-0" />;
  const ys = p.map((x) => x.score);
  const lo = Math.min(...ys);
  const hi = Math.max(...ys);
  const y = (v: number) => (hi === lo ? H / 2 : H - 4 - ((v - lo) / (hi - lo)) * (H - 8));
  const x = (i: number) => 4 + (i / (p.length - 1)) * (W - 8);
  return (
    <svg width={W} height={H} aria-hidden className="shrink-0">
      <polyline points={p.map((v, i) => `${x(i)},${y(v.score)}`).join(" ")} fill="none" stroke="var(--color-mute)" strokeWidth={2} strokeLinejoin="round" strokeLinecap="round" />
      <circle cx={x(p.length - 1)} cy={y(ys[ys.length - 1])} r={4} fill={p[p.length - 1].bests.length ? "var(--color-green)" : "var(--color-chalk)"} stroke="var(--color-mat)" strokeWidth={2} />
    </svg>
  );
}
