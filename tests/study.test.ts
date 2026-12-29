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
