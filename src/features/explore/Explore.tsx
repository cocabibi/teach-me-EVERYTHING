import { useEffect, useRef, useState } from "react";
import { ArrowLeftRight, Shapes } from "lucide-react";
import type { Concept, DemoFrame } from "@shared/types";
import { askJson, errorText } from "@/lib/ai";
import { useStore } from "@/lib/store";
import { cx } from "@/lib/util";
import { Button, Modal, Segmented, inputCls } from "@/components/ui";
import { Markdown, sanitizeSvg } from "@/components/Markdown";
import { Plot } from "@/components/Plot";
import { MixView } from "../mix/MixView";
import { Handwriting } from "./Handwriting";
import { Cell } from "./Cell";

function Counting() {
  const [n, setN] = useState(4);
  const [roles, setRoles] = useState(true);
  const [pair, pick] = useState("AB");
  const people = "ABCDEF".slice(0, n).split("");
  const outcomes = people.flatMap((a) => people.filter((b) => (roles ? a !== b : a < b)).map((b) => a + b));
  const result = roles ? pair : pair.split("").sort().join("");
  return (
    <div>
      <h3 className="text-lg font-bold">Does the order matter?</h3>
      <p className="mb-4 mt-1 text-sm text-dim">
        Pick two players. Swap them, then switch from team roles to teammates. Watch the highlighted outcome.
      </p>
      <Segmented
        value={roles ? "roles" : "team"}
        onChange={(v) => setRoles(v === "roles")}
        options={[
          { value: "roles", label: "Captain & deputy" },
          { value: "team", label: "Two teammates" },
        ]}
      />
      <div className="my-5 flex items-center justify-center gap-6">
        {[0, 1].map((i) => (
          <div className={cx("text-center", i ? "order-3" : "order-1")} key={i}>
            <div
              className="mx-auto mb-2 grid h-14 w-14 place-items-center rounded-full text-2xl font-black text-black"
              style={{ background: ["#ffc955", "#8ce6cd", "#c6b5ff", "#ffadbe", "#ace1ff", "#f79962"][people.indexOf(pair[i])] }}
            >
              {pair[i]}
            </div>
            <div className="text-sm">{roles ? (i ? "Deputy" : "Captain") : "Teammate"}</div>
          </div>
        ))}
        <Button className="order-2" onClick={() => pick(pair[1] + pair[0])}>
          <ArrowLeftRight size={16} /> Swap
        </Button>
      </div>
      <label className="flex items-center gap-4 text-sm font-bold">
        {n} players
        <input
          aria-label="Players"
          className="min-w-0 flex-1"
          type="range"
          min="3"
          max="6"
          value={n}
          onChange={(e) => {
            setN(+e.target.value);
            pick("AB");
          }}
        />
      </label>
      <div className="my-4 grid grid-cols-5 gap-2 sm:grid-cols-6">
        {outcomes.map((o) => (
          <button
            key={o}
            onClick={() => pick(o)}
            aria-pressed={result === o}
            className={cx(
              "rounded-lg border py-1.5 font-mono text-sm font-bold",
              result === o ? "border-gold bg-gold text-black" : "border-line bg-card hover:bg-hover",
            )}
          >
            {o}
          </button>
        ))}
      </div>
      <div className="rounded-xl bg-accent/10 p-4 text-sm leading-relaxed" aria-live="polite">
        <strong className="text-base text-accent-2">
          {n}
          {roles ? "P" : "C"}2 = {n} × {n - 1}
          {roles ? "" : " ÷ 2"} = {outcomes.length} outcomes
        </strong>
        <p className="mt-1">
          {roles
            ? "There are " +
              n +
              " choices for captain, then " +
              (n - 1) +
              " left for deputy. Swapping " +
              pair[0] +
              " and " +
              pair[1] +
              " gives different people those jobs."
            : pair + " and " + pair[1] + pair[0] + " are the same team. Each team appears twice in the list of roles, so divide by 2."}
        </p>
      </div>
    </div>
  );
}

const demos = [
  { id: "count", name: "Counting pairs" },
  { id: "cell", name: "Animal cell" },
  { id: "curve", name: "Parabolas" },
];

