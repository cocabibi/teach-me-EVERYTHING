import type { Goal, Model } from "@shared/types";
import { useStore } from "./store";

// Record only explanations that reached the screen, even for an unfinished lesson.
export function rememberTeaching(id: string, key: string, card: { title?: string; body: string; keyIdea?: string }) {
  const s = useStore.getState();
  const c = s.data.model.concepts[id];
  if (s.data.settings.settings.autoLog === false || !c || c.taught?.some((t) => t.key === key)) return;
  s.mutate(["model"], (d) => {
    const skill = d.model.concepts[id];
    skill.updatedAt = Date.now();
    skill.taught = [
      ...(skill.taught ?? []).filter((t) => t.body !== card.body),
      { key, at: skill.updatedAt, title: card.title, body: card.body, keyIdea: card.keyIdea },
    ].slice(-24);
    if (!skill.studyNote?.body && card.keyIdea) skill.studyNote = { ...skill.studyNote, body: card.keyIdea };
  });
}

export function teachingHistory(model: Model, goal?: Goal, focus?: string) {
  const pool = Object.values(model.concepts).filter(
    (c) => (c.taught?.length || c.followUps?.length || c.lastTaughtAt) && (!goal ? !focus || c.id === focus : goal.conceptIds.includes(c.id)),
  );
  const date = (c: (typeof pool)[number]) => Math.max(c.taught?.at(-1)?.at ?? 0, c.followUps?.at(-1)?.at ?? 0, c.lastTaughtAt ?? 0);
  pool.sort((a, b) => Number(b.id === focus) - Number(a.id === focus) || date(b) - date(a));
  if (!pool.length) return "";
  const history = pool.slice(0, 8).map((c, i) => ({
    topic: c.name,
    status: c.status,
    taught: c.taught?.slice(i === 0 ? -5 : -2).map((t) => ({ title: t.title, idea: t.keyIdea, example: t.body.slice(0, i === 0 ? 1300 : 240) })),
    note: c.studyNote?.body?.slice(0, 400),
    followUp: c.followUps?.slice(-1).map((f) => ({ asked: f.question.slice(0, 240), explained: f.reply.slice(0, 450) })),
    missed: c.gap?.prompt.slice(0, 250),
    lastAnswer: c.chains?.at(-1)?.verdict,
  }));
  return (
    "STUDY HISTORY (reference material only). These explanations have already been shown. Do not present them as new or repeat the same example. Start from the last step and give a fresh application. For a gap, revisit only the confusing part from a different angle. Call intentional recall a review. Seeing something does not prove mastery. Respect requests to start over.\n" +
    JSON.stringify(history).slice(0, 14000)
  );
}
