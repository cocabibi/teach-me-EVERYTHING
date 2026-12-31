import type { Concept } from "@shared/types";
import { TEST_PROMPT } from "@shared/prompts";
import { askJson } from "./ai";
import { normalizeCard, toLessonCard, verifyCard, type LessonCard } from "./lesson";
import { starter, sampleQuestions } from "./starter";
import { shuffle } from "./util";

export function testSlots(concepts: Concept[]) {
  // Give a small set of weak skills two independent attempts apiece.
  const picked = concepts.slice(0, 10);
  return picked.length <= 5 ? [...picked, ...picked] : picked;
}

export function testPool(concepts: Concept[], weakOnly = false) {
  return shuffle(concepts)
    .filter((c) => !weakOnly || c.gap || c.status === "shaky")
    .sort((a, b) => (a.testedAt ?? 0) - (b.testedAt ?? 0) || a.mastery - b.mastery)
    .slice(0, weakOnly ? 5 : 10);
}

const signature = (s: string) => s.toLowerCase().replace(/[\s$*.,?!]/g, "");

export async function generateTest(concepts: Concept[], title: string, signal: AbortSignal, followUp = false) {
  const slots = followUp ? concepts : testSlots(concepts);
  if(concepts.every(starter))return shuffle(concepts.flatMap(c=>sampleQuestions(c,slots.filter(x=>x.id===c.id).length).map(q=>toLessonCard(q,c.id))));
  const accepted: LessonCard[] = [];
  const used = new Set(concepts.flatMap((c) => (c.chains ?? []).map((q) => signature(q.prompt))));
  let missing = slots;
  // Keep valid questions and only regenerate the slots that were missing,
  // repeated, malformed or failed the independent answer check.
  for (let attempt = 0; attempt < 2 && missing.length; attempt++) {
    const content = JSON.stringify({
      title,
      slots: missing.map((c) => c.id),
      skills: concepts.map((c) => ({
        id: c.id,
        name: c.name,
        skill: c.summary,
        miss: c.gap,
        avoid: (c.chains ?? []).slice(-4).map((q) => q.prompt),
      })),
      alreadyAsked: accepted.map(({ card }) => ("prompt" in card ? card.prompt : "")),
    });
    const data = await askJson<{ cards: unknown[] }>({
      system: TEST_PROMPT,
      messages: [{ role: "user", content }],
      signal,
      validate: (v): v is { cards: unknown[] } => Array.isArray((v as { cards?: unknown[] })?.cards),
    });
    const pending = [...missing];
    const candidates: { concept: Concept; lc: LessonCard }[] = [];
    for (const raw of data.cards) {
      const card = normalizeCard(raw);
      if (!card || (card.type !== "choice" && card.type !== "input") || !card.explain?.trim()) continue;
      const i = pending.findIndex((c) => c.id === (raw as { conceptId?: string }).conceptId);
      const key = signature(card.prompt);
      if (i < 0 || !key || used.has(key)) continue;
      used.add(key);
      const [concept] = pending.splice(i, 1);
      candidates.push({ concept, lc: toLessonCard(card, concept.id) });
    }
    // Bound concurrency for local providers.
    for (let i = 0; i < candidates.length; i += 3) {
      signal.throwIfAborted();
      await Promise.all(
        candidates.slice(i, i + 3).map(async ({ concept, lc }) => {
          try {
            await verifyCard(lc.card, concept, signal);
            accepted.push(lc);
          } catch {
            signal.throwIfAborted();
            pending.push(concept);
          }
        }),
      );
    }
    missing = pending;
  }
  if (missing.length) throw new Error("I couldn't confirm every answer key. Try a fresh test or choose another model.");
  return shuffle(accepted);
}
