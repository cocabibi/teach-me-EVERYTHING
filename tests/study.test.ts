import { describe, expect, it, vi } from "vitest";
import type { Concept } from "../shared/types";
import { normalizeState } from "../shared/defaults";
import type { QuestionCard } from "../src/lib/lesson";

vi.stubGlobal("localStorage", { getItem: () => null });
vi.stubGlobal("document", { addEventListener() {}, querySelector: () => null });
vi.stubGlobal("window", globalThis);
const { checkSolution, localGrade, lessonNote, normalizeCard, trackGap } = await import("../src/lib/lesson");
const { testPool, testSlots } = await import("../src/lib/test");

const input = (answer: string): QuestionCard => ({ type: "input", prompt: "How many?", answer });
const skill = (id: string) => normalizeState({ model: { concepts: { [id]: { id, name: id } } } } as never).model.concepts[id];

describe("keyboard math and grading", () => {
  it.each([
    ["5!", "120"],
    ["5 p 2", "20"],
    ["5c3", "10"],
    ["3 over 4", "0.75"],
    ["square root of 49", "7"],
    ["x = 8", "8"],
    ["3 squared", "9"],
    ["0.1 + 0.2", "0.3"],
    ["the answer is 2^4", "16"],
    ["3 times 4", "12"],
    ["50%", "0.5"],
    ["1,000", "1000"],
    ["−2", "-2"],
  ])("recognizes %s", (answer, key) => expect(localGrade(input(key), answer)).toEqual({ correct: true }));

  it.each([
    ["5!", "5"],
    ["999", "1000"],
    ["0.00001", "0"],
    ["1.01", "1"],
    ["0.333", "1/3"],
  ])("doesn't round %s into %s", (answer, key) => {
    expect(localGrade({ type: "input", prompt: "?", answer: key, accept: [answer], tolerance: 0.05 }, answer)).toEqual({ correct: false });
    expect(localGrade({ type: "choice", prompt: "?", answer: 0, options: [key, answer] }, answer)).toEqual({ correct: false });
  });
  it("excludes unsuitable input and malformed option keys", () => {
    expect(normalizeCard(input("y = x^2 + 1"))).toBeNull();
    expect(normalizeCard(input("±4"))).toBeNull();
    expect(normalizeCard({ type: "choice", prompt: "?", options: ["1", "2"], answer: null })).toBeNull();
    expect(normalizeCard({ type: "choice", prompt: "?", options: ["1", "", "2"], answer: 1 })).toBeNull();
  });
  it("holds out a conflicting key, calculation or ambiguous options", () => {
    expect(checkSolution(input("60"), { answer: "5P3", calculation: "5*4*3" })).toBe(true);
    expect(checkSolution(input("60"), { answer: "60", calculation: "5*4" })).toBe(false);
    expect(checkSolution(input("60"), { answer: "59" })).toBe(false);
    expect(checkSolution(input("60"), { answer: "60", invalid: true })).toBe(false);
    expect(checkSolution({ type: "choice", prompt: "?", options: ["0.5", "1/2"], answer: 0 }, { answer: "0.5" })).toBe(false);
  });
});

describe("retention", () => {
  it("requires two consecutive independent test successes and resets after a miss", () => {
    const c = skill("a");
    const respond = (correct: boolean, test = true) =>
      trackGap(c, input("6"), { correct, score: Number(correct), attempts: 1, answer: correct ? "6" : "7" }, test);
    respond(false);
    respond(true, false);
    expect(c.gap?.streak).toBe(0);
    respond(true);
    expect(c.gap?.streak).toBe(1);
    respond(false);
    respond(true);
    expect(c.gap?.streak).toBe(1);
    respond(true);
    expect(c.gap).toBeUndefined();
  });
  it("rotates untested skills into mixed tests and isolates gaps", () => {
    const group: Concept[] = Array.from({ length: 12 }, (_, i) => skill(String(i)));
    group[0].testedAt = 50;
    group[1].status = "shaky";
    expect(testPool(group)).not.toContain(group[0]);
    expect(testPool(group, true)).toEqual([group[1]]);
    expect(testSlots([group[0]])).toHaveLength(2);
    expect(testSlots(group)).toHaveLength(10);
  });
  it("prefers the recap and falls back to unique takeaways", () => {
    const card = { key: "a", conceptId: "x", card: { type: "teach" as const, body: "long explanation", keyIdea: "A rule" } };
    expect(lessonNote([card, card])).toBe("- A rule");
    expect(lessonNote([card, { ...card, card: { type: "recap", body: "short notes" } }])).toBe("short notes");
  });
});

