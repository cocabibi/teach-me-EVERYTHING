import { useEffect, useRef, useState } from "react";
import { Eye, EyeOff, Pencil, Pin, Search, Sparkles, StickyNote, Target } from "lucide-react";
import type { Concept, Goal } from "@shared/types";
import { useStore } from "@/lib/store";
import { askJson, errorText } from "@/lib/ai";
import { unitsFor } from "@/lib/learning";
import { cx } from "@/lib/util";
import { Button, Empty, Modal, inputCls } from "@/components/ui";
import { Markdown } from "@/components/Markdown";
import { Whiteboard } from "./Whiteboard";
import { recallDue } from "./recall";
import { Presentation } from "lucide-react";
import { ExploreButton } from "../explore/Explore";
import { useLesson } from "../lesson/state";

const papers = ["#ffeda9", "#c2e5fc", "#dbd1ff", "#bcefd8", "#ffcfc2"];

export function NotesView() {
  const { data, goalId, set, setView } = useStore();
  const goals = Object.values(data.model.goals)
    .filter((g) => !g.archived)
    .sort((a, b) => b.updatedAt - a.updatedAt);
  const goal = goals.find((g) => g.id === goalId) ?? goals[0];
  if (!goal)
    return (
      <Empty
        icon={<StickyNote size={42} />}
        title="Your notes board"
        body="Create a goal to get a board for each unit. Your tutor saves a short note after each lesson."
        action={<Button onClick={() => setView("learn")}>Go to Learn</Button>}
      />
    );
  return (
    <div className="h-full overflow-y-auto note-board">
      <div className="mx-auto max-w-[1250px] px-4 pb-20 sm:px-8">
        <div className="flex flex-wrap items-center justify-between gap-4 pb-5 pt-7">
          <div>
            <h1 className="text-3xl font-extrabold tracking-tight">Study notes</h1>
            <p className="mt-1 text-sm text-dim">Lessons save a note here. Cover the cards to test what you remember.</p>
          </div>
          <select
            className={cx(inputCls, "max-w-full truncate sm:max-w-80")}
            aria-label="Notes goal"
            value={goal.id}
            onChange={(e) => set({ goalId: e.target.value })}
          >
            {goals.map((g) => (
              <option key={g.id} value={g.id}>
                {g.title}
              </option>
            ))}
          </select>
        </div>
        <Board key={goal.id} goal={goal} />
      </div>
    </div>
  );
}

