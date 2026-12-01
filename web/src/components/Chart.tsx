import { useEffect, useMemo, useRef, useState } from "react";
import type { DB, Exercise } from "../../../shared/types.ts";
import { agoLabel, fmtDate, fmtSets, fmtW, history, isLight, lightLabel, orderShift, ordinal, series, strength, targetAt, verdict, type Point } from "../../../shared/logic.ts";
import { cx, go } from "../lib.ts";
import { Choice } from "./ui.tsx";

export type Metric = "strength" | "weight" | "reps" | "volume";

const METRIC: Record<Metric, { label: string; title: string; sub: string; unit: string }> = {
  strength: {
    label: "Strength",
    title: "Strength per set, kg",
    sub: "Weight and reps folded into one number (an estimated one-rep max), so more reps and more weight both push the line up.",
    unit: "kg",
  },
  weight: { label: "Weight", title: "Weight per set, kg", sub: "Just the weight. Rep gains don't show here.", unit: "kg" },
  reps: { label: "Reps", title: "Reps per set", sub: "Just the reps. A drop often means the weight went up.", unit: "reps" },
  volume: { label: "Volume", title: "Volume, kg", sub: "Weight × reps, all sets added up.", unit: "kg" },
};

// Set 1 is the loud line; later sets step down in lightness and get a dash pattern, so they're told apart without color.
const LINES = [
  { stroke: "var(--color-chalk)", dash: undefined },
  { stroke: "var(--color-mute)", dash: "6 4" },
  { stroke: "var(--color-faint)", dash: "2 4" },
];

const valueOf = (m: Metric, s: { w: number; r: number }) => (m === "strength" ? strength(s) : m === "weight" ? s.w : s.r);
const fmtV = (m: Metric, v: number) => (m === "reps" ? String(v) : m === "volume" ? Math.round(v).toLocaleString("en-GB") : fmtW(Math.round(v * 2) / 2));

/** The metric switch plus the chart. Normal sessions only; light ones would read as drops. */
export function ProgressChart({ db, ex, compact }: { db: DB; ex: Exercise; compact?: boolean }) {
  const points = useMemo(() => series(db, ex.id), [db, ex.id]);
  const noWeight = points.every((p) => p.entry.sets.every((s) => !s.w));
  const metrics: Metric[] = noWeight ? ["reps", "volume"] : ["strength", "weight", "reps", "volume"];
  const [metric, setMetric] = useState<Metric>(metrics[0]);
  const m = METRIC[metric];
  return (
    <div>
      {!compact && <h2 className="mb-1 font-semibold">{m.title}</h2>}
      <p className="mb-3 text-sm text-mute">
        {m.sub} {points.some((p) => p.approx) && "Hollow dots come from the old notes and may be off."}
      </p>
      {metrics.length > 1 && (
        <div className="mb-2">
          <Choice value={metric} onChange={setMetric} options={metrics.map((k) => ({ value: k, label: METRIC[k].label }))} />
        </div>
      )}
      <SetChart points={points} metric={metric} height={compact ? 170 : 210} />
    </div>
  );
}

