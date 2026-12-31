import { expect, it, vi } from "vitest";
import { emptyState } from "../shared/defaults";

const { ask } = vi.hoisted(() => ({ ask: vi.fn() }));
vi.mock("../src/lib/ai", () => ({ ask, prompt: () => "mapper" }));
vi.mock("../src/lib/store", () => ({ useStore: { getState: () => store } }));
vi.mock("../src/lib/util", () => ({ uid: () => "goal" }));
const data = emptyState();
const store = { data, mutate: (_: string[], fn: (d: typeof data) => void) => fn(data) };

it("keeps a long multiline goal through the initial map, storage and subsequent mapping", async () => {
  const {createGoal,continueMapping} = await import("../src/lib/goals");
  const request = "学习数学\n".repeat(2500) + "Include my final topic too.";
  const batch = (id: string, remaining: string[]) => ({
    text: JSON.stringify({ title: "Math", concepts: [{ id, name: id }], more: !!remaining.length, remaining })
  });
  ask.mockResolvedValueOnce(batch("one", ["two"])).mockResolvedValueOnce(batch("two", []));
  const id = await createGoal(request, "", new AbortController().signal, () => {});
  expect(data.model.goals[id].request).toBe(request);
  await continueMapping(id);
  expect(ask).toHaveBeenCalledTimes(2);
  for (const [call] of ask.mock.calls) expect(call.messages[0].content).toContain(request);
});
