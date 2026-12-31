import { useCallback, useEffect, useRef, useState } from "react";
import { ArrowRight, Eye, Pencil, Pin, Sparkles } from "lucide-react";
import { Handwriting } from "../explore/Handwriting";
import { Pronounce } from "@/components/Pronounce";
import type { BoardLine, Concept, Goal } from "@shared/types";
import { Button, Modal, inputCls } from "@/components/ui";
import { cx } from "@/lib/util";
import { useStore } from "@/lib/store";
import { askJson, errorText } from "@/lib/ai";
import { boardLines, drillProgress, keyboardLine, recallDue, recordRecall, signature, typeable } from "./recall";

type Props = { goal: Goal; topic: Concept; topics: Concept[]; choose: (id: string | null) => void };
export function Whiteboard({ goal, topic, topics, choose }: Props) {
  const close = useCallback(() => choose(null), [choose]);
  const [phase, setPhase] = useState<"board" | "edit" | "practice" | "write">("board");
  const [draft, change] = useState<BoardLine[]>([]);
  const [busy, wait] = useState(false);
  const [error, report] = useState("");
  const abort = useRef<AbortController | null>(null);
  useEffect(() => () => abort.current?.abort(), []);
  const lines = boardLines(topic);
  const phrase = lines.map(l=>l.text).join(" ") || topic.name;
  const pinned = topic.studyNote?.pinned;
  const update = (fn: (c: Concept) => void) =>
    useStore.getState().mutate(["model"], (d) => {
      const c = d.model.concepts[topic.id];
      if (!c) return;
      fn(c);
      c.updatedAt = Date.now();
    });
  const edit = (rows: BoardLine[]) => {
    change(rows.length ? rows : [{ cue: "", text: "" }]);
    setPhase("edit");
    report("");
  };
  function save() {
    const cleaned = draft.map(({ text, cue }) => ({ text: keyboardLine(text), cue: cue.trim() }));
    if (!cleaned.every((l) => typeable(l.text) && l.cue.length <= 100)) {
      report("Write one short line per idea, up to 180 characters. Use keyboard math like 3/4.");
      return;
    }
    update((c) => {
      c.whiteboard = cleaned;
    });
    setPhase("board");
    report("");
  }
  async function generate() {
    const ac = new AbortController();
    abort.current = ac;
    wait(true);
    report("");
    try {
      const result = await askJson<{ lines: BoardLine[] }>({
        system:
          "Write a memory whiteboard for a single topic using the supplied lesson as data. Stay in the source language and script. When learning a foreign language, put only the target phrase in text and its meaning or a situation in cue. Give 2 to 4 short cue and answer pairs covering the most important rule, a tiny application and a common trap. Each cue must prompt recall without giving away the answer. Each text is one short line to type from memory, ideally under 80 characters. Use simple keyboard notation like 2^3 or 1/2. No Markdown, LaTeX, or unsupported claims. Check any calculation. Return JSON only with a lines array of objects with cue and text strings.",
        messages: [
          {
            role: "user",
            content: JSON.stringify({
              goal: goal.title,
              topic: topic.name,
              outline: topic.summary,
              notes: topic.studyNote?.body,
              examples: topic.taught?.slice(-2).map((t) => t.body.slice(0, 900)),
              correction: topic.gap?.solution,
            }),
          },
        ],
        signal: ac.signal,
      });
      if (ac.signal.aborted) return;
      if (
        !Array.isArray(result.lines) ||
        !result.lines.length ||
        result.lines.length > 4 ||
        !result.lines.every(
          (l) =>
            typeof l?.cue === "string" && l.cue.trim() && l.cue.length <= 100 && typeof l.text === "string" && typeable(keyboardLine(l.text)),
        )
      )
        throw Error("I couldn't make short, typeable lines. Try again or edit this board.");
      edit(result.lines.map((l) => ({ cue: l.cue, text: keyboardLine(l.text) })));
    } catch (e) {
      if (!ac.signal.aborted) report(errorText(e));
    } finally {
      wait(false);
    }
  }
  const due = topics.filter((c) => recallDue(c));
  const next = due.find((c) => c.id !== topic.id);
  const review = topic.recall?.signature === signature(lines) ? topic.recall : null;
  return (
    <Modal wide open title="Whiteboard" onClose={close}>
      {phase === "write" ? <Handwriting initial={phrase} back={()=>setPhase("board")} /> : phase === "practice" ? (
        <Practice
          topic={topic}
          lines={lines}
          onDone={(rows, solo) => update((c) => recordRecall(c, rows, solo))}
          back={() => setPhase("board")}
          next={next ? () => choose(next.id) : undefined}
        />
      ) : phase === "edit" ? (
        <div className="space-y-4">
          <p className="text-sm text-dim">Check each line before you save. Your original lesson notes stay on their card.</p>
          {draft.map((l, i) => (
            <div key={i} className="space-y-2 rounded-xl border border-line p-3">
              <div className="flex items-center gap-2">
                <input
                  dir="auto"
                  aria-label={"Cue " + (i + 1)}
                  placeholder="What should you remember?"
                  className={inputCls + " min-w-0 flex-1"}
                  maxLength={100}
                  value={l.cue}
                  onChange={(e) => change(draft.map((x, j) => (i === j ? { ...x, cue: e.target.value } : x)))}
                />
                {draft.length > 1 && (
                  <Button size="sm" variant="ghost" onClick={() => change(draft.filter((_, j) => j !== i))}>
                    Remove
                  </Button>
                )}
              </div>
              <textarea
                dir="auto"
                className={inputCls + " min-h-16"}
                aria-label={"Line " + (i + 1)}
                placeholder="One key idea to type"
                maxLength={180}
                value={l.text}
                onChange={(e) => change(draft.map((x, j) => (i === j ? { ...x, text: e.target.value } : x)))}
              />
            </div>
          ))}
          <div className="flex flex-wrap items-center gap-2">
            {draft.length < 4 && <Button onClick={() => change([...draft, { cue: "", text: "" }])}>Add line</Button>}
            <Button
              className="ml-auto"
              variant="ghost"
              onClick={() => {
                setPhase("board");
                report("");
              }}
            >
              Cancel
            </Button>
            <Button variant="primary" onClick={save}>
              Save board
            </Button>
          </div>
        </div>
      ) : (
        <>
          <div className="mb-4 flex items-center gap-2">
            <select
              dir="auto"
              aria-label="Whiteboard topic"
              className={inputCls + " min-w-0 flex-1 truncate"}
              value={topic.id}
              onChange={(e) => choose(e.target.value)}
            >
              {[...topics]
                .sort((a, b) => Number(recallDue(b)) - Number(recallDue(a)) || Number(!!b.studyNote?.pinned) - Number(!!a.studyNote?.pinned))
                .map((c) => (
                  <option key={c.id} value={c.id}>
                    {recallDue(c) ? "Due · " : c.studyNote?.pinned ? "★ " : ""}
                    {c.name}
                  </option>
                ))}
            </select>
            <Button
              aria-pressed={!!pinned}
              onClick={() =>
                update((c) => {
                  c.studyNote = { body: "", ...c.studyNote, pinned: !pinned };
                })
              }
            >
              <Pin size={15} fill={pinned ? "currentColor" : "none"} />
              {pinned ? "Pinned" : "Pin"}
            </Button>
          </div>
          <div className="rounded-2xl bg-[#f7f7f2] px-5 py-2 text-[#182723] sm:px-7">
            {lines.map(({ cue, text }, i) => (
              <div key={i} className="border-b border-[#d8dfdc] py-4 last:border-none">
                <div className="flex items-baseline gap-2 text-sm font-semibold text-[#296854]">
                  <span className="tabular-nums">{String(i + 1).padStart(2, "0")}</span>
                  <span dir="auto" className="min-w-0 break-words">
                    {cue || "Key idea"}
                  </span>
                </div>
                <p dir="auto" className="mt-1 break-words text-xl font-semibold leading-snug">
                  {text}
                </p>
                <Pronounce text={text}/>
              </div>
            ))}
            {!lines.length && <p className="py-6">Write the main idea in your words, or ask the tutor for a short version.</p>}
          </div>
          <div className="mt-4 flex flex-wrap items-center gap-2">
            <Button variant="ghost" disabled={busy} onClick={() => edit(lines)}>
              <Pencil size={15} />
              Edit
            </Button>
            {/\p{Script=Han}/u.test(phrase) && <Button disabled={busy} onClick={()=>setPhase("write")}>Handwrite</Button>}
            <Button disabled={busy} onClick={() => void generate()}>
              <Sparkles size={15} />
              {busy ? "Writing…" : "Ask AI to write"}
            </Button>
            <Button
              className="ml-auto"
              variant="accent"
              disabled={!lines.length || busy}
              onClick={() => {
                report("");
                setPhase("practice");
              }}
            >
              Type to remember <ArrowRight size={16} />
            </Button>
          </div>
          {review && (
            <p className="mt-3 text-sm text-dim">
              {recallDue(topic) ? "Ready for another round." : "Next review · " + new Date(review.due).toLocaleString()}
            </p>
          )}
          {topic.whiteboard && (
            <button className="mt-3 text-sm text-dim hover:underline" onClick={() => edit(boardLines({ ...topic, whiteboard: undefined }))}>
              Preview current lesson notes
            </button>
          )}
        </>
      )}
      {error && (
        <p role="alert" className="mt-3 text-sm text-bad">
          {error}
        </p>
      )}
    </Modal>
  );
}

