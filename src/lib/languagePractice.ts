import type { Learner } from "@shared/types";

export function characters(text: string) {
  return [...new Set(text.normalize("NFC").match(/\p{Script=Han}/gu) ?? [])];
}

export function logWriting(learner: Learner, character: string, errors: number, now = Date.now()) {
  const history = (learner.handwriting ??= {});
  const old = history[character];
  const streak = errors ? 0 : (old?.streak ?? 0) + 1;
  const minutes = [10, 1440, 4320, 10080, 20160, 43200][Math.min(5, streak)];
  history[character] = { attempts: (old?.attempts ?? 0) + 1, errors, streak, due: now + minutes * 60000 };
}

export function suggestedLanguage(text: string, fallback: string) {
  if (/[ぁ-ヿ]/u.test(text)) return "ja-JP";
  if (/\p{Script=Hangul}/u.test(text)) return "ko-KR";
  if (/\p{Script=Han}/u.test(text)) return "zh-CN";
  if (/\p{Script=Arabic}/u.test(text)) return "ar";
  if (/\p{Script=Hebrew}/u.test(text)) return "he";
  if (/\p{Script=Cyrillic}/u.test(text)) return "ru";
  if (/\p{Script=Devanagari}/u.test(text)) return "hi";
  if (/\p{Script=Greek}/u.test(text)) return "el";
  if (/\p{Script=Thai}/u.test(text)) return "th";
  return fallback;
}

export function localVoice(voices: SpeechSynthesisVoice[], lang: string, choice: string) {
  const available = voices.filter((v) => v.localService);
  if (choice) return available.find((v) => v.voiceURI === choice);
  const tag = lang.replaceAll("_", "-").toLowerCase();
  const base = tag.split("-")[0];
  const match = (v: SpeechSynthesisVoice) => v.lang.replaceAll("_", "-").toLowerCase();
  return (
    available.find((v) => match(v) === tag) ??
    available.find((v) => match(v).split("-")[0] === base && !(base === "zh" && /hk|yue|mo/.test(match(v))))
  );
}
