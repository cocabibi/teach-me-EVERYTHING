import { useEffect, useRef, useState } from "react";
import { stopVoice, useVoice } from "@/lib/voice";
import { Volume2, Square } from "lucide-react";
import { localVoice, suggestedLanguage } from "@/lib/languagePractice";

let active: SpeechSynthesisUtterance | undefined;
const missing =
  "Add a voice in iPhone Accessibility settings or Windows Time & language → Speech. Reopen Teach Me, then choose it here.";

export function Pronounce({ text, language }: { text: string; language?: string }) {
  const lang = language || suggestedLanguage(text, navigator.language || "en");
  const pref = "teach-me:pronounce:" + lang;
  const [expanded, expand] = useState(false);
  const [voices, setVoices] = useState<SpeechSynthesisVoice[]>([]);
  const [choice, choose] = useState("");
  const [playing, play] = useState(false);
  const [error, report] = useState("");
  const current = useRef<SpeechSynthesisUtterance | undefined>(undefined);
  function stop() {
    if (current.current && current.current === active) {
      active = undefined;
      window.speechSynthesis.cancel();
    }
    current.current = undefined;
    play(false);
  }
  useEffect(() => {
    report("");
    return stop;
  }, [text, lang]);
  useEffect(() => {
    if (!expanded || !window.speechSynthesis) return;
    const ss = window.speechSynthesis;
    const update = () =>
      setVoices(
        ss
          .getVoices()
          .filter((v) => v.localService)
          .sort((a, b) => a.lang.localeCompare(b.lang)),
      );
    update();
    ss.addEventListener("voiceschanged", update);
    return () => ss.removeEventListener("voiceschanged", update);
  }, [expanded]);

  function speak(rate: number) {
    expand(true);
    report("");
    if (!window.speechSynthesis || !window.SpeechSynthesisUtterance) {
      report("This device does not offer speech playback here.");
      return;
    }
    const ss = window.speechSynthesis;
    const selected = localStorage.getItem(pref) ?? "";
    choose(selected);
    const voice = localVoice(ss.getVoices(), lang, selected);
    if (!voice) {
      report("No matching local voice for " + lang + ". " + missing);
      return;
    }
    if (useVoice.getState().speaking) stopVoice();
    if (active) ss.cancel();
    const u = new SpeechSynthesisUtterance(text.trim());
    active = current.current = u;
    play(true);
    u.lang = voice.lang;
    u.voice = voice;
    u.rate = rate;
    const finish = (failed = false) => {
      if (current.current !== u) return;
      if (active === u) active = undefined;
      current.current = undefined;
      play(false);
      if (failed) report("Playback failed. Try another installed voice.");
    };
    u.onend = () => finish();
    u.onerror = (e) => finish(!["interrupted", "canceled"].includes(e.error));
    if (ss.paused) ss.resume();
    try {
      ss.speak(u);
    } catch {
      finish(true);
    }
  }
  return (
    <div className="flex min-w-0 max-w-full flex-wrap items-center gap-x-3 text-sm">
      <button
        type="button"
        disabled={!text.trim()}
        className="inline-flex min-h-10 items-center gap-1.5 font-semibold disabled:opacity-50"
        onClick={() => (playing ? stop() : speak(1))}
      >
        {playing ? (
          <>
            <Square size={14} /> Stop
          </>
        ) : (
          <>
            <Volume2 size={16} /> Listen
          </>
        )}
      </button>
      {expanded && (
        <>
          <button type="button" disabled={!text.trim()} className="min-h-10 underline" onClick={() => speak(0.68)}>
            Slow
          </button>
          <select
            aria-label="Pronunciation voice"
            className="h-10 min-w-0 max-w-[11rem] truncate rounded-lg border border-current bg-transparent px-1 [&>option]:bg-white [&>option]:text-black"
            value={choice}
            onChange={(e) => {
              stop();
              report("");
              choose(e.target.value);
              localStorage.setItem(pref, e.target.value);
            }}
          >
            <option value="">Auto · {lang}</option>
            {voices.map((v) => (
              <option key={v.voiceURI} value={v.voiceURI}>
                {v.lang} · {v.name}
              </option>
            ))}
          </select>
          {error && (
            <p role="status" className="w-full py-1 text-left">
              {error}
            </p>
          )}
        </>
      )}
    </div>
  );
}
