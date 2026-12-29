import type { Concept, Model, DemoFrame } from "@shared/types";
import { applyEvidence, dueConcepts, goalProgress, insights, scheduleReview } from "./learning";
import { hasModel } from "./ai";
import { useStore } from "./store";
import { useLesson } from "@/features/lesson/state";
import { foundations, tutorGuidance } from "./adaptation";
import { remember } from "./memory";

type Observation = { concept: string; outcome?: string; score?: number; style?: string; taught?: string; note?: string };
type Params = Partial<Observation> & {
  events?: Observation[];
  sessionId?: string;
  goal?: string;
  status?: string;
  query?: string;
  limit?: number;
  frames?: DemoFrame[];
  title?: string;
  context?: string;
  mode?: string;
  body?: string;
};
export interface AgentRequest {
  id: string;
  client: string;
  expires: number;
  action: string;
  args: Params;
}
export const autoAction = (r: AgentRequest) => ["log_learning_event", "log_study_session"].includes(r.action);
export const labels: Record<string, string> = {
  list_goals: "Read your goal titles and progress",
  get_teaching_brief: "Read your teaching preferences",
  get_learner_profile: "Read your learning profile and observations",
  get_knowledge_state: "Read your skill map and review dates",
  search_concepts: "Search your study topics",
  get_due_reviews: "Read the skills due for review",
  get_lesson_context: "Read recent steps, attempts, notes, prerequisites and teaching preferences",
  get_current_step: "Read the current explanation or question",
  get_study_snapshot: "Read progress, recent examples and weak spots for one goal",
  add_goal: "Open a goal draft",
  add_learner_note: "Remember this learning preference",
  save_study_note: "Replace the study note for this topic",
  start_practice: "Start practice using your selected AI model",
  save_diagram: "Save this walkthrough in place of any previous diagram for this topic",
};
function findSkill(m: Model, id?: string) {
  if (!id || typeof id !== "string") return;
  const matches = Object.values(m.concepts).filter((c) => c.id === id || c.name.toLowerCase() === id.trim().toLowerCase());
  return matches.length === 1 ? matches[0] : undefined;
}

export function logActivityBatch(r: AgentRequest) {
  const s = useStore.getState();
  if (s.data.settings.settings.autoLog === false) throw new Error("Automatic study history is off.");
  const events = r.action === "log_study_session" ? r.args.events : [r.args as Observation];
  if (!events?.length || events.length > 12) throw new Error("Invalid study session.");
  const key = "study:" + r.client + ":" + (r.args.sessionId || r.id);
  if (s.data.settings.processedInbox?.includes(key)) return { duplicate: true };
  s.mutate(["model", "settings"], (d) => {
    for (const [i, e] of events.entries()) {
      const now = Date.now();
      if (!e.concept?.trim() || (!e.taught && !e.note && !e.outcome && e.score == null))
        throw new Error("Include the topic and what was taught or observed.");
      const c = findSkill(d.model, e.concept);
      if (!c) {
        // An agent can teach something outside a goal. Preserve the event
        // without guessing its mapping or modifying an unrelated skill.
        d.model.learner.notes = [
          ...(d.model.learner.notes ?? []),
          { ts: now, source: r.client, text: e.concept + " · " + [e.taught, e.note, e.outcome].filter(Boolean).join(" ") },
        ].slice(-50);
        continue;
      }
      if (e.taught && !c.taught?.some((t) => t.body === e.taught)) {
        c.taught = [...(c.taught ?? []), { at: now, key: key + ":" + i, body: e.taught.slice(0, 4000), keyIdea: e.note }].slice(-24);
      }
      if (e.note)
        d.model.learner.notes = [...(d.model.learner.notes ?? []), { ts: now, source: r.client, text: c.name + " · " + e.note }].slice(-50);
      const score = e.score ?? ({ applied: 0.95, understood: 0.8, struggled: 0.3, forgot: 0.15 } as Record<string, number>)[e.outcome ?? ""];
      if (Number.isFinite(score) && score >= 0 && score <= 1) {
        applyEvidence(c, score, "external", 0.5, now);
        if (!c.srs || score < 0.5) scheduleReview(c, score, now);
        const group = d.model.learner.arms.modality;
        if (e.style && group && Object.hasOwn(group, e.style)) {
          const arm = group[e.style];
          arm.a += score * 0.5;
          arm.b += (1 - score) * 0.5;
          arm.n += 0.5;
          arm.last = now;
        }
      }
      c.updatedAt = now;
    }
    d.settings.processedInbox = [...(d.settings.processedInbox ?? []), key].slice(-500);
  });
  return { logged: events.length };
}

