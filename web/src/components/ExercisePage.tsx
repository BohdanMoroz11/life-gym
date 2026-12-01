import { useRef, useState } from "react";
import type { DB, Exercise } from "../../../shared/types.ts";
import { agoLabel, bestSets, change, equipLabel, fmtDate, fmtTargets, fmtW, maxedOut, programsWith, series, sinceStart, stalledFor, targetsFor, workLabel } from "../../../shared/logic.ts";
import { COLOR_VAR, cx, go, useSaveExercise } from "../lib.ts";
import { ProgressChart, SessionRows } from "./Chart.tsx";
import { ExerciseForm } from "./Exercises.tsx";
import { MaxTag, pill, Toggle } from "./ui.tsx";

export function ExercisePage({ db, id }: { db: DB; id: string }) {
  const ex = db.exercises.find((e) => e.id === id);
  if (!ex) return <p className="py-16 text-center text-mute">No exercise with that name.</p>;
  return (
    <div className="pt-4 pb-10">
      <button onClick={() => history_back()} className={pill}>
        ‹ Back
      </button>
      <div className="mt-2 flex items-center gap-3">
        <span className="h-10 w-2 shrink-0 rounded-full" style={{ background: programsWith(db, ex.id)[0] ? COLOR_VAR[programsWith(db, ex.id)[0].color] : "var(--color-faint)" }} />
        <div>
          <h1 className="num text-4xl leading-none uppercase">{ex.name}</h1>
          <p className="text-mute">{equipLabel(ex)}</p>
          <p className="text-sm text-faint">{workLabel(ex.muscles ?? {})}</p>
        </div>
      </div>
      {ex.note && <p className="mt-4 rounded-xl border-l-4 border-chalk bg-mat px-3.5 py-3 text-[17px] whitespace-pre-line">{ex.note}</p>}
      {targetsFor(db, ex).length > 0 && (
        <p className="mt-4 text-mute">
          Next time <span className="num text-xl text-chalk">{fmtTargets(targetsFor(db, ex))}</span>
          {maxedOut(ex, targetsFor(db, ex)) && (
            <>
              {" "}
              <MaxTag /> <span className="text-sm">{fmtW(ex.max!)}kg is the top, reps from here</span>
            </>
          )}
        </p>
      )}

      <Summary db={db} ex={ex} />

      <div className="mt-6 grid gap-8 lg:grid-cols-[minmax(0,1fr)_22rem]">
        <div className="min-w-0 space-y-6">
          <section>
            <ProgressChart db={db} ex={ex} />
          </section>
          <section>
            <h2 className="mb-1 font-semibold">Every time</h2>
            <p className="mb-2 text-sm text-mute">
              <span className="text-green">▲</span> new best for that set · <span className="text-amber">amber</span> = 3+ reps short of the goal
            </p>
            <SessionRows db={db} ex={ex} link />
          </section>
        </div>
        <Settings key={ex.id} ex={ex} />
      </div>
    </div>
  );
}

const pct = (x: number) => `${x >= 0 ? "+" : "−"}${Math.abs(Math.round(x * 100))}%`;

/** The headline numbers: where it's going, the best per set, when the last best was. */
export function Summary({ db, ex }: { db: DB; ex: Exercise }) {
  const p = series(db, ex.id).filter((x) => !x.approx);
  if (!p.length) return null;
  const c = change(p);
  const all = sinceStart(p);
  const last = [...p].reverse().find((x) => x.bests.length);
  const stuck = stalledFor(p);
  const best = bestSets(db, ex.id);
  const tile = "min-w-0 rounded-2xl bg-mat px-4 py-3";
  return (
    <div className="mt-5 grid grid-cols-2 gap-2 sm:grid-cols-4">
      <div className={tile}>
        <div className="text-sm text-mute">Last 3 vs 3 before</div>
        <div className={cx("num text-3xl", c === undefined ? "text-faint" : c > 0.02 ? "text-green" : c < -0.03 ? "text-amber" : "text-chalk")}>{c === undefined ? "–" : pct(c)}</div>
        <div className="text-xs text-faint">{c === undefined ? "needs 4 sessions" : "strength, avg per set"}</div>
      </div>
      <div className={tile}>
        <div className="text-sm text-mute">Since you started</div>
        <div className="num text-3xl">{all === undefined ? "–" : pct(all)}</div>
        <div className="text-xs text-faint">
          {p.length} {p.length === 1 ? "session" : "sessions"} logged
        </div>
      </div>
      <div className={tile}>
        <div className="text-sm text-mute">Last new best</div>
        <div className="num text-3xl">{last ? (stuck === 0 ? "Last time" : agoLabel(last.date)) : "–"}</div>
        <div className="text-xs text-faint">{last ? (stuck ? `${stuck} ${stuck === 1 ? "session" : "sessions"} since` : fmtDate(last.date)) : "none yet"}</div>
      </div>
      <div className={tile}>
        <div className="text-sm text-mute">Best per set</div>
        {best.slice(0, 3).map((s, i) => (
          <div key={i} className="flex items-baseline gap-1.5">
            <span className="text-xs text-faint">{i + 1}</span>
            <span className="num text-xl whitespace-nowrap">
              {fmtW(s.w)}kg × {s.r}
            </span>
          </div>
        ))}
      </div>
    </div>
  );
}

const history_back = () => (window.history.length > 1 ? window.history.back() : go("/exercises"));

function Settings({ ex }: { ex: Exercise }) {
  const save = useSaveExercise();
  const [e, setE] = useState(ex);
  const t = useRef<ReturnType<typeof setTimeout>>(undefined);
  const set = (next: Exercise) => {
    setE(next);
    clearTimeout(t.current);
    t.current = setTimeout(() => save(next), 400);
  };
  return (
    <section className="space-y-4 self-start rounded-2xl bg-mat p-4">
      <h2 className="font-semibold">Setup</h2>
      <ExerciseForm value={e} onChange={set} />
      <Toggle label="Hidden" sub="Leaves the lists. History stays." value={!!e.archived} onChange={(archived) => set({ ...e, archived: archived || undefined })} />
    </section>
  );
}
