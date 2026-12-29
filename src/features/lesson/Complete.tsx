import { useEffect, useRef, useState } from "react";
import confetti from "canvas-confetti";
import { Flame, Target, Timer, Zap } from "lucide-react";
import { Markdown } from "@/components/Markdown";
import { answerKey, isQuestion, type LessonRun, type LessonSummary } from "@/lib/lesson";
import { useStore } from "@/lib/store";
import { nextConcept, todayXp } from "@/lib/learning";
import { useLesson } from "./state";
import { companionLine } from "@shared/companions";
import { play } from "@/lib/sound";
import { Bot, SpeechBubble } from "@/components/Bot";
import { Button, ProgressBar } from "@/components/ui";

function Stat({ icon, label, value, color }: { icon: React.ReactNode; label: string; value: string; color: string }) {
  return (
    <div className="min-w-0 flex-1 overflow-hidden rounded-2xl border-2 animate-pop" style={{ borderColor: color, background: color }}>
      <div className="px-2 py-1 text-center text-[11px] font-extrabold uppercase tracking-[0.14em] text-black">{label}</div>
      <div className="flex items-center justify-center gap-1.5 rounded-xl bg-black px-2 py-3 text-xl font-extrabold" style={{ color }}>
        {icon}
        <span className="truncate tabular-nums">{value}</span>
      </div>
    </div>
  );
}

