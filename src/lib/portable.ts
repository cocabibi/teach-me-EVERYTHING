import type { AppState, ChatRequest } from "@shared/types";
import { emptyState } from "@shared/defaults";
export const portable = import.meta.env.MODE === "mobile";
const storageKey = "teach-me.mobile.v1";
export let sessionToken = "";
export function setToken(token: string) {
  sessionToken = token;
}
export function loadPhone(): AppState {
  const old = localStorage.getItem(storageKey);
  if (old) return JSON.parse(old);
  const data = emptyState(),
    s = data.settings.settings;
  s.syncEnabled = false;
  s.voice = { engine: "system", lessons: false, replies: false };
  s.provider = { id: "gateway", label: "Personal AI endpoint", model: "", baseUrl: "", apiKey: "" };
  return data;
}
export function savePhone(patch: Partial<AppState>) {
  const data = { ...loadPhone(), ...patch };
  localStorage.setItem(storageKey, JSON.stringify(data));
}

export async function chatOnPhone(req: ChatRequest, signal?: AbortSignal) {
  if (!req.provider.baseUrl.startsWith("https://") || !req.model) throw Error("Connect an AI endpoint in Settings to use the tutor.");
  const response = await fetch(req.provider.baseUrl.replace(/\/+$/, "") + "/chat/completions", {
    method: "POST",
    signal,
    redirect: "error",
    credentials: "omit",
    referrerPolicy: "no-referrer",
    headers: { "content-type": "application/json", ...(sessionToken ? { Authorization: "Bearer " + sessionToken } : {}) },
    body: JSON.stringify({
      model: req.model,
      messages: req.messages.map(({ role, content }) => ({ role, content })),
      stream: false,
      temperature: req.temperature,
      max_tokens: req.maxTokens,
    }),
  });
  if (!response.ok) throw Error("AI connection failed (" + response.status + "). Check your endpoint and access in Settings.");
  const message = (await response.json()).choices?.[0]?.message?.content;
  if (typeof message !== "string" || !message.trim()) throw Error("The model returned no answer.");
  return message;
}
