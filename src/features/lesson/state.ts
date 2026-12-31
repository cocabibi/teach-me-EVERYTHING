import { create } from "zustand";
import type { Concept } from "@shared/types";
import { generateLesson, generateReview, verifyCard, isQuestion, type LessonCard, type LessonRun } from "@/lib/lesson";
import { generateTest } from "@/lib/test";
import { errorText, hasModel, isAbort } from "@/lib/ai";
import { useStore } from "@/lib/store";
import { starter } from "@/lib/starter";
import { uid } from "@/lib/util";

interface LessonState {
  run: LessonRun | null;
  ac: AbortController | null;
  masteryBefore: Record<string, number>;
  startLesson: (conceptId: string, goalId?: string, kind?: "lesson" | "practice") => void;
  startReview: (concepts: Concept[], kind?: "review" | "placement", goalId?: string) => void;
  startTest: (ids: string[], goalId?: string) => void;
  /** A quick level check across a goal that skips what the learner already knows. */
  startPlacement: (goalId: string) => void;
  retry: () => void;
  close: () => void;
  patch: (fn: (run: LessonRun) => void) => void;
}

function needModel(): boolean {
  if (hasModel()) return true;
  const s = useStore.getState();
  s.toast({ text: "Connect a model first.", tone: "bad", action: { label: "Open settings", run: () => s.setView("settings") } });
  return false;
}

// Never change a question or shuffle its options under an active answer.
function checker(runId: string, concepts: Record<string, Concept>, signal: AbortSignal, get: () => LessonState) {
  const status = new Map<string, LessonCard["verification"]>();
  return (list: LessonCard[]) => list.map((lc) => {
    if (!isQuestion(lc.card) || lc.card.type === "explain") return lc;
    if (!status.has(lc.key)) {
      status.set(lc.key, "pending");
      const finish = (verification: LessonCard["verification"]) => {
        if (get().run?.id !== runId || signal.aborted) return;
        status.set(lc.key, verification);
        get().patch((r) => {
          r.cards = r.cards.map((c) => c.key === lc.key ? { ...c, verification } : c);
        });
      };
      void verifyCard(lc.card, concepts[lc.conceptId], signal).then(() => finish(undefined), () => finish("failed"));
    }
    return { ...lc, verification: status.get(lc.key) };
  });
}

