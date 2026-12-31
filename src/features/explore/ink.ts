import type HanziWriter from "hanzi-writer";

export const side = 480;
type EventPoint = { getPoint: () => { x: number; y: number }; preventDefault: () => void };
type Listener = (e: EventPoint) => void;

// Use one captured pointer per stroke. Canvas-local listeners disappear with the pad.
export function inkTarget(canvas: HTMLCanvasElement) {
  const ctx = canvas.getContext("2d")!;
  ctx.strokeStyle = "#184037";
  ctx.lineWidth = 10;
  ctx.lineCap = ctx.lineJoin = "round";
  let start: Listener = (e) => {
    const { x, y } = e.getPoint();
    ctx.beginPath();
    ctx.moveTo(x, y);
  };
  let move: Listener = (e) => {
    const { x, y } = e.getPoint();
    ctx.lineTo(x, y);
    ctx.stroke();
  };
  let end: () => void = () => {};
  let active: number | null = null;
  function point(e: PointerEvent) {
    const rect = canvas.getBoundingClientRect();
    return {
      getPoint: () => ({ x: ((e.clientX - rect.left) * side) / rect.width, y: ((e.clientY - rect.top) * side) / rect.height }),
      preventDefault: () => e.preventDefault(),
    };
  }
  canvas.onpointerdown = (e) => {
    if (active !== null || !e.isPrimary || e.button !== 0) return;
    active = e.pointerId;
    canvas.setPointerCapture(active);
    start(point(e));
  };
  canvas.onpointermove = (e) => {
    if (active === e.pointerId) move(point(e));
  };
  canvas.onpointerup =
    canvas.onpointercancel =
    canvas.onlostpointercapture =
      (e) => {
        if (active !== e.pointerId) return;
        active = null;
        if (e.type === "pointerup") move(point(e));
        end();
      };
  const target = {
    node: canvas,
    getContext: () => ctx,
    getBoundingClientRect: () => canvas.getBoundingClientRect(),
    addPointerStartListener: (fn: Listener) => {
      start = fn;
    },
    addPointerMoveListener: (fn: Listener) => {
      move = fn;
    },
    addPointerEndListener: (fn: () => void) => {
      end = fn;
    },
  };
  // Only the public input methods of the renderer are used at fixed resolution.
  return target as unknown as HanziWriter["target"];
}
