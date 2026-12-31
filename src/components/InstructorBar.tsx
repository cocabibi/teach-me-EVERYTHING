import { useState } from "react";
import { ArrowUp, MessageCircle } from "lucide-react";
import { useStore } from "@/lib/store";
import { newSession, send, useLive } from "@/lib/chat";
import { IconButton } from "./ui";

export function InstructorBar({ onAsk }: { onAsk?: (text: string) => void }) {
  const [text, setText] = useState("");

  const name = useStore((s) => s.data.settings.settings.companion.name);
  function ask() {
    const q = text.trim();
    if (onAsk) onAsk(q);
    else {
      const s = useStore.getState();
      const mix = document.querySelector<HTMLElement>("[data-mix-goal]");
      const goalId = mix?.dataset.mixGoal ?? s.goalId;
      const goal = goalId ? s.data.model.goals[goalId] : undefined;
      const session = Object.values(s.data.sessions.sessions)
        .filter((x) => x.goalId === goal?.id && x.mode === "chat" && x.instructor && !useLive.getState().live[x.id])
        .sort((a, b) => b.updatedAt - a.updatedAt)[0];
      const id = session?.id ?? newSession({ goalId: goal?.id, title: goal?.title ?? "Ask " + name });
      if (!session)
        s.mutate(["sessions"], (d) => {
          d.sessions.sessions[id].instructor = true;
        });
      s.set({ chatId: id });
      s.setView("chat");
      if (q) void send(id, q, [], { shown: mix?.innerText.slice(0, 1800) });
    }
    setText("");
  }
  return (
    <div className="shrink-0 bg-black px-4 pb-4 pt-2" data-instructor>
      <form
        onSubmit={(e) => {
          e.preventDefault();
          ask();
        }}
        className="mx-auto flex w-full max-w-[760px] items-center gap-2 rounded-2xl border border-line bg-card-2 px-2 py-1.5 focus-within:border-accent"
      >
        <IconButton type="button" label={"Ask " + name} onClick={ask}>
          <MessageCircle size={20} />
        </IconButton>
        <input
          aria-label="Ask your instructor" dir="auto"
          placeholder={"Ask " + name + (onAsk ? " about this step…" : " anything…")}
          className="h-10 min-w-0 flex-1 bg-transparent outline-none placeholder:text-dim"
          value={text}
          onChange={(e) => setText(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "Enter") e.stopPropagation();
          }}
        />
        <IconButton type="submit" label="Send question" className="bg-accent text-white! hover:bg-accent/80!" disabled={!text.trim()}>
          <ArrowUp size={19} />
        </IconButton>
      </form>
    </div>
  );
}
