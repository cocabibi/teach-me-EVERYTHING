import { useEffect, useRef, useState } from "react";
import { ArrowDown, ArrowUp, Check, Eye, RefreshCw, Sparkles, Target } from "lucide-react";
import { Button, IconButton, Segmented } from "@/components/ui";
import { Markdown } from "@/components/Markdown";
import { useStore } from "@/lib/store";
import { useLesson } from "../lesson/state";
import { Demo, Frames } from "../explore/Explore";
import { play } from "@/lib/sound";
import { cx } from "@/lib/util";
import { buildDeck, type Beat } from "./deck";

type Attempt = { answer?: number; revealed?: boolean; revisit?: boolean };
const colors = ["#81e8c8", "#ffcd68", "#bba8ff", "#ffa8bf", "#89cfff"];

export function MixView() {
  const model = useStore((s) => s.data.model);
  const current = useStore((s) => s.goalId);
  const goals = Object.values(model.goals).filter((g) => !g.archived);
  const [id, choose] = useState(() => goals.find((g) => g.id === current)?.id ?? goals[0]?.id ?? "");
  const [count, resize] = useState("5");
  const [options, toggle] = useState(false);
  const [round, refresh] = useState(0);
  const reduced = useStore((s) => s.data.settings.settings.reducedMotion);
  const [calm, setCalm] = useState(() => localStorage.getItem("teach.mix.calm") === "true");
  return (
    <div className="mix-view mx-auto flex h-full w-full max-w-[900px] flex-col gap-3 px-3 py-3 sm:gap-5 sm:px-7 sm:py-5">
      <div className="flex flex-wrap items-center gap-2">
        <select
          aria-label="Mix topic"
          value={id}
          onChange={(e) => {
            choose(e.target.value);
            if (e.target.value) useStore.getState().set({ goalId: e.target.value });
          }}
          className="h-10 min-w-0 flex-1 basis-36 truncate rounded-xl border border-line bg-card px-3 font-bold"
        >
          {goals.map((g) => (
            <option value={g.id} key={g.id}>
              {g.title}
            </option>
          ))}
          <option value="">Math & science sampler</option>
        </select>
        <Button size="sm" variant="ghost" aria-expanded={options} onClick={() => toggle(!options)}>
          {options ? "Done" : count + " cards · " + (calm || reduced ? "Calm" : "Lively")}
        </Button>
        {options && (
          <>
            <Segmented value={count} options={["3", "5", "8"].map((value) => ({ value, label: value + " cards" }))} onChange={resize} />
            <button
              className="rounded-xl border border-line px-3 py-2 text-sm font-semibold hover:bg-hover"
              aria-pressed={calm || reduced}
              disabled={reduced}
              onClick={() => {
                localStorage.setItem("teach.mix.calm", String(!calm));
                setCalm(!calm);
              }}
            >
              {calm || reduced ? "Calm" : "Lively"}
            </button>
          </>
        )}
      </div>
      <Round key={[id, count, round].join("/")} goalId={id} count={Number(count)} calm={calm || reduced} restart={() => refresh((x) => x + 1)} />
    </div>
  );
}

