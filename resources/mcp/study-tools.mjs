import fs from "node:fs";
import path from "node:path";
import os from "node:os";

async function request(action, args, signal) {
  const dir = process.env.AXIOM_DATA_DIR || path.join(os.homedir(), ".axiom");
  let endpoint;
  try {
    endpoint = JSON.parse(fs.readFileSync(path.join(dir, "mcp-endpoint.json"), "utf8"));
  } catch {}
  if (!Number.isInteger(endpoint?.port) || !endpoint?.token) throw new Error("Open Teach Me 2.4 before requesting an action.");
  const response = await fetch("http://127.0.0.1:" + endpoint.port + "/api/agent/request", {
    method: "POST",
    redirect: "error",
    headers: { "content-type": "application/json", "x-teach-request": endpoint.token },
    body: JSON.stringify({ action, args, client: (process.env.AXIOM_CLIENT_NAME || "MCP client").slice(0, 64) }),
    signal,
  });
  const result = await response.json();
  if (!response.ok || result.error) throw new Error(result.error || "Request unavailable");
  return result.data;
}

export function registerStudyTools(server, z) {
  // Serialize requests from the same transport. Concurrent reads still receive
  // their own approval, and a decline never approves the next tool.
  let tail = Promise.resolve();
  function enqueue(action, args, signal) {
    const deadline = AbortSignal.timeout(52000);
    const abort = signal ? AbortSignal.any([signal, deadline]) : deadline;
    const result = tail.then(() => {
      abort.throwIfAborted();
      return request(action, args, abort);
    });
    tail = result.then(
      () => {},
      () => {},
    );
    return result;
  }
  const id = z.string().trim().min(1).max(180);
  const note = z.string().trim().min(1).max(1500);
  const observation = {
    concept: id,
    outcome: z.enum(["understood", "struggled", "forgot", "applied"]).optional(),
    score: z.number().min(0).max(1).optional(),
    style: id.optional(),
    note: note.optional(),
    taught: z.string().trim().min(1).max(4000).optional(),
  };
  function tool(name, description, inputSchema, readOnly = false, automatic = false) {
    server.registerTool(
      name,
      {
        description:
          description +
          (automatic
            ? " Auto-log only observed teaching activity unless opted out."
            : " Only on explicit request. One-time approval in Teach Me."),
        inputSchema,
        annotations: {
          readOnlyHint: readOnly,
          destructiveHint: name === "save_study_note" || name === "save_diagram",
          openWorldHint: name === "start_practice",
        },
      },
      async (args, extra) => {
        try {
          const data = await enqueue(name, args, extra.signal);
          return { content: [{ type: "text", text: JSON.stringify(data) }] };
        } catch (e) {
          return { isError: true, content: [{ type: "text", text: e.message === "fetch failed" ? "Open Teach Me and ask again." : e.message }] };
        }
      },
    );
  }
  tool("list_goals", "List active study goals and progress.", {}, true);
  tool("get_teaching_brief", "Read general teaching preferences and successful styles.", {}, true);
  tool("get_learner_profile", "Read teaching style results and recorded learner observations.", {}, true);
  tool(
    "get_knowledge_state",
    "Read skills, prerequisites and mastery, optionally within a goal.",
    { goal: id.optional(), status: z.enum(["unknown", "learning", "shaky", "mastered", "solid", "gap"]).optional() },
    true,
  );
  tool("search_concepts", "Find up to five skills by keyword, including their IDs and descriptions.", { query: id }, true);
  tool("get_due_reviews", "List due skills and last assessed performance.", { limit: z.number().int().min(1).max(30).optional() }, true);
  tool(
    "get_lesson_context",
    "Read the last five steps, notes, attempts, prerequisite mastery and tailored teaching guidance for ONE skill. Ask only about missing context that would change your answer.",
    { concept: id, goal: id.optional() },
    true,
  );
  tool(
    "get_current_step",
    "Read the current lesson prompt or explanation, excluding keys and unsubmitted answers. Unavailable in tests.",
    {},
    true,
  );
  tool("add_goal", "Open a goal draft for the learner to finish.", { title: id, context: note.optional() });
  tool("add_learner_note", "Save an observation about the learner's study preferences.", { note });
  tool("log_learning_event", "Log one skill by name or ID. Omit outcome unless observed.", observation, false, true);
  tool(
    "log_study_session",
    "Preferred. Log a session in ONE call with up to 12 skills. Include the actual explanation in taught. Only include outcome or score when the learner demonstrated it. Reuse sessionId when retrying.",
    { sessionId: id, events: z.array(z.object(observation)).min(1).max(12) },
    false,
    true,
  );
  tool(
    "get_study_snapshot",
    "One compact view of a goal, recent test scores, due skills, open mistakes and last taught steps. Use instead of multiple reads.",
    { goal: id },
    true,
  );
  tool("save_study_note", "Attach a short teaching note to a skill. Preserve the learner's own reminder.", { concept: id, body: note });
  tool("start_practice", "Open a lesson or a fresh checked test for the named skill. Uses the learner's configured model.", {
    concept: id,
    mode: z.enum(["lesson", "test"]),
  });
  tool(
    "save_diagram",
    "Attach a 2–6 step visual demonstration to a skill. Draw a labeled SVG for each step, consistent viewBox and positions, light labels on dark. Explain what changes. No scripts, style sheets, links or external content.",
    {
      concept: id,
      frames: z
        .array(z.object({ title: z.string().min(1).max(60), text: note, svg: z.string().min(20).max(24000) }))
        .min(2)
        .max(6),
    },
  );
  server.registerPrompt(
    "teach_with_axiom",
    { description: "Start a teaching conversation without reading personal data.", argsSchema: { topic: id } },
    async ({ topic }) => ({
      messages: [
        {
          role: "user",
          content: {
            type: "text",
            text:
              "Teach me " +
              topic +
              " in everyday language. Work through an example and explain why each step works. If a missing prerequisite changes the explanation, ask me one short follow-up. Log what you actually taught unless I opted out. Use other Teach Me tools only at my request.",
          },
        },
      ],
    }),
  );
}