function Board({ goal }: { goal: Goal }) {
  const model = useStore((s) => s.data.model);
  const [board, openBoard] = useState<string | null>(null);
  const [query, search] = useState("");
  const [filter, select] = useState("All");
  const [unit, pick] = useState("");
  const [cover, hide] = useState(false);
  const [busy, setBusy] = useState<number | null>(null);
  const request = useRef<AbortController | null>(null);
  useEffect(() => () => request.current?.abort(), []);
  const units = unitsFor(goal, model);
  const topics = units.flatMap((u) => u.conceptIds.map((id) => model.concepts[id]).filter(Boolean));
  const due = topics.filter((c) => recallDue(c)).length;
  const groups = units
    .filter((u) => !unit || unit === String(u.index))
    .map((u) => ({
      ...u,
      cards: u.conceptIds
        .map((id) => model.concepts[id])
        .filter(
          (c) =>
            (filter === "All" || (filter === "Pinned" ? c.studyNote?.pinned : filter === "Mistakes" ? c.gap : c.studyNote?.body)) &&
            [u.title, c.name, c.summary, c.studyNote?.body, c.studyNote?.personal, c.gap?.prompt]
              .join(" ")
              .toLowerCase()
              .includes(query.toLowerCase().trim()),
        )
        .sort((a, b) => Number(!!b.studyNote?.pinned) - Number(!!a.studyNote?.pinned)),
    }))
    .filter((u) => u.cards.length);

  async function fill(index: number, cards: Concept[]) {
    const ac = new AbortController();
    request.current = ac;
    setBusy(index);
    try {
      const result = await askJson<{ notes: { id: string; body: string }[] }>({
        system:
          "Write in the language of each skill. Write one sticky note per skill for a teenager revising for a test. Use three short Markdown bullets per note. Explain when to use the idea, show one tiny worked example with actual numbers where appropriate and warn about a likely mistake. Check every calculation. Write math inside $ delimiters. Return JSON only with a notes array of objects with id and body strings. Preserve each id exactly.",
        messages: [
          { role: "user", content: JSON.stringify({ goal: goal.title, skills: cards.map(({ id, name, summary }) => ({ id, name, summary })) }) },
        ],
        signal: ac.signal,
      });
      if (
        !Array.isArray(result.notes) ||
        !cards.every((c) => result.notes.some((n) => n?.id === c.id && typeof n.body === "string" && n.body.trim()))
      )
        throw new Error("Some notes were missing. Try again.");
      useStore.getState().mutate(["model"], (d) => {
        for (const { id } of cards) {
          const c = d.model.concepts[id];
          if (!c || c.studyNote?.body) continue;
          c.studyNote = { ...c.studyNote, body: result.notes.find((n) => n.id === id)!.body };
          c.updatedAt = Date.now();
        }
      });
    } catch (e) {
      if (!ac.signal.aborted) useStore.getState().toast({ text: errorText(e), tone: "bad" });
    } finally {
      setBusy(null);
    }
  }

  return (
    <>
      {board && model.concepts[board] && <Whiteboard key={board} goal={goal} topic={model.concepts[board]} topics={topics} choose={openBoard} />}
      <div className="sticky top-0 z-10 flex flex-wrap items-center gap-2 border-y border-line-soft bg-black/95 py-3">
        <Button
          variant="primary"
          disabled={!groups.length}
          onClick={() => {
            const matches = groups.flatMap((g) => g.cards);
            const top =
              matches.find((c) => recallDue(c)) ??
              matches.find((c) => c.studyNote?.pinned) ??
              matches.find((c) => c.gap) ??
              matches.find((c) => c.whiteboard?.length || c.studyNote?.body) ??
              matches[0];
            if (top) openBoard(top.id);
          }}
        >
          <Presentation size={17} />
          Whiteboard{due ? " · " + due + " due" : ""}
        </Button>
        <label className="relative min-w-40 flex-1">
          <Search className="absolute left-3 top-3 text-dim" size={16} />
          <input
            type="search"
            aria-label="Search notes"
            placeholder="Search notes"
            className={cx(inputCls, "h-10 pl-10!")}
            value={query}
            onChange={(e) => search(e.target.value)}
          />
        </label>
        <select
          aria-label="Filter by unit"
          className="h-10 min-w-0 max-w-48 truncate rounded-xl border border-line bg-card px-3 text-sm"
          value={unit}
          onChange={(e) => pick(e.target.value)}
        >
          <option value="">All units</option>
          {units.map((u) => (
            <option key={u.index} value={u.index}>
              {u.index + 1}. {u.title}
            </option>
          ))}
        </select>
        <div className="flex flex-wrap gap-1">
          {["All", "Notes", "Pinned", "Mistakes"].map((f) => (
            <Button key={f} size="sm" aria-pressed={filter === f} variant={filter === f ? "accent" : "ghost"} onClick={() => select(f)}>
              {f}
            </Button>
          ))}
        </div>
        <Button onClick={() => hide(!cover)} aria-pressed={cover}>
          {cover ? <Eye size={16} /> : <EyeOff size={16} />}
          {cover ? "Show all" : "Cover all"}
        </Button>
      </div>
      {!groups.length && (
        <p className="py-12 text-center text-dim">
          {filter === "Mistakes" ? "No open mistakes match this view." : "No cards here yet. Try All or change the search."}
        </p>
      )}
      {groups.map((u) => {
        const missing = u.cards.filter((c) => !c.studyNote?.body).slice(0, 8);
        return (
          <section key={u.index} className="mt-9">
            <header className="mb-4 flex flex-wrap items-center gap-3">
              <span
                className="rounded-lg px-2 py-1 font-mono text-xs font-bold text-black"
                style={{ background: papers[u.index % papers.length] }}
              >
                UNIT {String(u.index + 1).padStart(2, "0")}
              </span>
              <h2 className="mr-auto text-xl font-bold tracking-tight">{u.title}</h2>
              {!!missing.length && (
                <Button variant="soft" size="sm" disabled={busy !== null} onClick={() => void fill(u.index, missing)}>
                  <Sparkles size={15} />
                  {busy === u.index ? "Writing…" : "Write missing notes (" + missing.length + ")"}
                </Button>
              )}
              <Button
                size="sm"
                variant="outline"
                onClick={() =>
                  useLesson.getState().startTest(
                    u.cards.map((c) => c.id),
                    goal.id,
                  )
                }
              >
                <Target size={15} />
                Test me
              </Button>
            </header>
            <div className="grid items-start gap-5 [grid-template-columns:repeat(auto-fill,minmax(min(100%,275px),1fr))]">
              {u.cards.map((c, i) => (
                <Note
                  showBoard={() => openBoard(c.id)}
                  key={c.id + cover}
                  c={c}
                  color={papers[(u.index + i) % papers.length]}
                  cover={cover}
                  goal={goal}
                />
              ))}
            </div>
          </section>
        );
      })}
    </>
  );
}

