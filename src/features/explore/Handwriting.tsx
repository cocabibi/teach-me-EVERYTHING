import { useEffect, useRef, useState } from "react";
import HanziWriter, { type CharacterJson } from "hanzi-writer";
import { Button, Segmented, inputCls } from "@/components/ui";
import { Pronounce } from "@/components/Pronounce";
import { useStore } from "@/lib/store";
import { characters, logWriting } from "@/lib/languagePractice";
import { inkTarget, side } from "./ink";

type Mode = "Watch" | "Trace" | "Test";
const modes = (["Watch", "Trace", "Test"] as const).map((value) => ({ value, label: value }));
const words: Record<string, string> = {
  一: "yī · one",
  二: "èr · two",
  三: "sān · three",
  人: "rén · person",
  大: "dà · big",
  小: "xiǎo · small",
  水: "shuǐ · water",
  火: "huǒ · fire",
};

async function reference(char: string, signal: AbortSignal) {
  const url = import.meta.env.BASE_URL + "strokes/" + (char.codePointAt(0)! % 64) + ".json";
  const response = await fetch(url, { signal });
  if (!response.ok) throw Error("Missing stroke data");
  const records = (await response.json()) as Record<string, CharacterJson>;
  return records[char] ?? null;
}

export function Handwriting({ initial = "一二三人大小水火", back }: { initial?: string; back?: () => void }) {
  const [phrase, change] = useState(initial.slice(0, 2000));
  const [index, select] = useState(0);
  const [mode, setMode] = useState<Mode>("Watch");
  const [round, restart] = useState(0);
  const [hint, message] = useState("");
  const [result, score] = useState<"correct" | "missed" | "traced" | "">("");
  const [free, ungraded] = useState(false);
  const [ready, enable] = useState(false);
  const pad = useRef<HTMLDivElement>(null);
  const all = characters(phrase);
  const chars = all.slice(0, 24);
  const char = chars[index];
  const records = useStore((s) => s.data.model.learner.handwriting);
  const logging = useStore((s) => s.data.settings.settings.autoLog !== false);
  const due = Object.keys((logging && records) || {})
    .filter((k) => records![k].due <= Date.now())
    .sort((a, b) => records![a].due - records![b].due);
  const test = mode === "Test" && !result && !free && !!char;
  function reset(value: string) {
    change(value);
    select(0);
    setMode("Watch");
    restart((v) => v + 1);
  }
  function jump(i: number) {
    select(i);
    setMode("Watch");
    restart((v) => v + 1);
  }

  useEffect(() => {
    if (!char || !pad.current) return;
    const ac = new AbortController();
    const { signal } = ac;
    let writer: HanziWriter | undefined;
    const canvas = document.createElement("canvas");
    canvas.width = canvas.height = side;
    canvas.className = "absolute inset-0 size-full touch-none select-none";
    canvas.setAttribute("aria-label", "Writing pad");
    pad.current.replaceChildren(canvas);
    const target = inkTarget(canvas);
    score("");
    message("Loading strokes…");
    ungraded(false);
    enable(false);
    function freestyle(text: string) {
      if (signal.aborted) return;
      ungraded(true);
      enable(true);
      message(text + " Free practice only, ungraded.");
    }
    async function start() {
      const data = await reference(char, signal);
      if (signal.aborted) return;
      if (!data?.strokes?.length) return freestyle("No reference for " + char + ".");
      const count = data.strokes.length;
      writer = new HanziWriter(canvas, {
        renderer: "canvas",
        rendererOverride: { createRenderTarget: () => target },
        width: side,
        height: side,
        padding: 28,
        showCharacter: false,
        showOutline: mode !== "Test",
        charDataLoader: () => data,
        strokeColor: "#193d37",
        outlineColor: "#cdd9d3",
        highlightColor: "#13836b",
        drawingColor: "#6846cc",
        drawingWidth: 12,
        strokeAnimationSpeed: 1.25,
        delayBetweenStrokes: 350,
      });
      await writer.setCharacter(char);
      if (signal.aborted) return;
      enable(true);
      if (mode === "Watch") {
        message("Follow the pen. " + count + (count === 1 ? " stroke." : " strokes."));
        await writer.animateCharacter();
        if (!signal.aborted) message("Your turn. Trace the faded strokes in order.");
        return;
      }
      message((mode === "Trace" ? "Trace the shape. " : "Write from memory. ") + "Stroke 1 of " + count + ".");
      writer.quiz({
        acceptBackwardsStrokes: false,
        showHintAfterMisses: mode === "Trace" ? 1 : false,
        markStrokeCorrectAfterMisses: false,
        highlightOnComplete: false,
        onMistake: ({ strokeNum, isBackwards }) => {
          if (!signal.aborted)
            message(
              "Incorrect stroke " +
                (strokeNum + 1) +
                ". " +
                (isBackwards ? "Try the opposite direction." : "Check the shape, position and order."),
            );
        },
        onCorrectStroke: ({ strokeNum, strokesRemaining }) => {
          if (!signal.aborted && strokesRemaining) message("Good. Stroke " + (strokeNum + 2) + " of " + count + " next.");
        },
        onComplete: ({ totalMistakes }) => {
          if (signal.aborted) return;
          if (mode === "Trace") {
            score("traced");
            message("Traced. Try it without the outline.");
            return;
          }
          score(totalMistakes ? "missed" : "correct");
          message(
            totalMistakes
              ? "Incorrect on the first try. You fixed " +
                  totalMistakes +
                  (totalMistakes === 1 ? " stroke." : " mistakes.") +
                  " Try again."
              : "Correct! Every stroke in order on the first try.",
          );
          const s = useStore.getState();
          if (s.data.settings.settings.autoLog !== false)
            s.mutate(["model"], (d) => logWriting(d.model.learner, char, totalMistakes));
        },
      });
    }
    start().catch(() => freestyle("Stroke data unavailable."));
    return () => {
      ac.abort();
      writer?.cancelQuiz();
      void writer?.pauseAnimation();
      canvas.remove();
    };
  }, [char, mode, round]);

  return (
    <section className="mx-auto max-w-[510px] text-center">
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
        <h2 className="text-xl font-bold">Chinese handwriting</h2>
        {back && (
          <Button size="sm" onClick={back}>
            Back
          </Button>
        )}
      </div>
      {!test && (
        <div className="mb-3 flex flex-wrap items-center gap-x-3">
          <input
            aria-label="Practice text"
            dir="auto"
            className={inputCls + " min-w-0 flex-1 basis-40"}
            maxLength={2000}
            value={phrase}
            placeholder="Type or paste a word"
            onChange={(e) => reset(e.target.value)}
          />
          {due.length > 0 && (
            <button className="min-h-10 text-sm text-accent-2" onClick={() => reset(due.slice(0, 24).join(""))}>
              Review {Math.min(24, due.length)} due
            </button>
          )}
        </div>
      )}
      {!char ? (
        <p className="text-dim">Enter Chinese characters to draw, or listen to any phrase.</p>
      ) : (
        <>
          {!free && <Segmented value={mode} options={modes} onChange={setMode} />}
          <div className="my-2 flex flex-wrap items-center justify-center gap-x-3">
            <span className="text-sm text-dim">
              {index + 1} of {chars.length}
              {all.length > 24 ? " · first 24" : ""}
            </span>
            {!test && <strong className="text-2xl">{char}</strong>}
            <span>{words[char]}</span>
            <Pronounce text={char} language="zh-CN" />
          </div>
          <div className="relative mx-auto aspect-square w-full max-w-[min(340px,39dvh)] overflow-hidden rounded-2xl bg-[#fafaf5]">
            <div className="absolute inset-x-0 top-1/2 border-t border-dashed border-[#b7c8be]" />
            <div className="absolute inset-y-0 left-1/2 border-l border-dashed border-[#b7c8be]" />
            <div ref={pad} className={ready ? "" : "pointer-events-none"} />
          </div>
          <p
            role="status"
            className={
              "my-3 min-h-10 text-sm " +
              (result === "correct" ? "text-good" : hint.startsWith("Incorrect") ? "text-bad" : "text-dim")
            }
          >
            {hint}
          </p>
          <div className="flex flex-wrap justify-center gap-2">
            {index > 0 && (
              <Button variant="ghost" onClick={() => jump(index - 1)}>
                Previous
              </Button>
            )}
            <Button onClick={() => restart((v) => v + 1)} variant={result === "missed" ? "accent" : "soft"}>
              {free ? "Clear" : mode === "Watch" ? "Replay" : "Retry"}
            </Button>
            {!free && mode === "Watch" && (
              <Button variant="accent" onClick={() => setMode("Trace")}>
                Start tracing
              </Button>
            )}
            {result === "traced" && (
              <Button variant="accent" onClick={() => setMode("Test")}>
                From memory
              </Button>
            )}
            {index + 1 < chars.length && (
              <Button variant={result === "correct" ? "accent" : "ghost"} onClick={() => jump(index + 1)}>
                Next
              </Button>
            )}
            {index + 1 === chars.length && chars.length > 1 && (
              <Button variant="ghost" onClick={() => jump(0)}>
                First
              </Button>
            )}
          </div>
          {!test && logging && records?.[char] && (
            <p className="mt-3 text-sm text-dim">
              {records[char].streak} clean in a row · Review {new Date(records[char].due).toLocaleString()}
            </p>
          )}
        </>
      )}
      {!test && phrase.trim() && phrase !== char && (
        <div className="mt-4 flex flex-wrap items-center justify-center gap-x-3 border-t border-line pt-2 text-sm text-dim">
          Whole phrase <Pronounce text={phrase} />
        </div>
      )}
    </section>
  );
}