export function relatedDemo(c: Concept) {
  const topic = c.name + " " + c.summary;
  if (/\b(permutations?|combinations?|factorials?|counting principle|order matters|arrangements?)\b/i.test(topic)) return "count";
  if (/\b(animal cells?|organelles?|mitochondri\w+|ribosomes?|cell membrane|eukaryot\w*|cell structure|golgi)\b/i.test(topic)) return "cell";
  if (/\b(quadratic\w*|parabol\w*|vertex form)\b/i.test(topic)) return "curve";
  return "";
}

export function Demo({ id }: { id: string }) {
  if (id === "count") return <Counting />;
  if (id === "cell") return <Cell />;
  if (id === "curve")
    return (
      <>
        <h3 className="text-lg font-bold">Move the turning point</h3>
        <p className="mt-1 text-sm text-dim">Try moving h from 0 to 3. Which way will the curve slide? Then make a negative.</p>
        <Plot
          source={JSON.stringify({
            x: [-8, 8],
            y: [-8, 8],
            fns: [{ expr: "a*(x-h)^2+k", label: "y = a(x − h)² + k", color: "#a594ff" }],
            params: [
              { name: "a", min: -3, max: 3, step: 0.25, value: 1 },
              { name: "h", min: -5, max: 5, step: 1, value: 0 },
              { name: "k", min: -5, max: 5, step: 1, value: 0 },
            ],
          })}
        />
        <p className="text-sm leading-relaxed">
          When x equals h, the squared part is zero. The turning point is at (h, k) for any nonzero a. A negative a turns the curve upside down.
          At a = 0 you get a flat line.
        </p>
      </>
    );
  return null;
}

export function Frames({ frames }: { frames: DemoFrame[] }) {
  const [i, setI] = useState(0);
  const frame = frames[i] ?? frames[0];
  const svg = sanitizeSvg(frame.svg);
  return (
    <div className="mt-3">
      {svg && (
        <img
          className="mx-auto max-h-80 w-full rounded-2xl bg-[#09090b]"
          src={"data:image/svg+xml;charset=utf-8," + encodeURIComponent(svg)}
          alt={frame.title}
        />
      )}
      <div className="my-3 flex flex-wrap gap-2">
        {frames.map((f, j) => (
          <Button key={j} size="sm" variant={j === i ? "accent" : "soft"} onClick={() => setI(j)}>
            {j + 1}. {f.title}
          </Button>
        ))}
      </div>
      <Markdown className="text-[15px]" text={frame.text} />
    </div>
  );
}

function Diagram({ concept, source }: { concept: Concept; source?: string }) {
  const [busy, loading] = useState(false);
  const [error, report] = useState("");
  const ref = useRef<AbortController | null>(null);
  useEffect(() => () => ref.current?.abort(), []);
  const frames = useStore((s) => s.data.model.concepts[concept.id]?.diagram);
  async function draw() {
    loading(true);
    report("");
    const ac = new AbortController();
    ref.current = ac;
    try {
      const data = await askJson<{ frames: DemoFrame[] }>({
        system:
          "Create a three-step illustrated explanation for a teenager. Return JSON only with a frames array. Each frame has title (2 words), text (plain English, explain what changes and why), svg (a full static SVG with xmlns and viewBox='0 0 600 320'). Show the same scene at three stages. Start with a real example, let them predict a change before step 2, then reveal and explain. Use accurate geometry, stable positions, large legible labels, simple paths, light text and gold, purple and mint accents against black. No code, styles, scripts, images, animation or external resources. Double-check the math and labels.",
        messages: [{ role: "user", content: [concept.name, concept.summary, source].filter(Boolean).join("\n") }],
        signal: ac.signal,
        validate: (v): v is { frames: DemoFrame[] } => {
          const f = (v as { frames?: DemoFrame[] })?.frames;
          return (
            Array.isArray(f) &&
            f.length === 3 &&
            f.every(
              (a) =>
                typeof a?.title === "string" &&
                typeof a.text === "string" &&
                typeof a.svg === "string" &&
                a.svg.length < 24000 &&
                !!sanitizeSvg(a.svg),
            )
          );
        },
      });
      if (ac.signal.aborted) return;
      useStore.getState().mutate(["model"], (d) => {
        const c = d.model.concepts[concept.id];
        if (c) {
          c.diagram = data.frames;
          c.updatedAt = Date.now();
        }
      });
    } catch (e) {
      if (!ac.signal.aborted) report(errorText(e));
    } finally {
      loading(false);
    }
  }
  return (
    <>
      {frames?.length ? (
        <Frames key={frames[0].svg} frames={frames} />
      ) : (
        <p className="my-3 text-dim">Build a picture you can step through at your own pace. It stays with this topic in Notes.</p>
      )}
      {error && (
        <p role="alert" className="my-2 text-bad">
          {error}
        </p>
      )}
      <Button size="sm" variant="outline" className="mt-3" disabled={busy} onClick={() => void draw()}>
        <Shapes size={15} />
        {busy ? "Drawing three steps…" : frames ? "Redraw diagram" : "Draw this topic"}
      </Button>
    </>
  );
}