function Round({ goalId, count, calm, restart }: { goalId: string; count: number; calm: boolean; restart: () => void }) {
  const model = useStore((s) => s.data.model);
  const [cards] = useState(() => buildDeck(model, model.goals[goalId], count));
  const [index, setIndex] = useState(0);
  const [answers, record] = useState<Record<number, Attempt>>({});
  const [direction, setDirection] = useState(1);
  const scroll = useRef<HTMLDivElement>(null);
  const blockedUntil = useRef(0);
  const startY = useRef<number | null>(null);
  const active = !!useLesson((s) => s.run);
  const item: Beat | undefined = cards[index];
  const skill = item && "id" in item ? model.concepts[item.id] : undefined;
  const attempt = answers[index] ?? {};
  const update = (patch: Attempt) => record((old) => ({ ...old, [index]: { ...old[index], ...patch } }));
  const accent = colors[index % colors.length];
  const sound = (name: Parameters<typeof play>[0]) => {
    if (!calm) play(name);
  };
  const move = (delta: number) => {
    const next = index + delta;
    if (next < 0 || next > cards.length || active) return;
    setDirection(delta);
    setIndex(next);
    sound(next === cards.length ? "complete" : "tap");
  };
  const canScroll = (el: HTMLDivElement, delta: number) => (delta > 0 ? el.scrollHeight - el.scrollTop - el.clientHeight > 3 : el.scrollTop > 3);
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (
        document.querySelector('[role="dialog"]') ||
        active ||
        e.repeat ||
        e.ctrlKey ||
        e.altKey ||
        (e.target as HTMLElement).closest("input,select,textarea,[role=dialog],[data-calc]")
      )
        return;
      if (e.key !== "ArrowDown" && e.key !== "ArrowUp") return;
      e.preventDefault();
      const dir = e.key === "ArrowDown" ? 1 : -1;
      if (scroll.current && canScroll(scroll.current, dir)) scroll.current.scrollBy({ top: dir * 200 });
      else move(dir);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  });
  const revisit = cards.flatMap((c, i) => (answers[i]?.revisit && "id" in c ? [c.id] : []));
  const misses = cards.flatMap((c, i) => (c.kind === "puzzle" && answers[i]?.revisit ? [i] : []));
  const attempted = cards.filter((c, i) => c.kind === "puzzle" && answers[i]?.answer !== undefined).length;
  const recall = cards.filter((c, i) => c.kind === "recall" && answers[i]?.revisit !== undefined).length;
  const title = !item
    ? "Round complete"
    : item.kind === "puzzle"
      ? "Quick puzzle"
      : item.kind === "demo"
        ? "Experiment"
        : item.kind === "diagram"
          ? "Picture it"
          : skill?.gap
            ? "Try a missed step"
            : "From memory";
  return (
    <>
      <div className="flex items-center gap-2" aria-label="Round progress">
        {cards.map((_, i) => (
          <button
            key={i}
            aria-label={"Card " + (i + 1)}
            aria-current={i === index ? "step" : undefined}
            onClick={() => move(i - index)}
            className="flex h-5 flex-1 items-center"
          >
            <span className="h-1.5 w-full rounded-full" style={{ background: i <= index ? colors[i % colors.length] : "#28282d" }} />
          </button>
        ))}
        <span className="ml-2 text-sm font-semibold tabular-nums text-dim">
          {Math.min(index + 1, cards.length)} / {cards.length}
        </span>
      </div>
      <div
        key={index}
        data-mix-goal={goalId}
        ref={scroll}
        className={cx(
          "mix-panel @container min-h-0 flex-1 overflow-y-auto overscroll-contain rounded-[28px] border border-line",
          !calm && (direction === 1 ? "mix-forward" : "mix-back"),
        )}
        style={{ background: "radial-gradient(ellipse at 100% 0%, " + accent + "1c, transparent 60%), #101013" }}
        onWheel={(e) => {
          if (Math.abs(e.deltaY) < 18 || e.ctrlKey || Math.abs(e.deltaX) > Math.abs(e.deltaY) || canScroll(e.currentTarget, e.deltaY)) return;
          const now = performance.now();
          if (now >= blockedUntil.current) move(Math.sign(e.deltaY));
          blockedUntil.current = now + 480;
        }}
        onTouchStart={(e) => {
          startY.current =
            (e.target as HTMLElement).closest("input") || e.currentTarget.scrollHeight > e.currentTarget.clientHeight + 3
              ? null
              : e.touches[0].clientY;
        }}
        onTouchEnd={(e) => {
          if (startY.current !== null) {
            const dy = startY.current - e.changedTouches[0].clientY;
            if (Math.abs(dy) > 65) move(Math.sign(dy));
          }
          startY.current = null;
        }}
      >
        <div className="mx-auto flex min-h-full max-w-[710px] flex-col justify-center p-5 sm:p-8">
          <div
            className="mb-4 flex items-center gap-2 text-xs font-extrabold uppercase tracking-[.16em]"
            style={{ color: accent }}
            aria-live="polite"
          >
            <Sparkles size={16} />
            {title}
          </div>
          {item?.kind === "puzzle" && (
            <>
              <h2 className="text-2xl font-extrabold leading-tight tracking-tight sm:text-3xl">{item.prompt}</h2>
              <div className="my-8 flex flex-wrap justify-center gap-2 sm:gap-3">
                {item.art.map((letter, i) => (
                  <div
                    key={letter}
                    className={cx(
                      "grid size-12 place-items-center rounded-2xl border-b-4 border-black/25 text-2xl font-black text-black sm:size-16",
                      !calm && "animate-pop",
                    )}
                    style={{ background: colors[i % colors.length], animationDelay: calm ? undefined : i * 38 + "ms" }}
                  >
                    {letter}
                  </div>
                ))}
              </div>
              <div className="mb-3 text-center text-sm font-semibold text-dim">
                {item.art.length} {item.prompt.includes("code") ? "letters" : "people"}
              </div>
              <div className="grid grid-cols-1 @min-[430px]:grid-cols-3 gap-2 sm:gap-3">
                {item.options.map((n) => (
                  <button
                    key={n}
                    disabled={attempt.answer !== undefined}
                    onClick={() => {
                      update({ answer: n, revisit: n !== item.answer });
                      sound(n === item.answer ? "correct" : "select");
                    }}
                    className={cx(
                      "btn3d min-h-16 rounded-2xl border-2 px-1 py-3 text-xl font-extrabold tabular-nums",
                      attempt.answer === undefined
                        ? "border-line bg-card-2 hover:border-accent"
                        : n === item.answer
                          ? "border-good bg-good/15 text-good"
                          : n === attempt.answer
                            ? "border-flame bg-flame/10 text-flame"
                            : "border-line text-dim",
                    )}
                  >
                    {n}
                  </button>
                ))}
              </div>
              {attempt.answer !== undefined && (
                <div role="status" className={cx("mt-5 rounded-2xl bg-black/40 p-5", !calm && "animate-rise")}>
                  <strong className={attempt.revisit ? "text-flame" : "text-good"}>
                    {attempt.revisit ? "The answer is " + item.answer : "You got it!"}
                  </strong>
                  <p className="mt-1 leading-relaxed">{item.explanation}</p>
                </div>
              )}
            </>
          )}
          {item?.kind === "demo" && <Demo id={item.demo} />}
          {item?.kind === "diagram" && skill?.diagram?.length && <Frames frames={skill.diagram} />}
          {item?.kind === "recall" && skill && (
            <>
              <h2 className="text-3xl font-extrabold tracking-tight">{skill.name}</h2>
              {skill.gap ? (
                <Markdown text={skill.gap.prompt} className="my-5 text-lg" />
              ) : (
                <p className="my-5 text-lg text-dim">How would you explain this to a friend? Try giving an example before you peek.</p>
              )}
              {!attempt.revealed ? (
                <Button
                  size="lg"
                  variant="soft"
                  className="self-start"
                  onClick={() => {
                    update({ revealed: true });
                    sound("select");
                  }}
                >
                  <Eye size={18} />
                  Reveal {skill.gap ? "solution" : "note"}
                </Button>
              ) : (
                <>
                  <div className={cx("rounded-xl p-5", !calm && "animate-rise")} style={{ background: accent + "18" }}>
                    <Markdown text={skill.gap?.solution || skill.studyNote?.body || skill.summary} />
                    {skill.studyNote?.personal && (
                      <Markdown className="mt-3 border-t border-white/20 pt-3 italic" text={skill.studyNote.personal} />
                    )}
                  </div>
                  <div className="mt-5 flex flex-wrap gap-2">
                    <Button
                      variant={attempt.revisit === true ? "gold" : "soft"}
                      onClick={() => {
                        update({ revisit: true });
                        sound("select");
                      }}
                    >
                      Test me next
                    </Button>
                    <Button
                      variant={attempt.revisit === false ? "good" : "soft"}
                      onClick={() => {
                        update({ revisit: false });
                        sound("correct");
                      }}
                    >
                      <Check size={16} />I remembered
                    </Button>
                    <Button variant="ghost" onClick={() => useLesson.getState().startLesson(skill.id, goalId, "practice")}>
                      Teach me
                    </Button>
                  </div>
                </>
              )}
            </>
          )}
          {!item && (
            <>
              <h2 className="text-3xl font-extrabold tracking-tight">
                {!cards.length ? "Pick another topic" : revisit.length || misses.length ? "One more look?" : "That’s a wrap."}
              </h2>
              <p className="my-4 leading-relaxed text-dim">
                {attempted > 0 && attempted - misses.length + " of " + attempted + " puzzles right. "}
                {recall > 0 && recall - revisit.length + " of " + recall + " ideas remembered. "}Only graded lessons and tests affect your skill
                scores.
              </p>
              {misses.map((i) => (
                <button
                  key={i}
                  onClick={() => move(i - index)}
                  className="mb-2 rounded-xl border border-line p-3 text-left text-sm hover:bg-hover"
                >
                  Review puzzle {i + 1} →
                </button>
              ))}
              {revisit.map((id) => (
                <div key={id} className="mb-2 flex items-center justify-between gap-2 rounded-xl border border-line p-3">
                  {model.concepts[id]?.name}
                  <Button size="sm" onClick={() => useLesson.getState().startLesson(id, goalId, "practice")}>
                    Teach me
                  </Button>
                </div>
              ))}
              <div className="mt-5 flex flex-wrap gap-3">
                {!!revisit.length && (
                  <Button variant="accent" onClick={() => useLesson.getState().startTest(revisit, goalId)}>
                    <Target size={16} />
                    Test these skills
                  </Button>
                )}
                <Button onClick={restart}>
                  <RefreshCw size={16} />
                  New mix
                </Button>
                <Button variant="ghost" onClick={() => useStore.getState().setView("learn")}>
                  Done
                </Button>
              </div>
            </>
          )}
        </div>
      </div>
      <div className="flex items-center gap-3">
        <IconButton label="Previous card" disabled={index === 0} onClick={() => move(-1)}>
          <ArrowUp size={21} />
        </IconButton>
        <span className="flex-1 text-sm text-dim">Scroll, swipe or use ↑ ↓</span>
        {item && (
          <Button variant="primary" onClick={() => move(1)}>
            {index + 1 === cards.length ? "Finish round" : "Next"} <ArrowDown size={16} />
          </Button>
        )}
      </div>
    </>
  );
}