/** One line per set position (volume: one line for the session). Crosshair and readout on hover or tap. */
function SetChart({ points, metric, height: H }: { points: Point[]; metric: Metric; height: number }) {
  const box = useRef<HTMLDivElement>(null);
  const [w, setW] = useState(0);
  const [hi, setHi] = useState<number | null>(null);
  useEffect(() => {
    const ro = new ResizeObserver(([e]) => setW(e.contentRect.width));
    if (box.current) ro.observe(box.current);
    return () => ro.disconnect();
  }, []);
  if (points.length < 2) return <p className="rounded-2xl bg-mat p-4 text-sm text-mute">A line shows up after two normal sessions.</p>;

  // values[line][session], undefined where that set wasn't done.
  const nLines = metric === "volume" ? 1 : Math.min(3, Math.max(...points.map((p) => p.entry.sets.length)));
  const values: (number | undefined)[][] =
    metric === "volume"
      ? [points.map((p) => p.volume)]
      : Array.from({ length: nLines }, (_, i) => points.map((p) => (p.entry.sets[i] ? valueOf(metric, p.entry.sets[i]) : undefined)));
  const all = values.flat().filter((v): v is number => v !== undefined);

  const pad = { l: 38, r: nLines > 1 ? 44 : 12, t: 12, b: 26 };
  const { lo, top, ticks } = niceScale(Math.min(...all), Math.max(...all), metric === "reps");
  const X = (i: number) => pad.l + (i / (points.length - 1)) * (w - pad.l - pad.r);
  const Y = (v: number) => pad.t + (1 - (v - lo) / (top - lo)) * (H - pad.t - pad.b);
  const si = hi ?? points.length - 1;
  const sel = points[si];

  const pick = (clientX: number) => {
    const r = box.current!.getBoundingClientRect();
    const i = Math.round(((clientX - r.left - pad.l) / (w - pad.l - pad.r)) * (points.length - 1));
    setHi(Math.max(0, Math.min(points.length - 1, i)));
  };

  // End labels, nudged apart when lines finish close together.
  const ends = values
    .map((vs, li) => {
      const last = [...vs.keys()].reverse().find((i) => vs[i] !== undefined);
      return last === undefined ? undefined : { li, y: Y(vs[last]!) };
    })
    .filter((x): x is { li: number; y: number } => !!x)
    .sort((a, b) => a.y - b.y);
  for (let i = 1; i < ends.length; i++) ends[i].y = Math.max(ends[i].y, ends[i - 1].y + 14);

  const bestIdx = new Set(sel.bests.map((b) => b.i));
  return (
    <div className="rounded-2xl bg-mat p-4">
      <div className="mb-2 min-h-12 text-sm">
        <div className="flex flex-wrap items-baseline gap-x-2">
          <span className="text-mute">{sel.approx ? "Old notes" : fmtDate(sel.date)}</span>
          {sel.bests.length > 0 && <span className="rounded-md bg-green/15 px-1.5 py-px text-xs font-semibold text-green">New best</span>}
        </div>
        <div className="num text-xl leading-snug">
          {metric === "volume" ? (
            <>
              {fmtV(metric, sel.volume)}kg <span className="font-sans text-sm text-mute">from {fmtSets(sel.entry.sets)}</span>
            </>
          ) : (
            sel.entry.sets.map((s, i) => (
              <span key={i} className="mr-3 inline-block whitespace-nowrap">
                {fmtW(s.w)}kg × {s.r}
                {bestIdx.has(i) && <span className="ml-0.5 text-sm text-green" aria-label="new best">▲</span>}
                {metric === "strength" && s.w > 0 && <span className="ml-1 font-sans text-sm text-mute">≈ {fmtV(metric, strength(s))}</span>}
              </span>
            ))
          )}
        </div>
      </div>
      <div
        ref={box}
        className="w-full touch-pan-y overflow-hidden"
        onPointerMove={(e) => pick(e.clientX)}
        onPointerDown={(e) => pick(e.clientX)}
        onPointerLeave={() => setHi(null)}
      >
        {w > 0 && (
          <svg width={w} height={H} role="img" aria-label={`${METRIC[metric].title} over ${points.length} sessions`}>
            {ticks.map((t) => (
              <g key={t}>
                <line x1={pad.l} x2={w - pad.r} y1={Y(t)} y2={Y(t)} stroke="var(--color-rule)" strokeWidth={1} />
                <text x={pad.l - 8} y={Y(t) + 4} textAnchor="end" fontSize={12} fill="var(--color-faint)">
                  {fmtV(metric, t)}
                </text>
              </g>
            ))}
            <text x={pad.l} y={H - 6} fontSize={12} fill="var(--color-faint)">
              {points[0].approx ? "old notes" : fmtDate(points[0].date, { day: "numeric", month: "short" })}
            </text>
            <text x={w - pad.r} y={H - 6} textAnchor="end" fontSize={12} fill="var(--color-faint)">
              {fmtDate(points[points.length - 1].date, { day: "numeric", month: "short" })}
            </text>
            <line x1={X(si)} x2={X(si)} y1={pad.t} y2={H - pad.b} stroke="var(--color-faint)" strokeWidth={1} />
            {values
              .map((vs, li) => ({ vs, li }))
              .reverse()
              .map(({ vs, li }) => (
                <g key={li}>
                  <polyline
                    points={vs.flatMap((v, i) => (v === undefined ? [] : [`${X(i)},${Y(v)}`])).join(" ")}
                    fill="none"
                    stroke={LINES[li].stroke}
                    strokeDasharray={LINES[li].dash}
                    strokeWidth={2}
                    strokeLinejoin="round"
                    strokeLinecap="round"
                  />
                  {vs.map((v, i) => {
                    if (v === undefined) return null;
                    const p = points[i];
                    const best = metric !== "volume" && p.bests.some((b) => b.i === li);
                    return (
                      <circle
                        key={i}
                        cx={X(i)}
                        cy={Y(v)}
                        r={i === si ? 5.5 : 4}
                        fill={p.approx ? "var(--color-mat)" : best ? "var(--color-green)" : LINES[li].stroke}
                        stroke={p.approx ? LINES[li].stroke : "var(--color-mat)"}
                        strokeWidth={2}
                      />
                    );
                  })}
                </g>
              ))}
            {nLines > 1 &&
              ends.map((e) => (
                <text key={e.li} x={w - pad.r + 8} y={e.y + 4} fontSize={12} fill="var(--color-mute)">
                  Set {e.li + 1}
                </text>
              ))}
          </svg>
        )}
      </div>
      <div className="mt-2 flex flex-wrap items-center gap-x-4 gap-y-1 text-sm text-mute">
        {nLines > 1 &&
          values.map((_, li) => (
            <span key={li} className="flex items-center gap-1.5">
              <svg width={22} height={8} aria-hidden>
                <line x1={1} x2={21} y1={4} y2={4} stroke={LINES[li].stroke} strokeDasharray={LINES[li].dash} strokeWidth={2} strokeLinecap="round" />
              </svg>
              Set {li + 1}
            </span>
          ))}
        {metric !== "volume" && points.some((p) => p.bests.length) && (
          <span className="flex items-center gap-1.5">
            <span className="h-2.5 w-2.5 rounded-full bg-green" aria-hidden />
            New best
          </span>
        )}
      </div>
    </div>
  );
}

