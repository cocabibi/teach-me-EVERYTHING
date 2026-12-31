import { expect, it } from "vitest";
import { characters, localVoice, logWriting, suggestedLanguage } from "../src/lib/languagePractice";
import type { Learner } from "../shared/types";

it("isolates the first occurrence of each Han character without splitting supplementary characters", () => {
  expect(characters("你好，你好! 𠮷 한글 hello")).toEqual(["你", "好", "𠮷"]);
});

it("keeps corrections separate from clean tests and schedules mistakes first", () => {
  const learner: Learner = { version: 1, arms: {} };
  logWriting(learner, "水", 0, 0);
  expect(learner.handwriting?.水.due).toBe(86400000);
  logWriting(learner, "水", 0, 100);
  expect(learner.handwriting?.水.streak).toBe(2);
  logWriting(learner, "水", 2, 200);
  expect(learner.handwriting?.水).toEqual({ attempts: 3, errors: 2, streak: 0, due: 600200 });
});

it("prefers local voices and never silently substitutes a remote voice or unrelated language", () => {
  const voices = [
    { voiceURI: "remote", lang: "zh-CN", localService: false },
    { voiceURI: "hongkong", lang: "zh-HK", localService: true },
    { voiceURI: "japanese", lang: "ja-JP", localService: true },
    { voiceURI: "mandarin", lang: "zh_CN", localService: true },
  ] as SpeechSynthesisVoice[];
  expect(localVoice(voices, "zh-CN", "")?.voiceURI).toBe("mandarin");
  expect(localVoice(voices, "zh-CN", "japanese")?.voiceURI).toBe("japanese");
  expect(localVoice(voices, "zh-CN", "remote")).toBeUndefined();
  expect(localVoice(voices.slice(0, 2), "zh-CN", "")).toBeUndefined();
  expect(localVoice(voices, "es", "")).toBeUndefined();
  expect(suggestedLanguage("学习", "en")).toBe("zh-CN");
  expect(suggestedLanguage("日本語です", "en")).toBe("ja-JP");
  expect(suggestedLanguage("مرحبا", "en")).toBe("ar");
});
