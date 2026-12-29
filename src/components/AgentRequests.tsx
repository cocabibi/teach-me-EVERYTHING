import { useEffect, useState } from "react";
import { autoAction, labels, perform, type AgentRequest } from "@/lib/agent";
import { sendJson } from "@/lib/api";
import { useStore } from "@/lib/store";
import { Button, Modal } from "./ui";
import { sanitizeSvg } from "./Markdown";

function validate(r: AgentRequest) {
  if (!autoAction(r) && !Object.hasOwn(labels, r.action)) throw new Error("Unsupported request.");
  if (r.action !== "save_diagram") return;
  const frames = r.args.frames;
  if (!Array.isArray(frames) || frames.length < 2 || frames.length > 6) throw new Error("Provide two to six steps.");
  for (const f of frames) {
    if (
      !f ||
      typeof f.title !== "string" ||
      typeof f.text !== "string" ||
      typeof f.svg !== "string" ||
      f.svg.length > 24000 ||
      /<!|<\s*(script|style|foreignObject|image|animate|iframe|use|a\s)|\bon\w+\s*=|\bhref\s*=|url\(\s*[^#]/i.test(f.svg) ||
      !sanitizeSvg(f.svg)
    )
      throw new Error("Only self-contained static SVG drawings are accepted.");
  }
}

async function handle(r: AgentRequest, approve: boolean) {
  const finish = (body: object) => sendJson("/api/agent/finish", "POST", { id: r.id, ...body });
  try {
    if (!approve) {
      await finish({ error: "Declined in Teach Me." });
      return;
    }
    validate(r);
    await sendJson("/api/agent/claim", "POST", { id: r.id });
    const before = useStore.getState().data;
    const data = perform(r);
    if (useStore.getState().data !== before) {
      await useStore.getState().flush();
      if (useStore.getState().saveError) throw new Error("Teach Me couldn't save changes.");
    }
    await finish({ data });
  } catch (e) {
    await finish({ error: e instanceof Error ? e.message : "Request unavailable." }).catch(() => {});
  }
}

export function AgentRequests() {
  const [request, set] = useState<AgentRequest | null>(null);
  useEffect(() => {
    const stream = new EventSource("/api/agent/events");
    let timer: ReturnType<typeof setTimeout>;
    stream.onmessage = (event) => {
      clearTimeout(timer);
      const r = JSON.parse(event.data) as AgentRequest | null;
      if (!r) {
        set(null);
        return;
      }
      if (autoAction(r)) {
        void handle(r, true);
        return;
      }
      try {
        validate(r);
      } catch {
        void handle(r, false);
        return;
      }
      set(r);
      timer = setTimeout(() => set(null), Math.max(0, r.expires - Date.now()));
    };
    stream.onerror = () => set(null);
    return () => {
      stream.close();
      clearTimeout(timer);
    };
  }, []);
  if (!request) return null;
  const { frames, ...details } = request.args;
  const decide = (value: boolean) => {
    set(null);
    void handle(request, value);
  };
  return (
    <Modal
      open
      title="Assistant request"
      onClose={() => decide(false)}
      footer={
        <>
          <Button variant="ghost" onClick={() => decide(false)}>
            Decline
          </Button>
          <Button variant="primary" onClick={() => decide(true)}>
            Allow once
          </Button>
        </>
      }
    >
      <p className="text-sm text-dim">Requested by {request.client}</p>
      <h2 className="my-3 text-lg font-bold">{labels[request.action]}</h2>
      {Object.entries(details).map(([k, v]) => (
        <div className="mb-3 whitespace-pre-wrap break-words text-sm" key={k}>
          <strong className="mr-2 capitalize text-dim">{k}</strong>
          {String(v)}
        </div>
      ))}
      {request.action === "save_diagram" &&
        frames?.map((frame, i) => (
          <div key={i} className="mb-3 rounded-xl border border-line p-3">
            <img
              className="mx-auto max-h-48 w-full"
              alt={frame.title}
              src={"data:image/svg+xml;charset=utf-8," + encodeURIComponent(sanitizeSvg(frame.svg)!)}
            />
            <b>{frame.title}</b>
            <p className="text-sm text-dim">{frame.text}</p>
          </div>
        ))}
      <p className="mt-4 text-sm text-dim">Allow only if you asked for this action. This request expires after 45 seconds.</p>
    </Modal>
  );
}