export function LessonComplete({ run, summary, onClose }: { run: LessonRun; summary: LessonSummary; onClose: () => void }) {
  const companion = useStore((s) => s.data.settings.settings.companion);
  const reduced = useStore((s) => s.data.settings.settings.reducedMotion);
  const model = useStore((s) => s.data.model);
  const startLesson = useLesson((s) => s.startLesson);
  const [line] = useState(() => companionLine(companion, "finish"));
  const [showStreak, setShowStreak] = useState(false);

  useEffect(() => {
    if (reduced) return;
    const end = Date.now() + 900;
    const colors = ["#7c5cff", "#58cc02", "#ffc800", "#1d9bf0", "#ff4b6e"];
    const frame = () => {
      confetti({ particleCount: 5, angle: 60, spread: 70, origin: { x: 0, y: 0.7 }, colors, disableForReducedMotion: true });
      confetti({ particleCount: 5, angle: 120, spread: 70, origin: { x: 1, y: 0.7 }, colors, disableForReducedMotion: true });
      if (Date.now() < end) requestAnimationFrame(frame);
    };
    frame();
  }, [reduced]);

  // Duolingo order: stats first, then the streak, then back to the path.
  const [streakSeen, setStreakSeen] = useState(false);
  const advance = () => {
    if (summary.streakExtended && !streakSeen && !showStreak) {
      setShowStreak(true);
      setStreakSeen(true);
      play("streak");
    } else onClose();
  };
  const advanceRef = useRef(advance);
  advanceRef.current = advance;

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (document.querySelector('[role="dialog"]') || e.repeat || (e.target as HTMLElement)?.closest?.("button, summary")) return;
      if (e.key === "Enter") {
        e.preventDefault();
        advanceRef.current();
      } else if (e.key === "Escape") {
        e.preventDefault();
        onClose();
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);

  const settingsFile = useStore((s) => s.data.settings);
  const xpNow = todayXp(settingsFile);
  const dailyGoal = settingsFile.settings.dailyGoalXp || 30;
  const goalJustMet = xpNow >= dailyGoal && xpNow - summary.xp < dailyGoal;
  const goal = run.goalId ? model.goals[run.goalId] : undefined;
  const next = goal ? nextConcept(goal, model) : null;
  const mins = Math.floor(summary.seconds / 60);
  const secs = summary.seconds % 60;
  const test = run.kind === "test";
  const graded = run.cards.filter((c) => !c.retry && run.results[c.key] && c.card.type !== "predict");
  const missed = [...new Set(graded.filter((c) => !run.results[c.key].correct).map((c) => c.conceptId))];
  const gaps = [...new Set([...missed, ...run.conceptIds.filter((id) => model.concepts[id]?.gap)])];
  const title = test ? (summary.perfect ? "100% on this test!" : summary.correct + " of " + summary.total + " correct") : run.kind === "placement" ? "Level check done!" : run.kind === "review" ? "Review complete!" : summary.perfect ? "Perfect lesson!" : "Lesson complete!";
  const skipped = run.kind === "placement" && goal ? goal.conceptIds.filter((id) => model.concepts[id]?.evidence.some((e) => e.type === "placement" || e.type === "inferred")).length : 0;

  return (
    <div className="fixed inset-0 z-40 flex flex-col overflow-y-auto bg-black animate-fade">
      <div className="mx-auto flex w-full max-w-[560px] flex-1 flex-col items-center justify-center px-6 py-10 text-center">
        {showStreak ? (
          <div className="flex flex-col items-center animate-pop">
            <div className="relative">
              <Flame size={120} className="text-flame" fill="currentColor" />
              <div className="absolute inset-0 flex items-center justify-center pt-8 text-4xl font-black text-black">{summary.streak}</div>
            </div>
            <div className="mt-4 text-3xl font-extrabold text-flame">{summary.streak === 1 ? "Streak started!" : `${summary.streak} day streak!`}</div>
            <div className="mt-2 text-dim">Come back tomorrow to keep it going.</div>
            <Button variant="gold" size="xl" className="mt-10 w-full max-w-xs" onClick={onClose}>
              Continue
            </Button>
          </div>
        ) : (
          <>
            <Bot companion={companion} mood="happy" size={120} />
            <div className="mt-6 text-4xl font-extrabold tracking-tight text-gold">{title}</div>
            <SpeechBubble side="bottom" className="mt-4">
              {test ? gaps.length ? "Review the steps below. Two fresh test answers in a row clear a missed skill." : "Try a mixed test later to see what you still remember." : line}
            </SpeechBubble>
            {run.cards.some((c) => c.verification === "failed") && <p className="mt-3 text-sm text-dim">Questions with unconfirmed answers were left out of your score.</p>}
            {run.kind === "placement" && (
              <div className="mt-4 text-dim">{skipped ? `You already know ${skipped} concept${skipped === 1 ? "" : "s"} on this path. They're marked done.` : "Starting from the beginning is the right call."}{next ? ` Start with ${next.name}.` : ""}</div>
            )}
            {goalJustMet && (
              <div className="mt-4 inline-flex items-center gap-2 rounded-full border border-gold/40 bg-gold/10 px-4 py-1.5 text-sm font-bold text-gold animate-pop">
                <Zap size={15} fill="currentColor" /> Daily goal complete!
              </div>
            )}
            <div className="mt-8 flex w-full gap-3">
              <Stat icon={<Zap size={20} fill="currentColor" />} label="Total XP" value={String(summary.xp)} color="#ffc800" />
              <Stat icon={<Target size={20} />} label={summary.perfect ? "Amazing" : "Accuracy"} value={summary.total ? `${Math.round(summary.accuracy * 100)}%` : "—"} color="#58cc02" />
              <Stat icon={<Timer size={20} />} label="Time" value={`${mins}:${String(secs).padStart(2, "0")}`} color="#1d9bf0" />
            </div>
            {run.kind !== "placement" && (
              <div className="mt-6 w-full space-y-3 text-left">
                {gaps.length > 0 && <div className="rounded-2xl border border-flame/40 bg-flame/5 p-4">
                  <h2 className="font-bold text-flame">Still working on</h2>
                  {gaps.map((id) => <div key={id} className="mt-2 flex items-center gap-2 text-sm">
                    <div className="min-w-0 flex-1">{model.concepts[id]?.name} · {model.concepts[id]?.gap?.streak ?? 0}/2</div>
                    <Button size="sm" onClick={() => startLesson(id,run.goalId,"practice")}>Teach again</Button>
                  </div>)}
                  <Button block className="mt-4" variant="accent" onClick={() => useLesson.getState().startTest(gaps, run.goalId)}>Retest weak spots</Button>
                </div>}
                <div className="flex flex-wrap gap-2">
                  {!gaps.length && <Button variant="accent" onClick={() => useLesson.getState().startTest(run.conceptIds, run.goalId)}>{test ? "New test" : "Test me without hints"}</Button>}
                  <Button onClick={() => {
                    const s = useStore.getState();
                    if (run.goalId) s.set({ goalId: run.goalId });
                    s.setView("notes");
                    onClose();
                  }}>Open notes</Button>
                </div>
                {graded.map(({ key, card, conceptId }, i) => {
                  const r = run.results[key];
                  if (!isQuestion(card) || (!test && r.correct)) return null;
                  return <details key={key} open={!r.correct} className="rounded-2xl border border-line bg-card p-4 text-[15px]">
                    <summary className="cursor-pointer font-bold">
                      <span className={r.correct ? "text-good" : "text-flame"}>{i+1}. {r.correct ? "Correct" : "Review"}</span> · {model.concepts[conceptId]?.name}
                    </summary>
                    <Markdown text={card.prompt} className="my-3 font-semibold"/>
                    <Markdown text={"You answered **" + r.answer + "**"} className="text-dim"/>
                    {!r.correct && card.type !== "explain" && <Markdown text={"Answer · " + answerKey(card)} className="mt-2 font-bold text-good"/>}
                    {r.feedback && <Markdown text={r.feedback} className="mt-3"/>}
                    {card.explain && <Markdown text={card.explain} className="mt-3 border-t border-line pt-3"/>}
                  </details>;
                })}
              </div>
            )}
            {summary.mastery.length > 0 && (
              <div className="mt-6 w-full space-y-3 rounded-3xl border border-line bg-card p-5 text-left">
                {summary.mastery.map((m) => (
                  <div key={m.id}>
                    <div className="mb-1.5 flex items-baseline justify-between gap-3 text-sm">
                      <span className="min-w-0 break-words font-semibold">{m.name}</span>
                      <span className="shrink-0 tabular-nums text-dim">
                        {Math.round(m.before * 100)}% → <span className={m.after >= m.before ? "text-good" : "text-bad"}>{Math.round(m.after * 100)}%</span>
                      </span>
                    </div>
                    <ProgressBar value={m.after} tone={m.after >= 0.85 ? "gold" : "accent"} height={10} />
                  </div>
                ))}
              </div>
            )}
            <div className="mt-8 flex w-full flex-col gap-3 sm:flex-row">
              {next && !test && run.kind !== "review" && goal && (
                <Button size="xl" variant="soft" className="flex-1" onClick={() => startLesson(next.id, goal!.id)}>
                  {run.kind === "placement" ? "Start there" : next.id === run.conceptIds[0] ? "Keep practicing" : "Next lesson"}
                </Button>
              )}
              <Button size="xl" variant="good" className="flex-1" onClick={advance} data-autofocus>
                Continue
              </Button>
            </div>
          </>
        )}
      </div>
    </div>
  );
}
