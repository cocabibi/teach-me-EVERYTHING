import { lazy, Suspense, useCallback, useEffect, useMemo, useRef, useState } from "react";
import { History, X, Flame, RefreshCw, Sparkles, Zap, Flag, Volume2, VolumeX, Calculator, Settings as SettingsIcon } from "lucide-react";
import {portable} from "@/lib/portable";
import {PhoneSettings} from "@/components/Phone";
import { InstructorBar } from "@/components/InstructorBar";
import { rememberTeaching } from "@/lib/teachingHistory";
import { useLesson } from "./state";
import { ChoiceCard, ExplainCard, InputCard, OrderCard, TeachCard, type Answer } from "./Cards";
import { Demo, ExploreButton, relatedDemo } from "../explore/Explore";
import { generateTest } from "@/lib/test";
import { TestPlayer } from "./TestPlayer";
import { LessonComplete } from "./Complete";
import { AskPanel } from "./AskPanel";
import { explainAgain, walkThrough, finishLesson, isQuestion, localGrade, modelGrade, recordAnswer, toLessonCard, xpFor, CARD_COUNT, type CardResult, type LessonSummary } from "@/lib/lesson";
import { useStore } from "@/lib/store";
import { companionLine } from "@shared/companions";
import { Bot, SpeechBubble, type Mood } from "@/components/Bot";
import { Button, Dots, Modal, ProgressBar } from "@/components/ui";
import { Markdown, MathText } from "@/components/Markdown";
import { errorText, isAbort } from "@/lib/ai";
import { play } from "@/lib/sound";
import { cx } from "@/lib/util";
import { stopSpeaking } from "@/lib/speech";
import { readAloud, say, useReading, useVoice } from "@/lib/voice";
import { openFeedback } from "@/lib/feedback";

const CalculatorPanel = lazy(() => import("@/features/calculator/CalculatorPanel").then((m) => ({ default: m.CalculatorPanel })));
const SettingsView = lazy(() => import("@/features/settings/SettingsView").then((m) => ({ default: m.SettingsView })));

type Phase = "answering" | "grading" | "checked";

const NUDGES = ["Your turn.", "Try this one.", "What do you think?", "Take a shot.", "Think it through."];

const TIPS = [
  "Tip: guessing before you're taught makes the idea stick better.",
  "Tip: press 1 to 4 to pick an answer, Enter to check.",
  "Tip: a miss gives you a new problem on the same skill.",
  "Tip: \"Explain differently\" gets you a fresh angle on any miss.",
  "Tip: try covering your notes and saying each idea back from memory.",
];

