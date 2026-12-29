import { useState } from "react";
import type { Concept, Goal, StartingPoint } from "@shared/types";
import { useStore } from "@/lib/store";
import { Button, Modal, inputCls } from "@/components/ui";
import { foundations } from "@/lib/adaptation";

export function StartingPointDialog({ goal, next, close }: { goal: Goal; next?: Concept | null; close: () => void }) {
  const model = useStore((s) => s.data.model);
  const [p, set] = useState<StartingPoint>(goal.startingPoint ?? {});
  const basics = foundations(model, next ?? undefined).filter((c) => c.status !== "mastered" || c.gap);
  const save = (value?: StartingPoint) => {
    useStore.getState().mutate(["model"], (d) => {
      const g = d.model.goals[goal.id];
      g.startingPoint = value;
      g.updatedAt = Date.now();
    });
    close();
  };
  const select = (key: keyof StartingPoint, label: string, options: string[][]) => (
    <label className="block text-sm font-semibold">
      {label}
      <select
        className={inputCls + " mt-1 w-full min-w-0 truncate"}
        value={p[key] ?? ""}
        onChange={(e) => set({ ...p, [key]: e.target.value || undefined })}
      >
        <option value="">No preference</option>
        {options.map(([value, text]) => (
          <option key={value} value={value}>
            {text}
          </option>
        ))}
      </select>
    </label>
  );
  return (
    <Modal
      open
      onClose={close}
      title="My starting point"
      footer={
        <>
          {goal.startingPoint && (
            <Button variant="ghost" onClick={() => save()}>
              Reset
            </Button>
          )}
          <Button variant="primary" onClick={() => save(p)}>
            Save for this goal
          </Button>
        </>
      }
    >
      <div className="space-y-4">
        <p className="text-sm text-dim">
          All optional. These answers shape lessons and tutor replies for {goal.title}. They don’t change your scores.
        </p>
        {select("experience", "How much have you done before?", [
          ["new", "This is new to me"],
          ["some", "I’ve tried a few questions"],
          ["ok", "I know the basics"],
          ["strong", "I’m ready for exam practice"],
        ])}
        {select("instruction", "How are you learning it?", [
          ["alone", "On my own"],
          ["class", "In class"],
          ["tutor", "With a tutor"],
        ])}
        {select("language", "What age group should the explanations suit?", [
          ["middle", "Middle school"],
          ["high", "High school"],
          ["adult", "Adult"],
        ])}
        {basics.length > 0 &&
          select(
            "revisit",
            "Before " + next?.name + ", what should we go over?",
            basics.map((c) => [c.id, c.name]),
          )}
        <label className="block text-sm font-semibold">
          What can you do already, and where do you get stuck?
          <textarea
            className={inputCls + " mt-1 min-h-20 resize-y"}
            maxLength={350}
            value={p.focus ?? ""}
            placeholder="I know factorials. I get stuck deciding if order matters."
            onChange={(e) => set({ ...p, focus: e.target.value })}
          />
        </label>
        <p className="text-xs text-dim">Saved with your goal and used by your selected AI model. Leave out identifying details.</p>
      </div>
    </Modal>
  );
}