export function ExploreButton({ concept, source }: { concept: Concept; source?: string }) {
  const [open, show] = useState(false);
  const id = relatedDemo(concept);
  return (
    <>
      <button className="inline-flex items-center gap-1.5 text-sm font-bold hover:underline" onClick={() => show(true)}>
        <Shapes size={16} /> Explore
      </button>
      <Modal open={open} onClose={() => show(false)} title={concept.name} wide>
        {id && (
          <div className="my-4 rounded-2xl border border-line bg-black/40 p-4">
            <Demo id={id} />
          </div>
        )}
        <Diagram concept={concept} source={source} />
      </Modal>
    </>
  );
}

export function ExploreView() {
  const [mode,setMode]=useState("mix");
  return <div className="flex h-full flex-col">
    <div className="flex justify-center pt-3">
      <Segmented value={mode} options={[{value:"mix",label:"Quick mix"},{value:"demos",label:"Demonstrations"},{value:"write",label:"Write"}]} className="justify-center max-[380px]:[&>button]:px-2" onChange={setMode}/>
    </div>
    <div className="min-h-0 flex-1">{mode==="mix"?<MixView/>:mode==="write"?<div className="h-full overflow-y-auto px-4 py-5"><Handwriting/></div>:<Demonstrations/>}</div>
  </div>
}
function Demonstrations() {
  const concepts = useStore((s) => s.data.model.concepts);
  const [active, set] = useState("count");
  const [q, search] = useState("");
  const matches = Object.values(concepts)
    .filter((c) => c.name.toLowerCase().includes(q.toLowerCase().trim()))
    .sort((a, b) => Number(!!b.diagram) - Number(!!a.diagram) || b.updatedAt - a.updatedAt);
  return (
    <div className="h-full overflow-y-auto glow-top">
      <div className="mx-auto max-w-[840px] px-5 py-7">
        <h1 className="text-3xl font-extrabold tracking-tight">Try it yourself</h1>
        <p className="mb-5 mt-1 text-dim">Change one thing and see what happens. No score or lesson order.</p>
        <Segmented value={active} options={demos.map((d) => ({ value: d.id, label: d.name }))} onChange={set} />
        <div className="my-5 rounded-3xl border border-line bg-card p-5 sm:p-7">
          <Demo id={active} />
        </div>
        {Object.keys(concepts).length > 0 && (
          <>
            <h2 className="mb-3 mt-8 text-xl font-bold">Explore your own topics</h2>
            <input
              className={inputCls}
              type="search"
              placeholder="Find a topic to illustrate"
              aria-label="Find a topic to illustrate"
              value={q}
              onChange={(e) => search(e.target.value)}
            />
            {matches.map((c) => (
              <div key={c.id} className="flex items-center justify-between gap-3 border-b border-line py-4">
                <span>
                  {c.name}
                  {!!c.diagram && <span className="ml-3 text-sm text-accent-2">Diagram saved</span>}
                </span>
                <ExploreButton concept={c} />
              </div>
            ))}
            {!matches.length && <p className="my-4 text-dim">No matching topics in your goals.</p>}
          </>
        )}
      </div>
    </div>
  );
}