function Note({ c, color, cover, goal, showBoard }: { showBoard: () => void; c: Concept; color: string; cover: boolean; goal: Goal }) {
  const [hidden, setHidden] = useState(cover);
  const [editing, edit] = useState(false);
  const [draft, setDraft] = useState("");
  const note = c.studyNote;
  const update = (change: Partial<NonNullable<Concept["studyNote"]>>) =>
    useStore.getState().mutate(["model"], (d) => {
      const skill = d.model.concepts[c.id];
      if (!skill) return;
      skill.studyNote = { body: "", ...skill.studyNote, ...change };
      skill.updatedAt = Date.now();
    });
  return (
    <article className="paper-note flex min-h-56 min-w-0 flex-col rounded-md p-5" style={{ background: color }}>
      <div className="mb-3 flex items-start gap-2">
        <h3 className="min-w-0 flex-1 text-lg font-extrabold leading-tight tracking-tight">{c.name}</h3>
        <button className="rounded p-1 hover:bg-black/10" title="Open whiteboard" aria-label={"Whiteboard for " + c.name} onClick={showBoard}>
          <Presentation size={17} />
        </button>
        <button
          aria-label={(note?.pinned ? "Unpin " : "Pin ") + c.name}
          onClick={() => update({ pinned: !note?.pinned })}
          className="rounded p-1 hover:bg-black/10"
        >
          <Pin size={17} fill={note?.pinned ? "currentColor" : "none"} />
        </button>
        <button
          aria-label={"Edit reminder for " + c.name}
          onClick={() => {
            setDraft(note?.personal ?? "");
            edit(true);
          }}
          className="rounded p-1 hover:bg-black/10"
        >
          <Pencil size={16} />
        </button>
      </div>
      {hidden ? (
        <button
          className="my-auto rounded-md border border-dashed border-black/30 py-6 font-bold hover:bg-black/5"
          onClick={() => setHidden(false)}
        >
          Reveal note
        </button>
      ) : (
        <>
          {!note?.body && <span className="mb-1 text-[11px] font-bold uppercase tracking-wider opacity-70">Topic outline</span>}
          <Markdown text={note?.body || c.summary} className="text-[15px] leading-relaxed" />
          {note?.personal && <Markdown className="mt-4 border-l-2 border-black/40 pl-3 text-sm italic" text={note.personal} />}
          {!!c.taught?.length && (
            <details className="mt-3 rounded-lg bg-white/40 p-3 text-sm">
              <summary className="cursor-pointer font-bold">Past explanations</summary>
              {c.taught
                .slice()
                .reverse()
                .map((t) => (
                  <div key={t.key} className="mt-3">
                    <strong>{t.title || new Date(t.at).toLocaleDateString()}</strong>
                    <Markdown text={t.body} />
                  </div>
                ))}
            </details>
          )}
          {c.gap && (
            <details className="mt-4 rounded-lg bg-white/40 p-3 text-sm">
              <summary className="cursor-pointer font-bold">Missed question · {c.gap.streak}/2 fixed</summary>
              <Markdown className="my-2" text={c.gap.prompt} />
              <p className="mb-2">You wrote {c.gap.answer}</p>
              <Markdown text={c.gap.solution} />
            </details>
          )}
        </>
      )}
      <div className="mt-auto flex flex-wrap items-center gap-2 pt-5 text-[13px] font-bold">
        {!hidden && (
          <button onClick={() => setHidden(true)} className="hover:underline">
            Cover
          </button>
        )}
        <ExploreButton concept={c} />
        <button className="ml-auto hover:underline" onClick={() => useLesson.getState().startLesson(c.id, goal.id)}>
          Teach me
        </button>
        <button
          className="rounded-lg border border-black/25 px-2 py-1 hover:bg-black/10"
          onClick={() => useLesson.getState().startTest([c.id], goal.id)}
        >
          Test me
        </button>
      </div>
      <Modal
        open={editing}
        onClose={() => edit(false)}
        title="My reminder"
        footer={
          <Button
            variant="primary"
            onClick={() => {
              update({ personal: draft.trim() });
              edit(false);
            }}
          >
            Save reminder
          </Button>
        }
      >
        <p className="mb-3 text-dim">This stays on the card when the lesson updates your notes.</p>
        <textarea
          aria-label="My reminder"
          className={cx(inputCls, "min-h-36")}
          value={draft}
          onChange={(e) => setDraft(e.target.value)}
          maxLength={1200}
        />
      </Modal>
    </article>
  );
}
