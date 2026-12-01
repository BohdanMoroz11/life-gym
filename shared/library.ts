import type { Exercise, Program, Work } from "./types.ts";

// Starter exercise library. Generic on purpose; personal tweaks live in data/gym.json.
const ex = (id: string, name: string, muscles: Work, kind: Exercise["kind"], inc: number, aim: number, side?: "each"): Exercise => ({
  id,
  name,
  muscles,
  kind,
  inc,
  aim,
  ...(side && { side }),
});

export const LIBRARY: Exercise[] = [
  ex("shrug", "Dumbbell shrug", { traps: 1 }, "dumbbell", 2.5, 15),
  ex("row", "Seated row", { "upper-back": 1, lats: 1, biceps: 0.5, "rear-delts": 0.5 }, "stack", 6, 10, "each"),
  ex("pulldown", "Lat pulldown", { lats: 1, "upper-back": 0.5, biceps: 0.5 }, "stack", 6, 10),
  ex("high-row", "High row", { lats: 1, "upper-back": 1, biceps: 0.5, "rear-delts": 0.5 }, "cable", 6, 10),
  ex("bicep", "Bicep curl machine", { biceps: 1 }, "plates", 2.5, 15),
  ex("hammer", "Hammer curl", { biceps: 1, forearms: 1 }, "dumbbell", 1, 10),
  ex("core", "Ab crunch", { abs: 1 }, "stack", 6, 12),
  ex("incline", "Incline dumbbell press", { chest: 1, "front-delts": 0.5, triceps: 0.5 }, "dumbbell", 2.5, 10),
  ex("shoulder-press", "Shoulder press", { "front-delts": 1, "side-delts": 0.5, triceps: 0.5 }, "stack", 6, 10),
  ex("tricep", "Tricep pushdown", { triceps: 1 }, "cable", 6, 12),
  ex("fly", "Chest fly", { chest: 1, "front-delts": 0.5 }, "stack", 6, 10),
  ex("lateral", "Lateral raise", { "side-delts": 1 }, "stack", 6, 15),
  ex("rotation", "Ab rotation", { obliques: 1, abs: 0.5 }, "stack", 6, 10),
  ex("bench", "Barbell bench press", { chest: 1, "front-delts": 0.5, triceps: 0.5 }, "barbell", 2.5, 8),
  ex("rear-delt", "Rear delt fly", { "rear-delts": 1, "upper-back": 0.5 }, "stack", 6, 15),
  ex("db-curl", "Dumbbell bicep curl", { biceps: 1 }, "dumbbell", 1, 12),
  ex("plank", "Plank (seconds as reps)", { abs: 1, obliques: 0.5 }, "bodyweight", 0, 60),
];

export const STARTER_PROGRAMS: Program[] = [
  { id: "back", name: "Back day", color: "blue", items: ["shrug", "row", "pulldown", "high-row", "bicep", "hammer", "core"] },
  { id: "chest", name: "Chest day", color: "red", items: ["incline", "shoulder-press", "tricep", "fly", "lateral", "rotation"] },
];
