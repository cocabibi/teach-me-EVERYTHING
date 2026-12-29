import { useEffect, useMemo, useState } from "react";
import { RotateCcw, CalendarClock, Sparkles } from "lucide-react";
import { useStore } from "@/lib/store";
import { testPool, testSlots } from "@/lib/test";
import { dueConcepts, unitsFor } from "@/lib/learning";
import { useLesson } from "@/features/lesson/state";
import { Bot, SpeechBubble } from "@/components/Bot";
import { Button, Card, Pill, ProgressBar } from "@/components/ui";
import { plural } from "@/lib/util";

function when(ts: number) {
  const minutes = Math.ceil((ts - Date.now()) / 60000);
  if (minutes < 1) return "due now";
  if (minutes < 60) return "in " + minutes + " min";
  const days = Math.round(minutes / 1440);
  if (days <= 0) return "today";
  if (days === 1) return "tomorrow";
  if (days < 7) return `in ${days} days`;
  if (days < 60) return `in ${Math.round(days / 7)} weeks`;
  return `in ${Math.round(days / 30)} months`;
}

export function ReviewView() {
  const model = useStore((s) => s.data.model);
  const companion = useStore((s) => s.data.settings.settings.companion);
  const startReview = useLesson((s) => s.startReview);
  const startLesson = useLesson((s) => s.startLesson);
  const [now, tick] = useState(Date.now);
  useEffect(() => {
    const timer = setInterval(() => tick(Date.now()), 30000);
    return () => clearInterval(timer);
  }, []);
  const due = useMemo(() => dueConcepts(model, now), [model, now]);
  const upcoming = useMemo(
    () =>
      Object.values(model.concepts)
        .filter((c) => c.srs && c.srs.due > now && c.evidence.length)
        .sort((a, b) => a.srs!.due - b.srs!.due)
        .slice(0, 12),
    [model, now],
  );
  const shaky = useMemo(
    () =>
      Object.values(model.concepts)
        .filter((c) => c.status === "shaky")
        .sort((a, b) => a.mastery - b.mastery)
        .slice(0, 8),
    [model],
  );

  return (
    <div className="h-full overflow-y-auto glow-top">
      <div className="mx-auto w-full max-w-[760px] px-6 pb-20 pt-8">
        <PracticeTests />
        <div className="mt-8 flex items-start gap-4">
          <Bot companion={companion} size={72} mood={due.length ? "wow" : "happy"} />
          <SpeechBubble className="mt-2 flex-1">
            {due.length
              ? `${plural(due.length, "concept")} ${due.length === 1 ? "is" : "are"} about to slip. A quick review now locks ${due.length === 1 ? "it" : "them"} in for much longer.`
              : "No reviews are due yet. Try a practice test whenever you want to check yourself."}
          </SpeechBubble>
        </div>

        <Card className="mt-8 p-6">
          <div className="flex flex-wrap items-center gap-4">
            <div className="flex h-14 w-14 items-center justify-center rounded-2xl bg-blue/15 text-blue">
              <RotateCcw size={28} />
            </div>
            <div className="min-w-0 flex-1">
              <div className="text-xl font-extrabold">{due.length ? `${due.length} due` : "Nothing due"}</div>
              <div className="text-sm text-dim">
                One quick question per concept, about {Math.max(1, Math.ceil(Math.min(due.length, 12) * 0.5))} min.
              </div>
            </div>
            <Button variant="accent" size="lg" disabled={!due.length} onClick={() => startReview(due)}>
              Start review
            </Button>
          </div>
          {due.length > 0 && (
            <div className="mt-5 flex flex-wrap gap-2">
              {due.slice(0, 16).map((c) => (
                <Pill key={c.id}>{c.name}</Pill>
              ))}
              {due.length > 16 && <Pill>+{due.length - 16} more</Pill>}
            </div>
          )}
        </Card>

        {shaky.length > 0 && (
          <section className="mt-10">
            <h2 className="mb-3 flex items-center gap-2 text-lg font-bold">
              <Sparkles size={18} className="text-flame" /> Needs a refresh
            </h2>
            <div className="grid gap-3 @min-[620px]:grid-cols-2">
              {shaky.map((c) => (
                <Card key={c.id} className="flex items-center gap-3 p-4" onClick={() => startLesson(c.id, c.goalIds[0], "practice")}>
                  <div className="min-w-0 flex-1">
                    <div className="font-semibold leading-snug break-words">{c.name}</div>
                    <ProgressBar value={c.mastery} tone="accent" height={6} className="mt-2" />
                  </div>
                  <span className="shrink-0 text-sm font-bold text-accent-2">Practice</span>
                </Card>
              ))}
            </div>
          </section>
        )}

        {upcoming.length > 0 && (
          <section className="mt-10">
            <h2 className="mb-3 flex items-center gap-2 text-lg font-bold">
              <CalendarClock size={18} className="text-mute" /> Coming up
            </h2>
            <div className="divide-y divide-line-soft overflow-hidden rounded-3xl border border-line bg-card">
              {upcoming.map((c) => (
                <div key={c.id} className="flex items-center gap-3 px-5 py-3">
                  <span className="min-w-0 flex-1 break-words">{c.name}</span>
                  <span className="shrink-0 text-sm text-mute">{when(c.srs!.due)}</span>
                </div>
              ))}
            </div>
          </section>
        )}
      </div>
    </div>
  );
}

