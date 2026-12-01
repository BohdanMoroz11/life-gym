import type { DB } from "../../shared/types.ts";
import { done, equipLabel, exMap, fmtW, isLight, programOf, targetAt } from "../../shared/logic.ts";

const pad = (n: number) => String(n).padStart(2, "0");
const day = (d: Date) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
const cell = (v: string | number | undefined) => {
  const s = v === undefined ? "" : String(v);
  return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
};

/** One row per set, oldest first. Exercises not done that day get one row with the reason. Opens in any spreadsheet. */
export function toCSV(db: DB): string {
  const m = exMap(db);
  const head = ["date", "time", "day", "light", "exercise", "equipment", "set", "weight_kg", "reps", "goal_reps", "not_done", "note_for_next_time", "session_note", "body_1to5", "head_1to5", "from_old_notes"];
  const rows = [head];
  for (const s of [...done(db)].reverse()) {
    const d = new Date(s.date);
    const base = [s.approx ? "" : day(d), s.approx ? "" : `${pad(d.getHours())}:${pad(d.getMinutes())}`, programOf(db, s.day)?.name ?? "Free session", isLight(s) ? `${s.light?.w ?? ""}% weight, ${s.light?.r ?? ""}% reps` : ""];
    const tail = [s.note ?? "", s.feel?.body ?? "", s.feel?.mind ?? "", s.approx ? "yes" : ""];
    for (const e of s.entries) {
      const ex = m.get(e.ex);
      const name = ex?.name ?? e.ex;
      const equip = ex ? equipLabel(ex) : "";
      if (!e.sets.length) {
        rows.push([...base, name, equip, "", "", "", "", e.skip === "unavailable" ? "machine not available" : "skipped", e.note ?? "", ...tail].map(String));
        continue;
      }
      e.sets.forEach((set, i) => {
        const goal = ex ? targetAt(e, ex, i).r : "";
        rows.push([...base, name, equip, i + 1, fmtW(set.w), set.r, goal, "", i === 0 ? (e.note ?? "") : "", ...tail].map(String));
      });
    }
  }
  return rows.map((r) => r.map(cell).join(",")).join("\r\n");
}

/** Save a file: the share sheet on phones (Save to Files, AirDrop, Mail), a normal download elsewhere. */
export async function saveFile(name: string, type: string, text: string) {
  // The BOM makes Excel read the CSV as UTF-8 (× and ½ survive).
  const file = new File([type === "text/csv" ? "﻿" + text : text], name, { type });
  // A blob link in a home-screen app on iPhone opens a preview with no way back, so phones share instead.
  if (matchMedia("(pointer: coarse)").matches && navigator.canShare?.({ files: [file] })) {
    try {
      await navigator.share({ files: [file] });
      return;
    } catch (e) {
      if ((e as Error).name === "AbortError") return;
      // Sharing blocked (e.g. inside the hub's frame): fall back to a download.
    }
  }
  const url = URL.createObjectURL(file);
  const a = Object.assign(document.createElement("a"), { href: url, download: name });
  document.body.append(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export const exportName = (ext: string) => `gym-${day(new Date())}.${ext}`;