function Practice({
  topic,
  lines,
  onDone,
  back,
  next,
}: {
  topic: Concept;
  lines: BoardLine[];
  onDone: (lines: BoardLine[], solo: boolean) => void;
  back: () => void;
  next?: () => void;
}) {
  const [rows] = useState(lines);
  const [index, move] = useState(0);
  const [recall, hide] = useState(false);
  const [revealed, reveal] = useState(false);
  const [helped, help] = useState(0);
  const [typed, type] = useState("");
  const [composing, compose] = useState(false);
  const [retry, check] = useState(false);
  const field = useRef<HTMLTextAreaElement>(null);
  const row = rows[index];
  const guided = !recall || revealed;
  useEffect(() => {
    field.current?.focus();
  }, [index, recall]);
  const advance = (i: number) => {
    type("");
    move(i);
    reveal(false);
    check(false);
    compose(false);
  };
  const restart = () => {
    advance(0);
    hide(true);
    help(0);
  };
  if (!row)
    return (
      <div className="space-y-4 py-4">
        <p className="text-sm text-dim" dir="auto">
          {topic.name}
        </p>
        <h2 className="text-2xl font-bold">
          {rows.length - helped} of {rows.length} lines recalled without a hint
        </h2>
        <p className="text-dim">
          {helped ? "You can try again now. We’ll bring this board back in 10 minutes." : "Come back later to see what stuck."} This tracks
          recall separately from your test scores.
        </p>
        <div className="flex flex-wrap gap-2">
          <Button onClick={back}>Back to board</Button>
          <Button onClick={restart}>Recall again</Button>
          {next && (
            <Button variant="accent" onClick={next}>
              Next due board
            </Button>
          )}
        </div>
      </div>
    );
  const progress = drillProgress(row.text, typed);
  function submit() {
    if (composing) return;
    if (!progress.correct) {
      check(true);
      field.current?.focus();
      return;
    }
    if (index + 1 < rows.length) advance(index + 1);
    else if (!recall) restart();
    else {
      onDone(rows, helped === 0);
      advance(rows.length);
    }
  }
  const showGuide = () => {
    if (revealed) return;
    reveal(true);
    help((n) => n + 1);
    check(false);
    field.current?.focus();
  };
  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2 text-sm font-bold text-dim">
        <span className="min-w-0 truncate" dir="auto">
          {topic.name}
        </span>
        <span>
          {recall ? "From memory" : "Follow the guide"} · {index + 1} / {rows.length}
        </span>
      </div>
      <div className="rounded-2xl bg-[#f7f7f2] p-5 text-[#182723] sm:p-7" onClick={() => field.current?.focus()}>
        <p className="mb-3 break-words font-bold text-[#296854]" dir="auto">
          {row.cue || "Key idea"}
        </p>
        {guided ? (
          <p data-guide dir="auto" className="whitespace-pre-wrap break-words text-2xl font-semibold leading-relaxed">
            <span className="text-[#115945]">{row.text.slice(0, progress.end)}</span>
            <span className="text-[#828988]">{row.text.slice(progress.end)}</span>
          </p>
        ) : (
          <p className="text-lg font-medium">Can you type the same line without looking?</p>
        )}
      </div>
      {guided && <Pronounce text={row.text}/>}
      <textarea
        dir="auto"
        ref={field}
        maxLength={360}
        autoComplete="off"
        autoCorrect="off"
        autoCapitalize="off"
        spellCheck={false}
        className={cx(inputCls, "min-h-28 resize-y text-lg", !composing && guided && progress.mismatch && "border-bad!")}
        aria-label="Type the line"
        aria-describedby="typing-feedback"
        placeholder="Start typing…"
        value={typed}
        onCompositionStart={() => compose(true)}
        onCompositionEnd={() => compose(false)}
        onChange={(e) => {
          type(e.target.value);
          check(false);
        }}
        onKeyDown={(e) => {
          if (e.key === "Enter" && !e.nativeEvent.isComposing && !composing && e.keyCode !== 229) {
            e.preventDefault();
            submit();
          }
        }}
      />
      <p id="typing-feedback" role="status" className="text-sm text-dim">
        {composing
          ? "Finish composing the character."
          : progress.correct
            ? "Matched. Press Enter to continue."
            : guided && progress.mismatch
              ? "Check the first grey character. You can fix a typo with Backspace."
              : retry
                ? "The wording is different. Try again or show the line."
                : guided
                  ? "Type the grey words. Spacing and capitalization are flexible."
                  : "Try the original wording. This checks recall of the line."}
      </p>
      <div className="flex flex-wrap items-center gap-2">
        <Button variant="ghost" onClick={back}>
          Back to board
        </Button>
        {!recall ? (
          <Button onClick={restart}>Skip to recall</Button>
        ) : (
          !revealed && (
            <Button onClick={showGuide}>
              <Eye size={16} />
              Show line
            </Button>
          )
        )}
        <Button className="ml-auto" variant="accent" disabled={!typed.trim() || composing} onClick={submit}>
          {!progress.correct ? "Check line" : index + 1 < rows.length ? "Next line" : recall ? "Finish" : "Try from memory"}
        </Button>
      </div>
    </div>
  );
}