/** Round ticks around the data, at least a little span so a flat line sits mid-chart instead of on an edge. */
function niceScale(min: number, max: number, whole = false) {
  const span = Math.max(max - min, Math.max(2, max * 0.1));
  const raw = span / 3;
  const mag = 10 ** Math.floor(Math.log10(raw));
  const step = Math.max(whole ? 1 : 0, [1, 2, 2.5, 5, 10].filter((k) => !whole || k !== 2.5).map((k) => k * mag).find((s) => s >= raw)!);
  let lo = Math.floor((min - span * 0.15) / step) * step;
  if (lo < 0) lo = 0;
  const top = Math.ceil((max + span * 0.15) / step) * step;
  const ticks: number[] = [];
  for (let t = lo; t <= top + 1e-9; t += step) ticks.push(+t.toFixed(4));
  return { lo, top, ticks };
}

/**
 * Every session with this exercise, newest first: sets with new bests marked and misses in amber,
 * light sessions, order changes and the note left for next time.
 */
export function SessionRows({ db, ex, link }: { db: DB; ex: Exercise; link?: boolean }) {
  const h = history(db, ex.id);
  const bests = useMemo(() => new Map(series(db, ex.id).map((p) => [p.session.id, new Set(p.bests.map((b) => b.i))])), [db, ex.id]);
  if (!h.length) return <p className="rounded-2xl bg-mat px-4 py-3 text-sm text-mute">Not logged yet.</p>;
  return (
    <div className="divide-y divide-rule/60 rounded-2xl bg-mat">
      {h.map(({ session, entry }) => {
        const b = bests.get(session.id);
        const o = orderShift(session, ex.id);
        const body = (
          <>
            <div className="flex flex-wrap items-baseline gap-x-2 text-sm">
              <span className="text-chalk">{session.approx ? "Old notes" : fmtDate(session.date)}</span>
              {!session.approx && <span className="text-faint">{agoLabel(session.date)}</span>}
              {isLight(session) && <span className="text-mute">· light ({lightLabel(session.light)})</span>}
              {o && o.done !== o.planned && (
                <span className="text-faint">
                  · done {ordinal(o.done)}, planned {ordinal(o.planned)}
                </span>
              )}
            </div>
            <div className={cx("num mt-0.5 text-xl leading-snug", isLight(session) && "text-mute")}>
              {entry.sets.map((s, i) => {
                const best = b?.has(i);
                const short = !isLight(session) && !session.approx && verdict(s.r, targetAt(entry, ex, i).r) === "short";
                return (
                  <span key={i} className={cx("mr-3 inline-block whitespace-nowrap", best && "text-green", short && "text-amber")}>
                    {fmtW(s.w)}kg × {s.r}
                    {best && (
                      <span className="ml-0.5 text-sm" aria-label="new best">
                        ▲
                      </span>
                    )}
                    {short && <span className="ml-1 font-sans text-xs">goal {targetAt(entry, ex, i).r}</span>}
                  </span>
                );
              })}
            </div>
            {entry.note && <p className="mt-1 border-l-2 border-yellow pl-2 text-sm text-chalk">{entry.note}</p>}
          </>
        );
        return link ? (
          <button key={session.id} onClick={() => go(`/s/${session.id}`)} className="block w-full px-4 py-3 text-left hover:bg-bench active:bg-bench">
            {body}
          </button>
        ) : (
          <div key={session.id} className="px-4 py-3">
            {body}
          </div>
        );
      })}
    </div>
  );
}
