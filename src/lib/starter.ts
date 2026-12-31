import type { Concept, Model } from "@shared/types";
import type { Card } from "./lesson";
export const sample = "teach-me-counting";
const topics = [
  [
    "Counting choices",
    "When each first choice goes with every second choice, multiply.",
    "Imagine 3 shirts and 2 hats. Each shirt can go with either hat. Draw two branches from each of three shirts and you get 6 outfits.",
    "Why multiply?",
  ],
  [
    "Arranging people",
    "When order matters, count each position separately.",
    "Four friends are racing. There are 4 choices for gold. The winner can’t also win silver, so there are 3 left for silver. That gives 4 × 3 = 12 podium pairs.",
    "What changes after the first pick?",
  ],
  [
    "Choosing a team",
    "A pair without roles gets counted twice if you count in order.",
    "Pick two of four friends. There are 12 ordered pairs, but Ali with Jo and Jo with Ali are the same team. Divide by 2 to get 6 teams.",
    "Why divide by two?",
  ],
  [
    "Factorials",
    "Multiply from the number of people down to one.",
    "Line up 4 friends for a photo. After each choice one fewer remains. The number of lines is 4 × 3 × 2 × 1 = 24. We write 4! as a shortcut.",
    "What does a factorial mean?",
  ],
  [
    "Repeats allowed",
    "If an item can be reused, the next slot still has all the choices.",
    "A two-letter code uses A, B or C. Even AA works. Each first letter goes with 3 second letters, giving 3 × 3 = 9 codes.",
    "What if a letter can repeat?",
  ],
];
const ids = topics.map((_, i) => sample + "-" + i);
export function addSample(model: Model) {
  const now = Date.now();
  if (model.goals[sample]) {
    model.goals[sample].archived = false;
    return;
  }
  model.goals[sample] = {
    id: sample,
    title: "Permutations and combinations",
    createdAt: now,
    updatedAt: now,
    conceptIds: ids.slice(),
    plan: ids.slice(),
    phase: "teaching",
    units: [
      { title: "Does order matter?", conceptIds: ids.slice(0, 3) },
      { title: "Lines and codes", conceptIds: ids.slice(3) },
    ],
  };
  delete model.tombstones[sample];
  topics.forEach(([name, summary, example, cue], i) => {
    const id = ids[i];
    delete model.tombstones[id];
    model.concepts[id] = {
      id,
      name,
      summary,
      kind: "procedural",
      difficulty: i < 2 ? 1 : 2,
      status: "unknown",
      mastery: 0,
      evidence: [],
      misconceptions: [],
      goalIds: [sample],
      createdAt: now,
      updatedAt: now,
      prereqs: i ? [ids[i === 2 ? 1 : 0]] : [],
      studyNote: { body: summary + "\n\n" + example },
      whiteboard: [{ cue, text: summary }],
    };
  });
}

export function starter(c?: Concept) {
  return !!c && ids.includes(c.id) && c.goalIds.includes(sample);
}
export function problem(i: number, n: number, m: number) {
  const line = Array.from({ length: n }, (_, j) => n - j);
  const prompts = [
    [
      "You own " + n + " shirts and " + m + " hats. How many outfits use one of each?",
      n * m,
      "Each of the " + n + " shirts goes with " + m + " hats. Multiply " + n + " × " + m,
    ],
    [
      "There are " + n + " runners. How many ways can gold and silver go to different people?",
      n * (n - 1),
      "Choose the winner first. There are " + (n - 1) + " people left for silver. Multiply " + n + " × " + (n - 1),
    ],
    [
      "Pick two of " + n + " students for the same job. How many different teams are possible?",
      (n * (n - 1)) / 2,
      "Count in order, then remove the duplicate for every swap. " + n + " × " + (n - 1) + " ÷ 2",
    ],
    ["How many ways can " + n + " friends stand in a line?", line.reduce((a, b) => a * b, 1), "One fewer choice each time. " + line.join(" × ")],
    [
      "A two-letter code uses an alphabet of " + n + " letters. Repeats are allowed. How many codes are there?",
      n * n,
      "Each slot still has " + n + " options. Multiply " + n + " × " + n,
    ],
  ][i];
  return {
    type: "input" as const,
    prompt: String(prompts[0]),
    answer: String(prompts[1]),
    numeric: true,
    explain: prompts[2] + " = " + prompts[1] + ".",
    hint: topics[i][1],
  };
}
export function sampleQuestions(c: Concept, total: number) {
  const i = ids.indexOf(c.id);
  const start = Math.floor(Math.random() * 7);
  const choices = Array.from({ length: 7 }, (_, j) => problem(i, 3 + ((start + j) % 7), 2 + ((start + j) % 5)));
  const used = new Set([c.gap?.prompt, ...(c.chains ?? []).slice(-4).map((x) => x.prompt)]);
  return choices.sort((a, b) => Number(used.has(a.prompt)) - Number(used.has(b.prompt))).slice(0, total);
}
export function sampleLesson(c: Concept): Card[] {
  const [first, second] = sampleQuestions(c, 2);
  const [title, keyIdea, body] = topics[ids.indexOf(c.id)];
  const intro =
    c.evidence.length || c.taught?.length
      ? { title: "Review · " + title, body: c.gap ? "Last time you tried this one. " + c.gap.prompt + "\n\n" + c.gap.solution : keyIdea }
      : { title, body };
  return [{ type: "teach", ...intro, keyIdea }, first, second, { type: "recap", body: keyIdea + "\n\n" + body }];
}