const { teachingHistory } = await import("../src/lib/teachingHistory");
const { tutorGuidance } = await import("../src/lib/adaptation");
const { buildDeck, puzzle } = await import("../src/features/mix/deck");
const { pickWarmup } = await import("../src/lib/lesson");
const fixture = () => {
  const model = normalizeState({}).model;
  const goal = (model.goals.g = {
    id: "g",
    title: "Counting principle",
    conceptIds: ["count", "team"],
    plan: ["count", "team"],
    phase: "teaching",
    createdAt: 1,
    updatedAt: 1,
  });
  const count = (model.concepts.count = skill("count"));
  const team = (model.concepts.team = skill("team"));
  const unrelated = (model.concepts.other = skill("other"));
  for (const c of [count, team]) c.goalIds = [goal.id];
  team.prereqs = [count.id];
  return { model, goal: model.goals.g, count, team, unrelated };
};

describe("context and practice", () => {
  it("uses the chosen background without giving mastery credit", () => {
    const { model, goal, count, team } = fixture();
    goal.startingPoint = { experience: "new", language: "high", instruction: "class", focus: "I know factorials." };
    const guidance = tutorGuidance(model, goal, team);
    expect(guidance).toContain("high-school");
    expect(guidance).toContain("classroom");
    expect(guidance).toContain("I know factorials.");
    expect(guidance).toContain("example of count");
    expect(team.evidence).toHaveLength(0);
    expect(count.mastery).toBe(0);
  });
  it("prioritizes evidence of a missing foundation even for an experienced learner", () => {
    const { model, goal, count, team } = fixture();
    goal.startingPoint = { experience: "strong" };
    count.mastery = 0.6;
    count.evidence = [{ ts: 2, type: "test", score: 0 }];
    count.status = "shaky";
    expect(pickWarmup(model, team, goal)).toBeNull();
    expect(tutorGuidance(model, goal, team)).toContain("example of count");
    count.status = "learning";
    expect(pickWarmup(model, team, goal)?.id).toBe(count.id);
  });
  it("keeps prior examples scoped to the requested goal", () => {
    const { model, goal, team, unrelated } = fixture();
    team.taught = [{ at: 1, key: "1", body: "Make pairs from four people." }];
    unrelated.taught = [{ at: 2, key: "2", body: "An unrelated example" }];
    expect(teachingHistory(model, goal, team.id)).toContain("Make pairs");
    expect(teachingHistory(model, goal, team.id)).not.toContain("unrelated example");
    expect(teachingHistory(model, undefined, team.id)).not.toContain("unrelated example");
  });
  it("makes the same number of cards as requested for the sampler and opens on an active mistake", () => {
    const { model, goal, team } = fixture();
    for (const size of [3, 5, 8]) expect(buildDeck(model, undefined, size)).toHaveLength(size);
    team.gap = { prompt: "?", answer: "4", solution: "3", ts: 1, streak: 0 };
    expect(buildDeck(model, goal, 5)[0]).toEqual({ kind: "recall", id: "team" });
  });
  it("gives each counting puzzle one correct choice for every supported size", () => {
    for (let n = 4; n <= 8; n++) {
      const expected = [n * (n - 1), (n * (n - 1)) / 2, [24, 120, 720, 5040, 40320][n - 4], n * n];
      expected.forEach((answer, index) => {
        const item = puzzle(index, n);
        expect(item.answer).toBe(answer);
        expect(item.options).toContain(answer);
        expect(new Set(item.options).size).toBe(3);
      });
    }
  });
});

const { perform, autoAction } = await import("../src/lib/agent");
const { useStore } = await import("../src/lib/store");

