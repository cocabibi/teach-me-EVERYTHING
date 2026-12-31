import { useState } from "react";
import { BookOpen, RotateCcw, Shapes, StickyNote, Settings, Calculator } from "lucide-react";
import { useStore } from "@/lib/store";
import { sessionToken, setToken } from "@/lib/portable";
import { addSample, sample } from "@/lib/starter";
import { Button, inputCls } from "./ui";

export function PhoneNav() {
  const { setView, view, set, calcOpen } = useStore();
  const tabs = [
    ["learn", "Learn", BookOpen],
    ["review", "Review", RotateCcw],
    ["explore", "Explore", Shapes],
    ["notes", "Notes", StickyNote],
    ["settings", "Settings", Settings],
  ] as const;
  return (
    <nav className="flex shrink-0 border-b border-line py-1">
      {tabs.map(([id, label, Icon]) => (
        <button
          key={id}
          className={
            "flex min-w-0 flex-1 flex-col items-center gap-1 py-2 text-[11px] font-bold " + (view === id ? "text-accent-2" : "text-dim")
          }
          aria-current={view === id ? "page" : undefined}
          onClick={() => {
            set({ calcOpen: false });
            setView(id);
          }}
        >
          <Icon size={19} />
          {label}
        </button>
      ))}
      <button
        aria-label="Calculator"
        className="flex flex-1 flex-col items-center gap-1 py-2 text-[11px] text-dim"
        onClick={() => set({ calcOpen: !calcOpen })}
      >
        <Calculator size={19} />
        Calc
      </button>
    </nav>
  );
}

export function PhoneSettings({ inside = false }: { inside?: boolean } = {}) {
  const { data, set, setView, mutate } = useStore();
  const s = data.settings.settings;
  const [url, changeUrl] = useState(s.provider.baseUrl);
  const [model, changeModel] = useState(s.provider.model);
  const [token, changeToken] = useState(sessionToken);
  const [status, say] = useState("");
  function save() {
    try {
      const parsed = new URL(url.trim());
      if (parsed.protocol !== "https:" || parsed.username || parsed.password || parsed.search || parsed.hash || !model.trim()) throw Error();
      setToken(token.trim());
      mutate(["settings"], (d) => {
        d.settings.settings.provider = { id: "gateway", label: "Personal AI endpoint", baseUrl: parsed.href, apiKey: "", model: model.trim() };
      });
      say("Saved. Open Learn and tap the goal title to add a new goal.");
    } catch {
      say("Enter an HTTPS endpoint without credentials or query parameters, and its model name.");
    }
  }
  return (
    <div className="h-full overflow-y-auto">
      <div className="mx-auto max-w-xl space-y-4 p-5 pb-20">
        <h1 className="text-2xl font-bold">Settings</h1>
        <p className="text-sm text-dim">
          Your notes and progress live on this device. The counting course, tests, whiteboards and built-in demos work offline.
        </p>
        {!inside && (
          <div className="flex flex-wrap gap-2">
            <Button
              onClick={() => {
                mutate(["model"], (d) => addSample(d.model));
                set({ goalId: sample });
                setView("learn");
              }}
            >
              Counting course
            </Button>
            <Button onClick={() => setView("progress")}>Progress</Button>
            <Button onClick={() => setView("chat")}>Chat</Button>
          </div>
        )}
        <label className="flex items-center gap-3">
          <input
            type="checkbox"
            checked={s.autoLog !== false}
            onChange={(e) =>
              mutate(["settings"], (d) => {
                d.settings.settings.autoLog = e.target.checked;
              })
            }
          />
          Automatic study history
        </label>
        <h2 className="border-t border-line pt-4 text-xl font-bold">Connect an AI tutor</h2>
        <p className="text-sm text-dim">
          Optional. Use a trusted OpenAI-compatible HTTPS gateway that accepts browser requests. AI lessons and chat send relevant study text
          there. Desktop sign-ins stay on your computer.
        </p>
        <label className="block">
          Base URL
          <input
            className={inputCls}
            type="url"
            autoCapitalize="off"
            placeholder="https://your-server.example/v1"
            value={url}
            onChange={(e) => {
              changeUrl(e.target.value);
              changeToken("");
              say("");
            }}
          />
        </label>
        <label className="block">
          Model
          <input className={inputCls} autoCapitalize="off" value={model} onChange={(e) => changeModel(e.target.value)} />
        </label>
        <label className="block">
          Optional session token
          <input className={inputCls} autoComplete="off" type="password" value={token} onChange={(e) => changeToken(e.target.value)} />
        </label>
        <p className="text-sm text-dim">Use a short-lived token. It clears on reload. Never enter your account password.</p>
        <Button variant="accent" onClick={save}>
          Save connection
        </Button>
        {s.provider.baseUrl && (
          <Button
            className="ml-2"
            onClick={() => {
              setToken("");
              changeToken("");
              changeUrl("");
              changeModel("");
              mutate(["settings"], (d) => {
                d.settings.settings.provider.baseUrl = "";
                d.settings.settings.provider.model = "";
              });
              say("Disconnected.");
            }}
          >
            Disconnect
          </Button>
        )}
        <p role="status">{status}</p>
      </div>
    </div>
  );
}
