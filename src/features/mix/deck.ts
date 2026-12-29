import type { Concept, Goal, Model } from "@shared/types";
import { shuffle } from "@/lib/util";
import { isDue } from "@/lib/learning";

export type Beat =
  | { kind: "puzzle"; prompt: string; options: number[]; answer: number; explanation: string; art: string[] }
  | { kind: "demo"; demo: string }
  | { kind: "recall"; id: string }
  | { kind: "diagram"; id: string };

export function puzzle(kind: number, n: number): Extract<Beat, { kind: "puzzle" }> {
  const people = Array.from("ABCDEFGH".slice(0, n));
  const ordered = n * (n - 1);
  const pairs = ordered / 2;
  const factorial = people.reduce((a, _, i) => a * (i + 1), 1);
  const rounds = [
    {
      prompt: "Pick a captain and a deputy. How many ways can you fill both jobs?",
      answer: ordered,
      options: [ordered, pairs, n * n],
      explanation:
        n +
        " people could be captain. That leaves " +
        (n - 1) +
        " choices for deputy. Swapping their jobs changes the outcome, so multiply " +
        n +
        " × " +
        (n - 1) +
        ".",
    },
    {
      prompt: "Two friends get concert tickets. How many different pairs could go?",
      answer: pairs,
      options: [pairs, ordered, n * n],
      explanation:
        "A with B is the same pair as B with A. Counting in order gives " +
        ordered +
        " arrangements, so divide by 2 to get " +
        pairs +
        " pairs.",
    },
    {
      prompt: "Line everyone up for a photo. How many different lines can you make?",
      answer: factorial,
      options: [factorial, factorial / 2, n ** n],
      explanation:
        "Each time you place a person, one fewer is left. Multiply " +
        people.map((_, i) => n - i).join(" × ") +
        " to get " +
        factorial +
        ". That’s what " +
        n +
        "! means.",
    },
    {
      prompt: "Make a two-letter code. You can use a letter twice. How many codes work?",
      answer: n * n,
      options: [n * n, ordered, pairs],
      explanation: "AA and BB are allowed, so the second slot still has all " + n + " choices. That gives " + n + " × " + n + " codes.",
    },
  ];
  const round = rounds[kind % rounds.length];
  return { kind: "puzzle", ...round, options: shuffle(round.options), art: people };
}

export function buildDeck(model: Model, goal: Goal | undefined, size: number): Beat[] {
  const skills = shuffle((goal?.conceptIds ?? []).map((id) => model.concepts[id]).filter(Boolean));
  const priority = (c: Concept) =>
    (c.gap ? 16 : 0) + (isDue(c) ? 8 : 0) + (c.studyNote?.body ? 4 : 0) + (c.studyNote?.pinned ? 2 : 0) + (c.evidence.length ? 1 : 0);
  skills.sort((a, b) => priority(b) - priority(a));
  const name = [goal?.title, goal?.summary].join(" ");
  const counting = /permutation|combination|counting principle|factorial/i.test(name);
  const demo = counting ? "count" : /parabola|quadratic/i.test(name) ? "curve" : /animal cell|cell biology|organelles/i.test(name) ? "cell" : "";
  const items: Beat[] = [];
  let step = Math.floor(Math.random() * 4);
  let n = 4 + Math.floor(Math.random() * 5);
  const addPuzzle = () => {
    items.push(puzzle(step++, n));
    n = n === 8 ? 4 : n + 1;
  };
  if (!goal) {
    for (const id of shuffle(["count", "curve", "cell"])) {
      addPuzzle();
      items.push({ kind: "demo", demo: id });
    }
    while (items.length < size) addPuzzle();
  } else {
    if (counting && !skills[0]?.gap) addPuzzle();
    for (const c of skills) {
      if (c.gap || c.studyNote?.body || c.summary) items.push({ kind: "recall", id: c.id });
      if (c.diagram?.length) items.push({ kind: "diagram", id: c.id });
      if (items.length >= size) break;
      if (counting && items.length % 2 === 0) addPuzzle();
    }
    if (demo) items.splice(1, 0, { kind: "demo", demo });
    if (counting) while (items.length < size) addPuzzle();
  }
  return items.slice(0, size);
}