export const useLesson = create<LessonState>((set, get) => ({
  run: null,
  ac: null,
  masteryBefore: {},

  startLesson(conceptId, goalId, kind = "lesson") {
    if (!starter(useStore.getState().data.model.concepts[conceptId]) && !needModel()) return;
    const { data } = useStore.getState();
    const concept = data.model.concepts[conceptId];
    if (!concept) return;
    get().ac?.abort();
    const ac = new AbortController();
    const run: LessonRun = {
      id: uid("l"),
      kind,
      goalId,
      conceptIds: [conceptId],
      title: concept.name,
      emoji: "",
      cards: [],
      streaming: true,
      startedAt: Date.now(),
      results: {},
      streakDay: data.settings.streak.lastDay,
    };
    set({ run, ac, masteryBefore: { [conceptId]: concept.mastery } });
    const goal = goalId ? data.model.goals[goalId] : undefined;
    const check = starter(concept) ? (cards: LessonCard[])=>cards : checker(run.id, data.model.concepts, ac.signal, get);
    generateLesson({
      concept,
      goal,
      signal: ac.signal,
      onCards: (cards: LessonCard[], title?: string, emoji?: string) => {
        if (get().run?.id !== run.id) return;
        get().patch((r) => {
          // Keep any retry cards already appended at the end.
          const retries = r.cards.filter((c) => c.retry);
          r.cards = [...check(cards), ...retries];
          if (title) r.title = title;
          if (emoji) r.emoji = emoji;
        });
      },
    })
      .then((res) => {
        if (get().run?.id !== run.id) return;
        get().patch((r) => {
          r.streaming = false;
          r.style = res.style;
          r.title = res.title;
          r.emoji = res.emoji;
        });
      })
      .catch((e) => {
        if (isAbort(e) || get().run?.id !== run.id) return;
        get().patch((r) => {
          r.streaming = false;
          r.error = errorText(e);
        });
      });
  },

  startTest(ids, goalId) {
    if (!ids.every(id=>starter(useStore.getState().data.model.concepts[id])) && !needModel()) return;
    const { model, settings } = useStore.getState().data;
    const concepts = [...new Set(ids)].map((id) => model.concepts[id]).filter(Boolean).slice(0, 10);
    if (!concepts.length) return;
    get().ac?.abort();
    const ac = new AbortController();
    const run: LessonRun = {
      id: uid("test"), kind: "test", goalId, conceptIds: concepts.map((c) => c.id),
      title: goalId ? model.goals[goalId]?.title || "Practice test" : "Practice test",
      emoji: "", cards: [], streaming: true, results: {}, startedAt: Date.now(), streakDay: settings.streak.lastDay,
    };
    set({ run, ac, masteryBefore: Object.fromEntries(concepts.map((c) => [c.id, c.mastery])) });
    generateTest(concepts, run.title, ac.signal).then((cards) => {
      if (get().run?.id !== run.id) return;
      get().patch((r) => {
        r.cards = cards;
        r.startedAt = Date.now();
        r.streaming = false;
      });
    }).catch((error) => {
      if (get().run?.id === run.id && !ac.signal.aborted) get().patch((r) => {
        r.streaming = false;
        r.error = errorText(error);
      });
    });
  },

  startPlacement(goalId) {
    const { data } = useStore.getState();
    const goal = data.model.goals[goalId];
    if (!goal) return;
    // Spread the questions across the whole path, skipping what's already mastered.
    const order = (goal.plan?.length ? goal.plan : goal.conceptIds).map((id) => data.model.concepts[id]).filter((c) => c && c.status !== "mastered");
    const n = Math.min(8, order.length);
    const picks: Concept[] = [];
    for (let i = 0; i < n; i++) picks.push(order[Math.floor(((i + 0.5) * order.length) / n)]);
    if (!picks.length) {
      useStore.getState().toast({ text: "You've already mastered everything on this path." });
      return;
    }
    get().startReview(picks, "placement", goalId);
  },

  startReview(concepts, kind = "review", goalId) {
    if (!concepts.every(starter) && !needModel()) return;
    if (!concepts.length) return;
    get().ac?.abort();
    const ac = new AbortController();
    const pickList = concepts.slice(0, 12);
    const { data } = useStore.getState();
    const run: LessonRun = {
      id: uid("r"),
      kind,
      goalId,
      conceptIds: pickList.map((c) => c.id),
      title: kind === "placement" ? "Find my level" : "Review",
      emoji: kind === "placement" ? "🧭" : "🔁",
      cards: [],
      streaming: true,
      startedAt: Date.now(),
      results: {},
      streakDay: data.settings.streak.lastDay,
    };
    set({ run, ac, masteryBefore: Object.fromEntries(pickList.map((c) => [c.id, c.mastery])) });
    const check = pickList.every(starter) ? (cards: LessonCard[])=>cards : checker(run.id, data.model.concepts, ac.signal, get);
    generateReview(pickList, ac.signal, (cards) => {
      if (get().run?.id !== run.id) return;
      get().patch((r) => {
        r.cards = [...check(cards), ...r.cards.filter((c) => c.retry)];
      });
    })
      .then(() => get().run?.id === run.id && get().patch((r) => void (r.streaming = false)))
      .catch((e) => {
        if (isAbort(e) || get().run?.id !== run.id) return;
        get().patch((r) => {
          r.streaming = false;
          r.error = errorText(e);
        });
      });
  },

  retry() {
    const run = get().run;
    if (!run) return;
    if (run.kind === "test") return get().startTest(run.conceptIds, run.goalId);
    if (run.kind === "review" || run.kind === "placement") {
      const concepts = run.conceptIds.map((id) => useStore.getState().data.model.concepts[id]).filter(Boolean);
      get().startReview(concepts, run.kind, run.goalId);
    } else get().startLesson(run.conceptIds[0], run.goalId, run.kind);
  },

  close() {
    get().ac?.abort();
    set({ run: null, ac: null, masteryBefore: {} });
  },

  patch(fn) {
    const run = get().run;
    if (!run) return;
    const next: LessonRun = { ...run, cards: run.cards.slice(), results: { ...run.results } };
    fn(next);
    set({ run: next });
  },
}));