describe("agent observations", () => {
  const log = {
    id: "first",
    client: "school",
    action: "log_study_session",
    expires: Date.now() + 10000,
    args: {
      sessionId: "s",
      events: [
        { concept: "team", taught: "Choosing different roles makes the order matter." },
        { concept: "count", score: 0.4 },
      ],
    },
  };
  it("applies observed evidence once, distinguishes showing from learning, and honors opt-out", () => {
    const { model, team, count } = fixture();
    const data = normalizeState({});
    data.model = model;
    const spy = vi.spyOn(useStore, "getState");
    const state = useStore.getState();
    spy.mockReturnValue({ ...state, data, mutate: (_parts, fn) => fn(data) });
    try {
      expect(autoAction(log)).toBe(true);
      expect(perform(log)).toEqual({ logged: 2 });
      expect(perform({ ...log, id: "retry" })).toEqual({ duplicate: true });
      expect(team.taught).toHaveLength(1);
      expect(team.evidence).toHaveLength(0);
      expect(count.evidence).toHaveLength(1);
      data.settings.settings.autoLog = false;
      expect(() => perform({ ...log, args: { ...log.args, sessionId: "different" } })).toThrow(/off/);
      expect(count.evidence).toHaveLength(1);
    } finally {
      spy.mockRestore();
    }
  });
  it.each(["get_current_step", "get_study_snapshot", "save_diagram", "save_study_note", "start_practice", "add_goal", "anything"])(
    "never auto-approves %s",
    (action) => {
      expect(autoAction({ ...log, action })).toBe(false);
    },
  );
});

const { keyboardLine, drillProgress, boardLines, recordRecall, recallDue } = await import("../src/features/notes/recall");
const { addSample, sample, sampleQuestions, problem } = await import("../src/lib/starter");
describe("whiteboard practice", () => {
  it.each([
    ["学习需要练习。", "学习需要练习"],
    ["٣ + ٢ = ٥", "٣+٢=٥"],
    ["Café", "cafe\u0301"],
    ["مرحبا بالعالم", "مرحبا بالعالم"],
    ["人数 ＝ ３", "人数=3"],
    [" x² ", "x^2"],
  ])("accepts Unicode and flexible typing for %s", (target, typed) => expect(drillProgress(target, typed).correct).toBe(true));
  it("keeps decimal places and math signs", () => {
    expect(drillProgress("0.25", "025").correct).toBe(false);
    expect(drillProgress("5!", "5").correct).toBe(false);
    expect(drillProgress("-3", "3").correct).toBe(false);
    expect(keyboardLine("- $4 \\times 3 = 12$.")).toBe("4 * 3 = 12.");
  });
  it("keeps grapheme clusters intact and distinguishes a missing character", () => {
    expect(drillProgress("你好", "你")).toEqual({ end: 1, correct: false, mismatch: false });
    expect(drillProgress("学好", "学对").mismatch).toBe(true);
    expect(drillProgress("e\u0301cole", "é").end).toBe(2);
  });
  it("keeps drill history separate from grades and only spaces independent recall", () => {
    const c = skill("a");
    c.studyNote = { body: "要练习。" };
    const lines = boardLines(c);
    recordRecall(c, lines, false, 0);
    expect(recallDue(c, 600000)).toBe(true);
    recordRecall(c, lines, true, 600000);
    recordRecall(c, lines, true, 600001);
    expect(c.recall?.streak).toBe(1);
    expect(c.evidence).toHaveLength(0);
    expect(c.mastery).toBe(0);
    c.studyNote.body = "A new idea";
    expect(recallDue(c, 999999999)).toBe(false);
  });
});
describe("offline starter course", () => {
  it("creates five skills and different pairs of questions without a provider", () => {
    const m = normalizeState({}).model;
    addSample(m);
    addSample(m);
    expect(m.goals[sample].conceptIds).toHaveLength(5);
    for (const id of m.goals[sample].conceptIds) {
      const [a, b] = sampleQuestions(m.concepts[id], 2);
      expect(a.prompt).not.toEqual(b.prompt);
      expect(localGrade(a, a.answer)).toEqual({ correct: true });
    }
  });
  it("checks every answer for four people and three choices", () => {
    expect([0, 1, 2, 3, 4].map((i) => problem(i, 4, 3).answer)).toEqual(["12", "12", "6", "24", "16"]);
  });
});

it("speaks the language example that is actually shown on the teaching card",()=>{
  const card = {type:"teach",body:"Say 你好 to greet a friend.",pronounce:"你好",language:"zh-CN"};
  expect(normalizeCard(card)).toMatchObject(card);
  expect(normalizeCard({...card,pronounce:"别的"})).not.toHaveProperty("pronounce");
  expect(normalizeCard({...card,language:"https://example.org"})).not.toHaveProperty("language");
});
