import { useEffect, useRef, useState } from "react";
import { Calculator, Check, X } from "lucide-react";
import { Button, IconButton, Modal } from "@/components/ui";
import { errorText } from "@/lib/ai";
import {
  finishLesson,
  isQuestion,
  localGrade,
  modelGrade,
  recordAnswer,
  type LessonRun,
  type CardResult,
  type LessonSummary,
} from "@/lib/lesson";
import { useStore } from "@/lib/store";
import { cx } from "@/lib/util";
import { CalculatorPanel } from "@/features/calculator/CalculatorPanel";
import { ChoiceCard, InputCard, type Answer } from "./Cards";
import { LessonComplete } from "./Complete";
import { useLesson } from "./state";

export function TestPlayer({ run }: { run: LessonRun }) {
  const { close, masteryBefore, ac } = useLesson();
  const [index, go] = useState(0);
  const [answers, setAnswers] = useState<Record<string, Answer>>({});
  const [quit, setQuit] = useState(false);
  const [calc, setCalc] = useState(false);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState<{ run: LessonRun; summary: LessonSummary }>();
  const submitting = useRef(false);
  const lc = run.cards[index];
  const answered = (key: string) => String(answers[key] ?? "").trim() !== "";
  const remaining = run.cards.filter((c) => !answered(c.key));
  const scroll = useRef<HTMLDivElement>(null);
  useEffect(() => {
    scroll.current?.scrollTo({ top: 0 });
  }, [index]);

  async function submit() {
    if (submitting.current || remaining.length) return;
    submitting.current = true;
    setBusy(true);
    setError("");
    const results: Record<string, CardResult> = {};
    try {
      for (const { card, conceptId, key } of run.cards) {
        if (!isQuestion(card)) continue;
        const raw = answers[key];
        const answer = card.type === "choice" && typeof raw === "number" ? card.options[raw] : String(raw);
        const local = localGrade(card, raw!);
        const grade = local ? null : await modelGrade(card, answer, useStore.getState().data.model.concepts[conceptId], ac?.signal);
        const correct = local?.correct ?? grade?.verdict === "correct";
        results[key] = { answer, correct, attempts: 1, score: correct ? 1 : 0, feedback: grade?.feedback, misconception: grade?.misconception };
      }
    } catch (e) {
      setError(errorText(e));
      submitting.current = false;
      setBusy(false);
      return;
    }
    if (ac?.signal.aborted) return;
    // No partial or duplicate credit on a failed submission.
    const graded = { ...run, results };
    for (const c of run.cards) recordAnswer(graded, c, results[c.key]);
    setDone({ run: graded, summary: finishLesson(graded, masteryBefore) });
  }

  if (done) return <LessonComplete {...done} onClose={close} />;
  const props = {
    lc,
    answer: answers[lc.key] ?? null,
    checked: false,
    setAnswer: (value: Answer) => setAnswers((prev) => ({ ...prev, [lc.key]: value })),
    submit: () => {},
  };
  return (
    <div data-test-root className="fixed inset-0 z-40 flex flex-col bg-black">
      <div className="drag flex min-h-[max(56px,var(--titlebar-h))] shrink-0 items-center gap-3 border-b border-line-soft pl-[max(12px,var(--titlebar-left))] pr-[max(16px,var(--titlebar-right))]">
        <IconButton label="Leave test" className="no-drag" onClick={() => setQuit(true)}>
          <X />
        </IconButton>
        <div className="min-w-0 flex-1 truncate font-bold">{run.title}</div>
        <span className="text-sm text-dim">
          {run.cards.length - remaining.length} of {run.cards.length} answered
        </span>
        <IconButton className="no-drag" label="Calculator" onClick={() => setCalc(!calc)} active={calc}>
          <Calculator size={20} />
        </IconButton>
      </div>
      <div className="flex min-h-0 flex-1">
        {calc && <CalculatorPanel onClose={()=>setCalc(false)} />}
        <div className="@container min-w-0 flex-1 overflow-y-auto glow-top" ref={scroll}>
          <div className="mx-auto max-w-[760px] px-4 py-8 sm:py-14">
            <div className="mb-6 flex flex-wrap gap-2" inert={busy}>
              {run.cards.map((c, i) => (
                <button
                  key={c.key}
                  aria-label={"Question " + (i + 1)}
                  aria-current={index === i ? "step" : undefined}
                  onClick={() => go(i)}
                  className={cx(
                    "flex h-10 min-w-10 items-center justify-center gap-1 rounded-xl border px-2 font-bold",
                    index === i
                      ? "border-accent bg-accent"
                      : answered(c.key)
                        ? "border-accent/40 bg-accent/15 text-accent-2"
                        : "border-line bg-card hover:bg-hover",
                  )}
                >
                  {i + 1}
                  {answered(c.key) && <Check size={13} />}
                </button>
              ))}
            </div>
            <section className="rounded-3xl border border-line bg-card p-5 sm:p-8" inert={busy}>
              <div className="mb-4 text-xs font-bold uppercase tracking-widest text-accent-2">Practice test · Question {index + 1}</div>
              <div key={lc.key}>{lc.card.type === "choice" ? <ChoiceCard {...props} /> : <InputCard {...props} hideHint />}</div>
              <div className="mt-8 flex flex-wrap items-center gap-3">
                <Button onClick={() => go(index - 1)} disabled={!index}>
                  Back
                </Button>
                <div className="flex-1" />
                {index < run.cards.length - 1 ? (
                  <Button variant="accent" onClick={() => go(index + 1)}>
                    {answered(lc.key) ? "Next" : "Skip for now"}
                  </Button>
                ) : remaining.length ? (
                  <Button onClick={() => go(run.cards.indexOf(remaining[0]))} disabled={remaining[0] === lc}>
                    Go to blank
                  </Button>
                ) : null}
                {!remaining.length && (
                  <Button variant="good" onClick={() => void submit()}>
                    Submit test
                  </Button>
                )}
              </div>
            </section>
            <div role="status" className="mt-5 text-center text-sm text-dim">
              {busy ? "Checking your answers…" : "Change any answer before submitting. You’ll see your score and worked solutions at the end."}
            </div>
            {error && (
              <p role="alert" className="mt-3 text-bad">
                {error} Your answers are still here. Try submitting again.
              </p>
            )}
          </div>
        </div>
      </div>
      <Modal
        open={quit}
        onClose={() => setQuit(false)}
        title="Leave this test?"
        footer={
          <>
            <Button onClick={close}>Discard test</Button>
            <Button variant="primary" onClick={() => setQuit(false)}>
              Keep going
            </Button>
          </>
        }
      >
        Unsubmitted answers will be lost. Your progress won’t change.
      </Modal>
    </div>
  );
}