export function perform(r: AgentRequest) {
  if (autoAction(r)) return logActivityBatch(r);
  const s = useStore.getState();
  const m = s.data.model;
  const a = r.args;
  const skills = Object.values(m.concepts);
  const goals = Object.values(m.goals).filter((g) => !g.archived);
  const g = goals.find((g) => g.id === a.goal || g.title.toLowerCase() === a.goal?.toLowerCase());
  const c = findSkill(m, a.concept);
  const run = useLesson.getState().run;
  const brief = (c: Concept) => ({ id: c.id, name: c.name, status: c.status, mastery: Math.round(c.mastery * 100), due: c.srs?.due });
  switch (r.action) {
    case "list_goals":
      return goals.map((g) => ({ id: g.id, title: g.title, progress: goalProgress(g, m) }));
    case "get_teaching_brief":
    case "get_learner_profile":
      return {
        style: m.learner.myStyle,
        insights: insights(m.learner).slice(0, 8),
        observations: r.action === "get_learner_profile" ? m.learner.notes?.slice(-10) : undefined,
      };
    case "get_knowledge_state":
      return skills
        .filter(
          (c) =>
            (!a.goal || g?.conceptIds.includes(c.id)) &&
            (!a.status || (a.status === "gap" ? !!c.gap : c.status === (a.status === "solid" ? "mastered" : a.status))),
        )
        .map((c) => ({ ...brief(c), prereqs: c.prereqs }));
    case "search_concepts":
      return skills
        .filter((c) =>
          [c.id, c.name, c.summary]
            .join(" ")
            .toLowerCase()
            .includes(a.query?.toLowerCase() ?? ""),
        )
        .slice(0, 5)
        .map((c) => ({ ...brief(c), summary: c.summary }));
    case "get_due_reviews":
      return dueConcepts(m)
        .slice(0, a.limit || 8)
        .map((c) => ({ ...brief(c), last: c.chains?.at(-1)?.verdict }));
    case "get_study_snapshot": {
      if (!g) throw new Error("Goal not found.");
      const list = skills.filter((c) => g.conceptIds.includes(c.id));
      return {
        goal: g.title,
        progress: goalProgress(g, m),
        tests: g.tests?.slice(-5),
        due: dueConcepts(m)
          .filter((c) => g.conceptIds.includes(c.id))
          .slice(0, 12)
          .map(brief),
        weak: list.filter((c) => c.gap || c.status === "shaky").map(brief),
        recent: list
          .filter((c) => c.taught?.length)
          .sort((a, b) => b.taught!.at(-1)!.at - a.taught!.at(-1)!.at)
          .slice(0, 4)
          .map((c) => ({ ...brief(c), example: c.taught?.at(-1)?.body.slice(0, 600) })),
      };
    }
    case "get_current_step": {
      const step = run?.currentStep;
      if (!step || run?.kind === "test" || run?.kind === "placement") throw new Error("No accessible lesson step.");
      return step;
    }
    case "add_goal":
      if (run) throw new Error("Finish the current activity first.");
      s.set({ newGoalDraft: [a.title, a.context].filter(Boolean).join("\n") });
      s.setView("learn");
      return { draft: true };
    case "add_learner_note":
      if (!a.note) throw new Error("Missing note.");
      remember(a.note, "chat");
      return { saved: true };
  }
  if (!c) throw new Error("Choose one existing skill by its exact ID or name.");
  if (r.action === "get_lesson_context") {
    const goal = g ?? goals.find((x) => x.id === s.goalId && x.conceptIds.includes(c.id)) ?? goals.find((x) => x.conceptIds.includes(c.id));
    if (a.goal && (!g || !g.conceptIds.includes(c.id))) throw new Error("That skill does not belong to this goal.");
    return {
      ...brief(c),
      taught: c.taught?.slice(-5),
      note: c.studyNote,
      attempts: c.chains?.slice(-4),
      gap: c.gap,
      prerequisites: foundations(m, c).map(brief),
      guidance: tutorGuidance(m, goal, c),
    };
  }
  if (r.action === "start_practice") {
    if (run || !hasModel()) throw new Error("Finish the current activity or connect a model first.");
    if (a.mode === "test") useLesson.getState().startTest([c.id], c.goalIds[0]);
    else useLesson.getState().startLesson(c.id, c.goalIds[0], "practice");
    return { started: a.mode };
  }
  if (r.action === "save_study_note" || r.action === "save_diagram") {
    s.mutate(["model"], (d) => {
      const skill = d.model.concepts[c.id];
      if (r.action === "save_study_note" && a.body) skill.studyNote = { ...skill.studyNote, body: a.body };
      else if (r.action === "save_diagram" && a.frames?.length) skill.diagram = a.frames;
      else throw new Error("Missing study material.");
      skill.updatedAt = Date.now();
    });
    return { saved: true };
  }
  throw new Error("Unsupported request.");
}