function PracticeTests() {
  const { data, goalId, set, setView } = useStore();
  const model = data.model;
  const goals = Object.values(model.goals)
    .filter((g) => !g.archived)
    .sort((a, b) => b.updatedAt - a.updatedAt);
  const goal = goals.find((g) => g.id === goalId) ?? goals[0];
  const [scope, choose] = useState("mixed");
  if (!goal) return null;
  const units = unitsFor(goal, model);
  const all = goal.conceptIds.map((id) => model.concepts[id]).filter(Boolean);
  const weak = all.filter((c) => c.gap || c.status === "shaky");
  const unit = units.find((u) => String(u.index) === scope);
  const pool = unit ? unit.conceptIds.map((id) => model.concepts[id]) : scope === "weak" ? weak : all;
  const count = testSlots(pool.slice(0, scope === "weak" ? 5 : 10)).length;
  const tested = all.filter((c) => c.testedAt).length;
  return (
    <Card className="p-5 sm:p-6">
      <div className="mb-1 flex flex-wrap items-baseline justify-between gap-2">
        <h1 className="text-2xl font-extrabold tracking-tight">Practice tests</h1>
        <span className="text-sm font-semibold text-accent-2">
          {tested}/{all.length} skills tested
        </span>
      </div>
      <p className="text-sm text-dim">No hints. Submit once, see every solution, then retest the steps you missed.</p>
      <div className="my-5 flex flex-wrap gap-2">
        <select
          aria-label="Test goal"
          value={goal.id}
          className="h-11 min-w-0 flex-1 basis-56 truncate rounded-xl border border-line bg-black px-3"
          onChange={(e) => {
            set({ goalId: e.target.value });
            choose("mixed");
          }}
        >
          {goals.map((g) => (
            <option key={g.id} value={g.id}>
              {g.title}
            </option>
          ))}
        </select>
        <select
          aria-label="Test focus"
          value={scope}
          className="h-11 min-w-0 flex-1 basis-52 truncate rounded-xl border border-line bg-black px-3"
          onChange={(e) => choose(e.target.value)}
        >
          <option value="mixed">Mixed · whole goal</option>
          <option value="weak">Weak spots ({weak.length})</option>
          {units.map((u) => (
            <option key={u.index} value={u.index}>
              Unit {u.index + 1} · {u.title}
            </option>
          ))}
        </select>
      </div>
      {!!weak.length && (
        <div className="mb-4">
          <button className="mb-2 text-sm font-bold text-flame hover:underline" onClick={() => choose("weak")}>
            Focus on weak spots →
          </button>
          <div className="flex flex-wrap gap-2">
            {weak.slice(0, 6).map((c) => (
              <Pill key={c.id}>
                {c.name} · {c.gap?.streak ?? 0}/2
              </Pill>
            ))}
          </div>
          <p className="mt-2 text-sm text-dim">Get two fresh test questions right in a row for each missed skill.</p>
        </div>
      )}
      <div className="flex flex-wrap items-center gap-2">
        <Button
          variant="accent"
          disabled={!count}
          onClick={() =>
            useLesson.getState().startTest(
              testPool(pool, scope === "weak").map((c) => c.id),
              goal.id,
            )
          }
        >
          {count ? "Start test · " + count + " questions" : "No skills to test"}
        </Button>
        <Button
          variant="ghost"
          onClick={() => {
            set({ goalId: goal.id });
            setView("notes");
          }}
        >
          Study notes
        </Button>
      </div>
      {!!goal.tests?.length && (
        <div className="mt-5 border-t border-line pt-4">
          <h2 className="text-sm font-bold">Recent tests</h2>
          {goal.tests
            .slice(-5)
            .reverse()
            .map((t) => {
              const skills = (t.missed.length ? t.missed : t.ids).map((id) => model.concepts[id]?.name).filter(Boolean);
              return (
                <div key={t.at} className="mt-3 flex items-center gap-3 text-sm">
                  <span className={t.correct === t.total ? "font-bold text-good" : "font-bold text-flame"}>
                    {t.correct}/{t.total}
                  </span>
                  <div className="min-w-0 flex-1">
                    <div className="text-xs text-dim">
                      {new Date(t.at).toLocaleString(undefined, { month: "short", day: "numeric", hour: "numeric", minute: "2-digit" })} ·{" "}
                      {t.ids.length} {t.ids.length === 1 ? "skill" : "skills"}
                    </div>
                    <div className="truncate" title={skills.join(", ")}>
                      {t.missed.length ? "Missed · " : ""}
                      {skills.join(", ")}
                    </div>
                  </div>
                  <Button size="sm" onClick={() => useLesson.getState().startTest(t.ids, goal.id)}>
                    New questions
                  </Button>
                </div>
              );
            })}
        </div>
      )}
    </Card>
  );
}