export function LessonPlayer() {
  const run = useLesson((s) => s.run)!;
  const close = useLesson((s) => s.close);
  const retryRun = useLesson((s) => s.retry);
  const patch = useLesson((s) => s.patch);
  const masteryBefore = useLesson((s) => s.masteryBefore);
  const companion = useStore((s) => s.data.settings.settings.companion);
  const lessonLength = useStore((s) => s.data.settings.settings.lessonLength);
  const concepts = useStore((s) => s.data.model.concepts);

  const [index, setIndex] = useState(0);
  const [answer, setAnswer] = useState<Answer>(null);
  const [phase, setPhaseState] = useState<Phase>("answering");
  // Mirror of phase that updates immediately, so two handlers in one tick can't both act.
  const phaseRef = useRef<Phase>("answering");
  const setPhase = useCallback((p: Phase) => {
    phaseRef.current = p;
    setPhaseState(p);
  }, []);
  const [result, setResult] = useState<CardResult | null>(null);
  const [line, setLine] = useState<{ text: string; mood: Mood } | null>(null);
  const talkInLessons = useStore((s) => !!s.data.settings.settings.voice?.lessons && s.data.settings.settings.voice.engine !== "off");
  const voiceSpeaking = useVoice((s) => s.speaking);
  // Say each reaction out loud when the learner turned that on.
  useEffect(() => {
    if (talkInLessons && line?.text && line.mood !== "idle") say(line.text);
  }, [line?.text]); // eslint-disable-line react-hooks/exhaustive-deps
  const [combo, setCombo] = useState(0);
  const [xp, setXp] = useState(0);
  const [summary, setSummary] = useState<LessonSummary | null>(null);
  const [initialQuestion, setInitialQuestion] = useState("");
  const [askOpen, setAskOpen] = useState(false);
  const discussion = useRef<import("./AskPanel").Msg[]>([]);
  // The calculator and settings stay reachable in the middle of a lesson.
  const [settingsOpen, setSettingsOpen] = useState(false);
  const calcOpen = useStore((s) => s.calcOpen);
  const setUi = useStore((s) => s.set);
  const speaking = useReading((s) => s.id === "card");
  const [history, showHistory] = useState(false);
  const [quitOpen, setQuitOpen] = useState(false);
  const [again, setAgain] = useState<{ text: string; busy: boolean } | null>(null);
  const [tip] = useState(() => TIPS[Math.floor(Math.random() * TIPS.length)]);
  const explanation = useRef<AbortController | null>(null);
  const gradeAc = useRef<AbortController | null>(null);
  const scrollRef = useRef<HTMLDivElement>(null);

  const lc = run.cards[index];
  const test = run.kind === "test";
  const card = lc?.verification ? undefined : lc?.card;
  const concept = lc ? concepts[lc.conceptId] : undefined;
  useEffect(() => {
    if (test || run.kind === "placement") return;
    patch(r => {
      if (!card || summary) { r.currentStep = undefined; return; }
      const options = "options" in card ? (lc.order ?? card.options.map((_,i)=>i)).map(i=>card.options[i]) : undefined;
      r.currentStep = {conceptId:lc.conceptId, type:card.type, text:isQuestion(card)?card.prompt:card.body, options};
    });
    if (card?.type === "teach") rememberTeaching(lc.conceptId, lc.key, card);
  }, [lc?.key, card, summary]);
  const question = card && isQuestion(card);
  const waiting = (!lc && run.streaming) || lc?.verification === "pending";
  // If the stream broke partway, finish with what was answered instead of showing an error.
  const atEnd = !lc && !run.streaming && (!run.error || index > 0);

  // Steps for the progress bar: real cards, plus the ones still being written.
  const expected = run.streaming ? Math.max(run.cards.length + 1, run.kind === "review" ? run.conceptIds.length : CARD_COUNT[lessonLength]) : run.cards.length;
  const progress = expected ? (index + (phase === "checked" ? 1 : 0)) / expected : 0;

  useEffect(() => {
    if (!test && !line && run.cards.length) setLine({ text: companionLine(companion, "start"), mood: "happy" });
  }, [run.cards.length]); // eslint-disable-line react-hooks/exhaustive-deps

  // Reaching the end: finish once.
  useEffect(() => {
    if (atEnd && !summary && run.cards.length) {
      const s = finishLesson(run, masteryBefore);
      setSummary(s);
      play("complete");
    }
  }, [atEnd]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    scrollRef.current?.scrollTo({ top: 0 });
    stopSpeaking();
  }, [index]);
  useEffect(() => () => { stopSpeaking(); gradeAc.current?.abort(); explanation.current?.abort(); }, []);

  // Take focus away from whatever was clicked to open the lesson, so Enter can't re-trigger it.
  const rootRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    (document.activeElement as HTMLElement | null)?.blur?.();
    rootRef.current?.focus();
  }, []);

  const canCheck = useMemo(() => {
    if (!card || !question) return true;
    if (card.type === "choice" || card.type === "predict") return typeof answer === "number" || (typeof answer === "string" && answer.trim().length > 0);
    if (card.type === "order") return Array.isArray(answer) && answer.length === card.items.length;
    return typeof answer === "string" && answer.trim().length > 0;
  }, [card, question, answer]);

  const next = useCallback(() => {
    explanation.current?.abort();
    setAskOpen(false);
    setIndex((i) => i + 1);
    setAnswer(null);
    setResult(null);
    setAgain(null);
    setPhase("answering");
    setLine((l) => (l ? { text: NUDGES[Math.floor(Math.random() * NUDGES.length)], mood: "idle" } : l));
    play("tap");
  }, [setPhase]);

  const finishResult = useCallback(
    (r: CardResult) => {
      if (!lc || !card || !isQuestion(card) || useLesson.getState().run?.id !== run.id) return;
      setResult(r);
      setPhase("checked");
      patch((x) => void (x.results[lc.key] = r));
      const gained = recordAnswer(run, lc, r) ?? 0;
      setXp((v) => v + gained);
      if (card.type === "predict") {
        setLine({ text: r.correct ? companionLine(companion, "correct") : "Good guess. Here's what actually happens.", mood: r.correct ? "happy" : "think" });
        play(r.correct ? "correct" : "select");
        return;
      }
      if (r.correct) {
        const c = combo + 1;
        setCombo(c);
        setLine({ text: c >= 3 && c % 2 === 1 ? companionLine(companion, "streak") : companionLine(companion, "correct"), mood: "happy" });
        play(c >= 3 && c % 2 === 1 ? "streak" : "correct");
      } else {
        setCombo(0);
        setLine({ text: companionLine(companion, "wrong"), mood: "sad" });
        play("wrong");
        // Queue one fresh, independently checked problem for this skill.
        const skill = useStore.getState().data.model.concepts[lc.conceptId];
        const signal = useLesson.getState().ac?.signal;
        if (skill && signal && !lc.retry && run.kind !== "placement" && !run.cards.some((c) => c.retry && c.conceptId === lc.conceptId)) {
          const slot = toLessonCard(card, lc.conceptId);
          slot.retry = true;
          slot.verification = "pending";
          patch((x) => {
            const recapAt = x.cards.findIndex((c, i) => i > index && c.card.type === "recap");
            if (recapAt >= 0 && !x.streaming) x.cards.splice(recapAt, 0, slot);
            else x.cards.push(slot);
          });
          const replace = (fresh?: typeof slot) => {
            if (signal.aborted || useLesson.getState().run?.id !== run.id) return;
            patch((x) => {
              x.cards = x.cards.map((c) => c.key !== slot.key ? c : fresh
                ? { ...fresh, key: slot.key, retry: true }
                : { ...slot, verification: "failed" });
            });
          };
          void generateTest([skill], run.title, signal, true).then(([fresh]) => replace(fresh), () => replace());
        }
      }
    },
    [lc, card, run, patch, companion, combo, index],
  );

  const check = useCallback(async () => {
    if (test || !lc || !card) return;
    if (!question) return next();
    const ph = phaseRef.current;
    if (ph === "checked") return next();
    if (ph !== "answering" || !canCheck) return;
    const ansText =
      card.type === "choice" || card.type === "predict"
        ? typeof answer === "string"
          ? answer
          : card.options[answer as number]
        : card.type === "order"
          ? (answer as number[]).map((i) => card.items[i]).join(" → ")
          : String(answer ?? "");
    const local = localGrade(card, answer as never);
    if (local) {
      finishResult({ correct: local.correct, score: local.correct ? 1 : 0, attempts: lc.retry ? 2 : 1, answer: ansText });
      return;
    }
    setPhase("grading");
    gradeAc.current = new AbortController();
    try {
      const g = await modelGrade(card, ansText, concept, gradeAc.current.signal);
      if (gradeAc.current.signal.aborted) return;
      const correct = g.verdict === "correct";
      finishResult({ correct, score: g.score, attempts: lc.retry ? 2 : 1, answer: ansText, feedback: g.feedback, misconception: g.misconception });
    } catch (e) {
      if (isAbort(e)) return;
      setPhase("answering");
      useStore.getState().toast({ text: `Couldn't check that answer: ${errorText(e)}`, tone: "bad" });
    }
  }, [lc, card, question, canCheck, answer, concept, finishResult, next, setPhase]);

  const skipGrading = () => {
    gradeAc.current?.abort();
    setPhase("answering");
  };

  // Keyboard: 1-6 pick, Enter checks/continues, Esc closes panels.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.isComposing || e.keyCode === 229 || test || summary || quitOpen || e.repeat || document.querySelector('[role="dialog"]')) return;
      const t = e.target as HTMLElement;
      if (settingsOpen) {
        if (e.key === "Escape") setSettingsOpen(false);
        return;
      }
      // Typing into the calculator never answers the card.
      if (t.closest?.("[data-calc],[data-instructor]")) return;
      const typing = t.tagName === "TEXTAREA" || (t.tagName === "INPUT" && (t as HTMLInputElement).type !== "range");
      if (e.key === "Escape") {
        if (askOpen) setAskOpen(false);
        else if (summary || !Object.keys(run.results).length) close();
        else setQuitOpen(true);
        return;
      }
      if (askOpen) return;
      if (e.key === "Enter" && (!typing || e.ctrlKey || e.metaKey || t.tagName === "INPUT")) {
        // A focused helper button inside the lesson (Explain differently, Ask) keeps its own Enter.
        const inLesson = !!t.closest?.("[data-lesson-root]");
        if (t.tagName === "BUTTON" && inLesson && t.getAttribute("role") !== "radio" && !t.hasAttribute("data-primary")) return;
        e.preventDefault();
        void check();
        return;
      }
      if (!typing && phase === "answering" && card && (card.type === "choice" || card.type === "predict")) {
        const n = Number(e.key);
        if (n >= 1 && n <= card.options.length) {
          const order = lc.order ?? card.options.map((_, i) => i);
          setAnswer(order[n - 1]);
          play("select");
        }
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [check, phase, card, lc, askOpen, summary, quitOpen, run.results, close, settingsOpen]);

  const requestClose = () => {
    if (summary || !Object.keys(run.results).length) close();
    else setQuitOpen(true);
  };

  // "I don't know": count it as a miss, then walk through this exact question step by step.
  const dontKnow = async () => {
    if (!card || !isQuestion(card)) return;
    finishResult({ correct: false, score: 0, attempts: 1, answer: "(I don't know)" });
    setAgain({ text: "", busy: true });
    const ac = explanation.current = new AbortController();
    try {
      const text = await walkThrough(card, concept, ac.signal, (full) => !ac.signal.aborted && setAgain({ text: full, busy: true }));
      if (!ac.signal.aborted) setAgain({ text, busy: false });
    } catch (e) {
      if (!ac.signal.aborted) setAgain({ text: errorText(e), busy: false });
    }
  };

  const explainDifferently = async () => {
    if (!card || !isQuestion(card) || !result) return;
    setAgain({ text: "", busy: true });
    const ac = explanation.current = new AbortController();
    try {
      const text = await explainAgain(card, result.answer, concept, ac.signal, (full) => !ac.signal.aborted && setAgain({ text: full, busy: true }));
      if (!ac.signal.aborted) setAgain({ text, busy: false });
    } catch (e) {
      if (!ac.signal.aborted) setAgain({ text: errorText(e), busy: false });
    }
  };

  if (test && lc) return <TestPlayer run={run} />;
  if (summary) return <LessonComplete run={run} summary={summary} onClose={close} />;

  const right = phase === "checked" && result?.correct;
  const isPredict = card?.type === "predict";
  const feedbackTone = phase !== "checked" ? null : isPredict ? "neutral" : right ? "good" : result && result.score >= 0.4 ? "partial" : "bad";
  const correctText = (() => {
    if (!card || !isQuestion(card)) return "";
    if (card.type === "choice" || card.type === "predict") return card.options[card.answer];
    if (card.type === "input") return `${card.answer}${card.unit ? ` ${card.unit}` : ""}`;
    return "";
  })();
  const missNote = card?.type === "choice" && typeof answer === "number" && !right ? card.misses?.[answer] : null;

  const botMood: Mood = phase === "grading" ? "think" : voiceSpeaking && (line?.mood ?? "idle") === "idle" ? "talk" : (line?.mood ?? "idle");
  const botLine = phase === "grading" ? "Let me check that…" : line?.text;
  const cardText = !card
    ? ""
    : card.type === "teach" || card.type === "recap"
      ? `${card.type === "teach" && card.title ? `${card.title}. ` : ""}${card.body}`
      : `${card.prompt}${"options" in card ? ". " + card.options.map((o, i) => `Option ${i + 1}: ${o}`).join(". ") : ""}`;
  // Reads the card, and after checking also the answer and its explanation.
  const toggleSpeak = () => {
    const after = phase === "checked" && result ? [right ? "Correct." : correctText ? `The answer is ${correctText}.` : "", "explain" in (card ?? {}) ? String((card as { explain?: string }).explain ?? "") : ""].filter(Boolean).join(" ") : "";
    readAloud("card", [cardText, after].filter(Boolean).join(". "));
  };
  const reportCard = () =>
    openFeedback("lesson", `Lesson card problem: ${run.title}`, `What's wrong with this card?\n\n\n\nCard (from the lesson "${run.title}"):\n\n\`\`\`json\n${JSON.stringify(card, null, 2).slice(0, 3000)}\n\`\`\``);
  const primaryVariant = phase === "checked" ? (feedbackTone === "bad" ? "bad" : feedbackTone === "partial" ? "gold" : feedbackTone === "neutral" ? "accent" : "good") : question ? "good" : "primary";
  const primaryLabel = phase === "checked" || !question ? (card?.type === "recap" && !run.streaming && index === run.cards.length - 1 ? "Finish" : "Continue") : "Check";

  return (
    <div ref={rootRef} tabIndex={-1} data-lesson-root className="fixed inset-0 z-40 flex flex-col bg-black outline-none animate-fade">
      {/* Top bar */}
      <div className="drag flex h-[max(56px,var(--titlebar-h))] shrink-0 items-center gap-3 pl-[max(12px,var(--titlebar-left))] pr-[max(16px,var(--titlebar-right))]">
        <button onClick={requestClose} className="no-drag rounded-xl p-2 text-mute hover:bg-hover hover:text-ink" aria-label="Close lesson">
          <X size={22} />
        </button>
        <div className="no-drag mx-auto flex w-full max-w-[1060px] min-w-0 items-center gap-3">
          {!test && index > 0 && (
            <button aria-label="Earlier steps" onClick={() => showHistory(true)} className="flex shrink-0 items-center gap-2 rounded-lg px-2 py-1 text-sm font-semibold text-dim hover:bg-hover">
              <History size={17}/><span className="max-sm:hidden">Earlier steps</span>
            </button>
          )}
          {!test && lc && <span className="text-sm font-bold tabular-nums">{index+1}{!run.streaming && " / " + run.cards.length}</span>}
          <ProgressBar value={progress} className="min-w-0 flex-1" height={14} />
          {combo >= 2 && (
            <span className="inline-flex shrink-0 items-center gap-1 text-sm font-bold text-flame animate-pop" title="Answers in a row">
              <Flame size={17} fill="currentColor" /> {combo}
            </span>
          )}
          <span className="inline-flex shrink-0 items-center gap-1 text-sm font-bold text-gold" title="XP this lesson">
            <Zap size={16} fill="currentColor" /> {xp}
          </span>
        </div>
        <div className="no-drag flex shrink-0 items-center gap-1">
          <button
            onClick={() => {
              if (askOpen && window.innerWidth < 1260) { setAskOpen(false); setUi({calcOpen:true}); }
              else setUi({calcOpen:!calcOpen});
            }}
            className={cx("rounded-xl p-2 transition-colors", calcOpen ? "bg-accent/15 text-accent-2" : "text-mute hover:bg-hover hover:text-ink")}
            aria-label={calcOpen ? "Close calculator" : "Open calculator"}
            aria-pressed={calcOpen}
            title="Calculator"
          >
            <Calculator size={20} />
          </button>
          <button onClick={() => setSettingsOpen(true)} className="rounded-xl p-2 text-mute hover:bg-hover hover:text-ink" aria-label="Settings" title="Settings">
            <SettingsIcon size={20} />
          </button>
        </div>
      </div>

      <div className="lesson-panels flex min-h-0 flex-1">
        {calcOpen && (
          <Suspense fallback={null}>
            <CalculatorPanel />
          </Suspense>
        )}
        <div ref={scrollRef} className="@container min-w-0 flex-1 overflow-y-auto">
          <div className="flex min-h-full items-center justify-center px-4 pb-8 pt-2 @min-[600px]:px-8">
            {run.error && !lc && index === 0 ? (
              <div className="flex max-w-md flex-col items-center text-center animate-rise">
                <Bot companion={companion} mood="sad" size={120} />
                <div className="mt-5 text-xl font-bold">{test ? "Test unavailable" : "That lesson didn't load"}</div>
                <div className="mt-2 break-words text-dim">{run.error}</div>
                <div className="mt-6 flex gap-3">
                  <Button variant="ghost" onClick={close}>
                    Close
                  </Button>
                  <Button variant="primary" onClick={retryRun}>
                    <RefreshCw size={16} /> Try again
                  </Button>
                </div>
              </div>
            ) : waiting ? (
              <div className="flex w-full max-w-md flex-col items-center text-center animate-rise">
                <Bot companion={companion} mood="think" size={150} />
                <div className="mt-6 text-2xl font-extrabold tracking-tight">{test ? "Writing questions and checking the answers" : lc?.verification ? "Double-checking the answer" : index === 0 ? `${companion.name} is writing your lesson` : "Writing the next card"}</div>
                <div className="mt-1.5 text-dim">{run.title}</div>
                <Dots className="mt-4 text-accent-2" />
                {!test && index === 0 && <div className="mt-8 text-sm text-mute">{tip}</div>}
              </div>
            ) : lc?.verification === "failed" ? (
              <div className="max-w-md text-center">
                <h2 className="text-xl font-bold">I couldn’t confirm this answer</h2>
                <p className="my-4 text-dim">The checks disagreed or couldn’t finish. This question won’t count toward your score.</p>
                <Button variant="primary" onClick={next}>Skip question</Button>
              </div>
            ) : lc && card ? (
              <div key={lc.key} className="flex w-full max-w-[1060px] flex-col items-center gap-5 @min-[790px]:flex-row @min-[790px]:items-center @min-[790px]:gap-10">
                {/* The companion, beside the card on wide screens and above it on narrow ones. */}
                <div className="flex w-full shrink-0 items-center gap-3 @min-[790px]:w-[210px] @min-[790px]:flex-col @min-[790px]:gap-4">
                  <div className="hidden @min-[790px]:block">
                    <Bot companion={companion} mood={botMood} size={150} />
                  </div>
                  <div className="shrink-0 pl-3 @min-[790px]:hidden">
                    <Bot companion={companion} mood={botMood} size={68} />
                  </div>
                  {botLine && (
                    <SpeechBubble side="left" className="@min-[790px]:hidden">
                      {botLine}
                    </SpeechBubble>
                  )}
                  {botLine && (
                    <SpeechBubble side="top" className="hidden text-center @min-[790px]:block">
                      {botLine}
                    </SpeechBubble>
                  )}
                </div>

                <div className="w-full min-w-0 max-w-[720px] flex-1">
                  <div className="rounded-[28px] border border-line bg-card px-5 py-6 @min-[600px]:px-8 @min-[600px]:py-7" data-read>
                    <div className="mb-3 flex items-center gap-2">
                      {lc.retry && (
                        <span className="inline-flex items-center gap-1.5 rounded-full border border-flame/40 bg-flame/10 px-3 py-1 text-xs font-bold uppercase tracking-wider text-flame">
                          <RefreshCw size={12} /> Same skill, new problem
                        </span>
                      )}
                      {lc.warmup && !lc.retry && (
                        <span className="inline-flex items-center gap-1.5 rounded-full border border-blue/40 bg-blue/10 px-3 py-1 text-xs font-bold uppercase tracking-wider text-blue">
                          <Flame size={12} /> Warm-up
                        </span>
                      )}
                      <div className="flex-1" />
                      <button
                        onClick={toggleSpeak}
                        className={cx("inline-flex items-center gap-1.5 rounded-lg px-2 py-1.5 text-sm font-semibold transition-colors", speaking ? "bg-accent/15 text-accent-2" : "text-mute hover:bg-hover hover:text-ink")}
                        aria-label={speaking ? "Stop reading" : "Read this card aloud"}
                        title={speaking ? "Stop reading" : "Read aloud (Alt+R)"}
                      >
                        {speaking ? <VolumeX size={16} /> : <Volume2 size={16} />}
                        <span className="@max-[600px]:hidden">{speaking ? "Stop" : "Read aloud"}</span>
                      </button>
                      <button onClick={reportCard} className="rounded-lg p-1.5 text-mute hover:bg-hover hover:text-ink" aria-label="Report a problem with this card" title="Report a problem with this card">
                        <Flag size={15} />
                      </button>
                    </div>

                    {(card.type === "teach" || card.type === "recap") && <TeachCard lc={lc} />}
                    {card.type === "teach" && concept && relatedDemo(concept) && run.cards.find((c) => c.card.type === "teach")?.key === lc.key && (
                      <div className="mt-5 rounded-2xl border border-line bg-black/50 p-4">
                        <Demo id={relatedDemo(concept)}/>
                      </div>
                    )}
                    {(card.type === "choice" || card.type === "predict") && <ChoiceCard lc={lc} answer={answer} setAnswer={setAnswer} checked={phase !== "answering"} submit={() => void check()} />}
                    {card.type === "input" && <InputCard lc={lc} answer={answer} setAnswer={setAnswer} checked={phase !== "answering"} submit={() => void check()} />}
                    {card.type === "order" && <OrderCard lc={lc} answer={answer} setAnswer={setAnswer} checked={phase === "checked"} submit={() => void check()} />}
                    {card.type === "explain" && <ExplainCard lc={lc} answer={answer} setAnswer={setAnswer} checked={phase !== "answering"} submit={() => void check()} />}

                    {phase === "checked" && result && (
                      <div
                        role="status"
                        className={cx(
                          "mt-6 rounded-2xl border-2 px-5 py-4 animate-rise",
                          feedbackTone === "good" && "border-good/50 bg-good-bg",
                          feedbackTone === "bad" && "border-bad/50 bg-bad-bg",
                          feedbackTone === "partial" && "border-flame/50 bg-[#1f1405]",
                          feedbackTone === "neutral" && "border-accent/50 bg-[#120d26]",
                        )}
                      >
                        <div
                          className={cx(
                            "flex flex-wrap items-baseline gap-x-2 text-lg font-extrabold",
                            feedbackTone === "good" && "text-good",
                            feedbackTone === "bad" && "text-bad",
                            feedbackTone === "partial" && "text-flame",
                            feedbackTone === "neutral" && "text-accent-2",
                          )}
                        >
                          {isPredict ? (result.correct ? "Good instinct!" : "Here's what happens") : right ? (lc.retry ? "Got it this time!" : "Correct!") : feedbackTone === "partial" ? "Almost there" : "Not quite"}
                          {!isPredict && xpFor(card as never, result) > 0 && <span className="text-sm font-bold text-gold">+{xpFor(card as never, result)} XP</span>}
                        </div>
                        {!right && correctText && !isPredict && (
                          <div className="mt-1 text-[15px]">
                            <span className="font-semibold text-dim">Answer: </span>
                            <MathText text={correctText} />
                          </div>
                        )}
                        {missNote && <MathText text={missNote} className="mt-1 block text-[15px] text-dim" />}
                        {result.feedback && <MathText text={result.feedback} className="mt-1 block text-[15px] text-dim" />}
                        {"explain" in card && card.explain && (right || isPredict || !result.feedback) && <Markdown text={card.explain} className="mt-2 text-[15px] text-[#d4d4d8]" />}
                        <div className="mt-3 flex flex-wrap gap-x-4 gap-y-2 text-sm font-semibold">
                          {!right && !isPredict && !again && (
                            <button onClick={() => void explainDifferently()} className="inline-flex items-center gap-1.5 text-accent-2 hover:underline">
                              <Sparkles size={15} /> Explain differently
                            </button>
                          )}
                        </div>
                      </div>
                    )}

                    {again && (
                      <div className="mt-4 rounded-2xl border border-accent/40 bg-accent/5 p-5 animate-rise">
                        <div className="mb-2 flex items-center gap-2 text-xs font-extrabold uppercase tracking-[0.14em] text-accent-2">
                          <Sparkles size={14} /> Another way to see it
                        </div>
                        {again.text ? <Markdown text={again.text} /> : <Dots className="text-accent-2" />}
                      </div>
                    )}

                    {/* Actions sit right under the work, not at the screen edge. */}
                    <div className="mt-6 flex flex-wrap items-center gap-x-4 gap-y-3">
                      {phase === "grading" ? (
                        <div className="flex items-center gap-3 text-dim">
                          <Dots className="text-accent-2" /> Checking…
                          <button onClick={skipGrading} className="text-sm text-mute hover:text-ink">
                            Cancel
                          </button>
                        </div>
                      ) : (
                        phase === "answering" &&
                        (question || card.type === "teach" || card.type === "recap") && (
                          <>
                            {concept && !question && <ExploreButton concept={concept} source={card.body}/>}
                            {question && card.type !== "predict" && (
                              <button onClick={() => void dontKnow()} className="inline-flex items-center gap-1.5 text-sm font-semibold text-mute hover:text-ink">
                                I don't know
                              </button>
                            )}
                          </>
                        )
                      )}
                      <div className="flex-1" />
                      <Button
                        data-primary
                        size="lg"
                        className="w-full @min-[600px]:w-auto @min-[600px]:min-w-[170px]"
                        variant={primaryVariant}
                        disabled={phase === "grading" || (phase === "answering" && question && !canCheck)}
                        onClick={() => void check()}
                      >
                        {primaryLabel}
                      </Button>
                    </div>
                  </div>
                  <div className="mt-3 hidden text-center text-xs text-mute @min-[790px]:block">
                    {question && phase === "answering" ? (card.type === "choice" || card.type === "predict" ? "Press 1 to 4 to choose, Enter to check" : card.type === "explain" ? "Ctrl+Enter to check" : "Enter to check") : "Enter to continue"}
                  </div>
                </div>
              </div>
            ) : null}
          </div>
        </div>
        {askOpen && lc && <AskPanel initialQuestion={initialQuestion} key={lc.key} lc={lc} concept={concept} discussion={discussion} draft={answer} feedback={again?.text} onClose={() => setAskOpen(false)} />}
      </div>

      {card && !askOpen && !test && <InstructorBar onAsk={(q) => {setInitialQuestion(q);setAskOpen(true);}}/>}
      <Modal open={history} onClose={() => showHistory(false)} title="Earlier steps" wide>
        <p className="mb-3 text-sm text-dim">Your current answer stays in place.</p>
        {run.cards.slice(0,index).map((past,i) => {
          if (past.verification) return null;
          const r = run.results[past.key];
          const c = past.card;
          return <details key={past.key} className="mb-2 rounded-xl border border-line p-4" open={i === index-1}>
            <summary className="cursor-pointer font-bold">{i+1} · {c.type === "teach" ? c.title || "Explanation" : c.type === "recap" ? "Summary" : r?.correct ? "Correct" : "Practice"}</summary>
            <Markdown className="mt-3" text={isQuestion(c) ? c.prompt : c.body}/>
            {r && <p className="my-2 text-dim">Your answer · {r.answer}</p>}
            {isQuestion(c) && c.explain && <Markdown text={c.explain} />}
          </details>;
        })}
      </Modal>
      <Modal
        open={quitOpen}
        onClose={() => setQuitOpen(false)}
        title="Quit this lesson?"
        footer={
          <>
            <Button variant="ghost" onClick={close}>
              Quit
            </Button>
            <Button variant="primary" onClick={() => setQuitOpen(false)} data-autofocus>
              Keep learning
            </Button>
          </>
        }
      >
        <div className="flex items-center gap-4">
          <Bot companion={companion} mood="sad" size={64} />
          <p className="text-dim">Your answers so far are saved. You'll miss the lesson bonus and the review schedule update.</p>
        </div>
      </Modal>
      {settingsOpen && (
        <div className="absolute inset-0 z-50 flex justify-end bg-black/60 animate-fade" onMouseDown={(e) => e.target === e.currentTarget && setSettingsOpen(false)}>
          <div className="flex h-full w-full max-w-[920px] flex-col border-l border-line-soft bg-bg" role="dialog" aria-modal="true" aria-label="Settings">
            <div className="flex h-14 shrink-0 items-center justify-between border-b border-line-soft px-5">
              <div className="font-bold">Settings</div>
              <button onClick={() => setSettingsOpen(false)} className="rounded-xl p-2 text-mute hover:bg-hover hover:text-ink" aria-label="Close settings">
                <X size={20} />
              </button>
            </div>
            <div className="min-h-0 flex-1">
              <Suspense fallback={null}>
                {portable?<PhoneSettings inside/>:<SettingsView />}
              </Suspense>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
