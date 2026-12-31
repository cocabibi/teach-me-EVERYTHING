# Teach Me EVERYTHING


[![Buy Me a Coffee](https://img.shields.io/badge/Buy%20me%20a%20coffee-FFDD00?style=for-the-badge&logo=buymeacoffee&logoColor=black)](https://buymeacoffee.com/6rgp7zz4wrc)

Teach Me is free. If it helps you learn, you can [buy me a coffee](https://buymeacoffee.com/6rgp7zz4wrc).


# A Little Bit About This Project

I as a student, have always been interested in learning new things, but never had the willpower to truly reach out into those interests due to technology changing how people think and view the world.
So i created this!
It is a fun way to learn anything, just connect your agentic tool, and now you are stimulated enough to truly have fun learning!

# I dont have expertise in coding, but i have years of agentic use on my hands, so it is an AI assisted, but secure software that has no outside connection, other than the agent connectors. SUGGESTIONS ARE ALWAYS OPEN! :)


An adaptive learning partner for Windows, macOS and Linux. Tell it a goal, and it builds a path of bite-sized lessons, teaches one idea at a time in the voice of a bot you design, and schedules reviews right before you'd forget.

**Download** the latest from [Releases](https://github.com/cocabibi/teach-me-EVERYTHING/releases): `Teach-Me-Setup-*.exe` for Windows, `Teach-Me-*-mac.dmg` for macOS, `Teach-Me-*.AppImage` or `.deb` for Linux. Windows and Linux copies update themselves.

> First launch: Windows may say "Windows protected your PC" (click **More info → Run anyway**), and macOS may say the app is from an unidentified developer (right-click → **Open**). That's because the app isn't code-signed yet, not because anything is wrong.

## iPhone

[Open Teach Me on iPhone](https://cocabibi.github.io/teach-me-EVERYTHING/) in Safari. Choose **Share → Add to Home Screen**, turn on **Open as Web App** if shown, and tap **Add**. Open the new icon while online once so the study files can finish downloading.

For a native iPhone build, the [release assets](https://github.com/cocabibi/teach-me-EVERYTHING/releases/latest) include an unsigned arm64 IPA for iOS 17 or newer. It needs personal signing. Windows users can follow the [AltStore Classic setup instructions](https://faq.altstore.io/altstore-classic/how-to-install-altstore-windows) and import the IPA from Files in AltStore. Free personal signing expires after seven days unless refreshed. There is no App Store listing.

Start with the offline counting course. The phone keeps its own progress. It does not copy desktop logins, files or study history. AI features require a trusted HTTPS chat completions endpoint that allows browser requests. Enter it in Settings. The optional bearer token stays in memory for this session. MCP, desktop sign-in, file uploads and the TI-84 emulator are desktop features.

Build the phone site with **npm run build:phone** after installing the root dependencies. For native development, install dependencies in **mobile**, run **npx cap sync ios** there and open **mobile/ios/App/App.xcodeproj** on a Mac. The iPhone workflow builds the unsigned package on a macOS runner.

## Writing and pronunciation

Open **Explore → Write** and paste a phrase. Choose **Watch**, **Trace**, then **Test**. Draw each Chinese character with your finger, a stylus or your mouse. A clean test requires the expected strokes in order and direction. This checks a single reference form, so other valid styles can be rejected. Missing characters use an ungraded pad. With automatic history on, missed characters return after ten minutes and clean tests increase the review interval. The app saves scores locally without storing your pen path.

Use **Listen** on a teaching card, whiteboard line or writing pad. Tap **Slow** to hear it again, or pick an installed language and voice. This playback uses the device’s local voices. For words with several readings, listen to a whole phrase. The app guesses some scripts and uses the device language otherwise. Select the intended voice if the guess is wrong. Install missing speech voices in your device settings.

## Important notes

Open **Notes → Whiteboard**. Pinned topics and due reviews come first. Each topic can show up to four lines. Edit them yourself or review an AI draft before saving. Pick **Type to remember** to follow the faint text, then try it without the guide. Showing a line schedules another round sooner. Recall is separate from math grades.

## Studying in 2.4

On **Learn**, choose **What do you already know?** to set a starting point for that goal. Choose your experience, preferred explanation level and learning setting. Describe where you get stuck, or pick a prerequisite to revisit when available. You can change this later under **Edit my starting point**. The tutor uses recent work and these preferences. A self-rating never awards mastery.

Ask about the current step in the instructor bar. **Explore → Quick mix** offers short rounds with recall, puzzles and demonstrations. Scroll, swipe or use the arrows. Choose a calmer pace from the card count menu.

**Explore** lets you try interactive demonstrations without starting a lesson. Choose a topic to draw an illustrated walkthrough. **Notes** groups takeaways and mistakes by unit. Older topics start with an outline. Use **Write missing notes** to fill them in.

Under **Review**, take a mixed test, choose a unit, or focus on missed skills. Submit to see worked solutions. The score is for that set of questions. Review later to check retention. Generated tests are practice material. They do not certify exam readiness.

Test generation, fresh follow-ups, answer checks and custom diagrams use your selected model and may incur provider charges. Independent checks can still miss mistakes. The three built-in demonstrations run locally.

## Connecting an assistant

With Teach Me open, go to **Settings → Advanced → Show MCP configuration**. Copy the entry into your MCP client on the same computer. The client needs Node.js 22 or newer on its path. Restart the client after changing its configuration. If you move or reinstall Teach Me, refresh the path.

- Ask for a goal overview with `get_study_snapshot` or one skill with `get_lesson_context`. The skill view includes prerequisites and teaching guidance. `get_current_step` hides answer keys and is unavailable in tests and placement checks.
- Ask an assistant to prepare a two to six step SVG walkthrough with `save_diagram`, save a study note or start practice. Review each requested action in Teach Me. A single approval expires after use. Unanswered requests expire after 45 seconds.
- Connected clients can automatically log teaching through `log_study_session`. Send up to 12 observations and reuse the session ID on retry. Include scores only for assessed work. Other tools require a specific request and one-time approval.
- Turn off **Settings → Learning → Automatic study history** to pause agent logs, new tutor memories and saved explanations. This keeps existing history, grades, normal chats and lesson notes.

## Highlights

- **A 3D companion you design**: body shape, a color for every part, width, height and depth, and accessories like caps, top hats, glasses, headphones and bow ties that you can move, size and turn on every axis. It floats, blinks, follows your cursor and reacts to every answer. Choose how it talks too: Socratic, coach, hype, unhinged, or your own custom tone.
- **Voice mode**: talk to your bot and it talks back in Grok's voices (with a Grok sign-in or an xAI key), or your computer's voice.
- **A learning path for any goal**, taught from the ground up: no lesson comes before what it builds on, and nothing is locked. A 2-minute level check skips what you already know, and the coach tells you what to do next.
- **Interactive lessons**: predict, teach, multiple choice, typed answers, put in order, explain in your own words. Instant checking, "explain differently", warm-ups on older ideas, missed questions come back.
- **A tutor that remembers you**: your interests, your class, what trips you up. You can see and delete everything it remembers.
- **Spaced-repetition reviews**, a library of every concept, and stats on how you actually learn best.
- **Any AI**: Grok, ChatGPT, Claude or Gemini sign-in, an API key, or a model running on your own computer (Ollama, LM Studio and more), fully offline.
- **Sync**: goals, progress, chats, your bot and your preferences follow you between computers. API keys and sign-ins stay on each one.
- **Accessible**: text size, high contrast, Read aloud on every page (Alt+R), and full keyboard support. The calculator and settings open inside lessons too.

Updating from 1.x keeps your goals, progress, chats, streak and Grok sign-in. See [CHANGELOG.md](CHANGELOG.md).

## Source

2.0 is a full rewrite with the complete source in this repo: a React app (Vite, Tailwind, zustand), a small local Node server, and an Electron shell.

```powershell
npm install
npm run mock      # optional fake model at http://127.0.0.1:4399/v1 for testing
npm run dev       # local server + Vite at http://localhost:5173 (data in ./.dev-data)
npm test          # unit tests
npm run dist:win  # build the Windows installer into release/ (dist:mac and dist:linux on those systems)
npm run icons     # redraw the app icon from scripts/make-icons.mjs
npm run notices   # list the licenses of bundled packages (also runs on every build)
```

| Path | What it is |
| --- | --- |
| `src/features/learn` | The path, goal switcher, new goal |
| `src/features/lesson` | The lesson player: cards, grading, feedback, retries, completion |
| `src/features/bot` | My bot: body, colors, accessories, voice, personality, live preview |
| `src/features/voice`, `src/lib/voice.ts`, `server/voice.ts` | Voice mode and speech (xAI text to speech and speech to text) |
| `src/features/onboarding` | First-launch setup and the guided tour |
| `src/components/bot3d` | The 3D companion renderer: bodies, accessories, animation |
| `src/features/chat`, `review`, `knowledge`, `progress`, `settings` | The other screens |
| `src/lib/learning.ts` | Mastery, FSRS scheduling, explanation-style bandit, XP, streaks |
| `src/lib/lesson.ts` | Lesson generation (streamed), card checks, grading |
| `shared/` | Data types, prompts, companions and tones, path order, JSON repair, math parser, sync merge |
| `server/` | Local API on 127.0.0.1: data files, model calls, accounts bridge, files, sync |
| `electron/` | Desktop window, auto-update, save on close |
| `resources/mcp` | Account bridge (Grok, ChatGPT, Claude, Gemini) and Teach Me's MCP server for other AIs |
| `resources/server` | School relay shim and account sync helpers |
| `public/ti84` | TI-84 Plus CE emulator (MIT, bring your own ROM) |
| `docs/` | Teaching methodology (LearnHarness) |

Pushing a tag like `v2.2.0` runs `.github/workflows/build.yml`, which builds the Windows, macOS and Linux installers and attaches them to that release.

Open-source licenses for everything bundled are in Settings → About in the app. Privacy: [PRIVACY.md](PRIVACY.md).

Data lives in `~/.axiom` (`model.json`, `sessions.json`, `settings.json`, `images/`), written atomically with a `.bak` copy.

## School networks

A VPN that covers the whole computer works with Teach Me as is. If a VPN app runs as a proxy instead, put its address in Settings → Model → VPN and proxy (or leave it on Automatic to follow the computer's proxy setting); everything follows it, including the account sign-ins. **Check connection** there shows which AI services the network lets through.

Model calls are already encrypted. A school filter still sees the host name, such as `api.x.ai` for Grok, and can block it. In Settings → Model, the School network field takes an https address you control; Teach Me sends the same call there under `/h/` plus the real host. Leave it empty at home. The worker to deploy is [`school-relay/worker.js`](school-relay/worker.js).
