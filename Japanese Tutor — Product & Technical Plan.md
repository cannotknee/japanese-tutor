---
title: Japanese Tutor — Product & Technical Plan
status: mvp-built, curriculum-rag, srs-review
created: 2026-06-25
updated: 2026-10-08
platform: web (voice-first), single user, runs locally
ai_provider: OpenAI (gpt-6-luna, gpt-4o-mini-transcribe) + local VOICEVOX TTS and e5 embeddings
github: https://github.com/cannotknee/japanese-tutor
---

# Japanese Tutor — Product & Technical Plan

**GitHub:** [cannotknee/japanese-tutor](https://github.com/cannotknee/japanese-tutor)

> A voice-first web app for practising spoken Japanese with **Yoshimi (よしみ先生)**, an Osaka-raised conversation partner. You speak one sentence, she corrects it conversationally and replies in character, staying within the みんなの日本語 lessons you've covered so far.

---

## 1. Summary

The app is a **personal, single-user tutor that runs on this PC**. Hold the button (or spacebar), say a sentence in Japanese, and Yoshimi:

1. corrects it (only the errors worth correcting),
2. replies in character with a question that nudges you toward a grammar pattern from your current lesson,
3. speaks the reply aloud, and shows it with furigana and an English translation.

**Design constraints**
- **Sentence-gated correction.** Corrections happen only after the learner finishes a sentence, never mid-utterance. Push-to-talk makes this trivially correct.
- **Stay within the learner's level.** Yoshimi's replies use only grammar and vocabulary from みんなの日本語 lessons up to the one selected in the UI.
- **Cheap to run.** About US$0.001 per turn, so US$5 of OpenAI credit lasts months (§10). Everything that can run locally does: speech output, embeddings, the database.

---

## 2. Goals & Non-goals

**Goals**
1. **Speaking confidence:** longer sentences and sessions over time.
2. **Accuracy:** fewer recurring errors on the same grammar points.
3. **Curriculum alignment:** practice tracks the みんなの日本語 lesson you're studying.
4. **Durable learning:** logged mistakes become spoken spaced-repetition reviews (§7a).

**Non-goals**
- Multi-user accounts, hosting, or monetization.
- JLPT cram drills, kanji handwriting, or a human-tutor marketplace.

---

## 3. Pedagogy

- **Comprehensible input + pushed output.** Yoshimi speaks at your level and ends each reply with a question that requires you to produce Japanese.
- **Recast first, explain rarely.** The best correction is modelling the right form in her own reply. Explicit explanation is reserved for systematic errors.
- **Error gravity.** Each error is classified and handled accordingly:
  1. **breaking**: meaning lost, so always addressed.
  2. **systematic**: a grammar pattern (particles, conjugation). Corrected and marked `srs_worthy`.
  3. **naturalness**: flagged only when genuinely confusing.
  4. **minor**: let slide; flow matters more.
- **Grammar elicitation.** Every 2–3 turns, Yoshimi asks a question that almost requires a target pattern. She favours the current lesson's patterns and recycles earlier ones, and never announces "let's practise X".
- **Affective filter.** Warm, funny persona (Osaka humour, food opinions, host-family stories); she leads with a human reaction before any correction.
- **English is fine (native English speaker).** English is never graded as a mistake. Yoshimi works out what you're doing:
  - *"How do I say …?"*: she gives the natural Japanese phrase and uses it in her reply.
  - *Questions about Japanese* (meanings, differences like は vs が, why something was corrected): she answers in plain English in a 💡 Explanation box, which is shown but not spoken, with examples at your level. She also gives you the phrase for asking that question in Japanese, and her spoken reply stays short and lets you try the point.
  - *"Say that again" / "slower please"*: she repeats her last line more simply at slow speed (VOICEVOX speed 0.7), and the English meaning is shown.
- Driven by the `input_language`, `explanation_english` and `speak_slowly` fields of the correction schema.

---

## 4. How a Turn Works

```
 Browser                              Server (Express, localhost:3001)            External / local
 ───────                              ────────────────────────────────            ────────────────
 1. Hold button → MediaRecorder
    records a webm clip
 2. POST /api/transcribe  ──────────▶ multer → stt.ts ─────────────────────────▶ OpenAI gpt-4o-mini-transcribe
                          ◀────────── { transcript }
 3. POST /api/turns       ──────────▶ correction.ts
                                        • rag/retrieval.ts builds curriculum context:
                                          grammar + vocab for lessons ≤ current,
                                          top-6 textbook examples (sqlite-vec KNN) ─▶ local e5 embeddings
                                        • system prompt + last 6 turns + sentence ─▶ OpenAI gpt-6-luna
                                          → strict JSON (correction + reply)        (structured outputs)
                                        • sessionStore.ts persists turns + errors ─▶ SQLite
                          ◀────────── { learnerTurn, tutorTurn, correction }
 4. POST /api/tts         ──────────▶ tts.ts: disk cache hit? else synthesize ──▶ local VOICEVOX engine
                          ◀────────── WAV (falls back to browser speechSynthesis
                                      if VOICEVOX is down)
 5. Render chat bubbles: CorrectionCard under your line; Yoshimi's reply with
    <ruby> furigana (FuriganaText) and English.
```

**One model call does two jobs.** The correction and Yoshimi's reply come back from a single structured-output call (`server/src/schema.ts`). That means fewer round trips, and the reply naturally reacts to what you just said.

---

## 5. Architecture

| Layer | Implementation | Notes |
|---|---|---|
| Frontend | React 18 + TypeScript + Vite + Tailwind (`client/`) | Push-to-talk `VoiceButton`, `ConversationView`, `CorrectionCard`, `FuriganaText`, `LessonPicker` |
| Backend | Node 26 + Express + TypeScript (`server/`, `tsx watch` in dev) | REST only |
| Speech-to-text | OpenAI `gpt-4o-mini-transcribe` | US$0.003/min. Handles Japanese and English. |
| Correction + reply | OpenAI `gpt-6-luna` via the Responses API, reasoning effort `low`, strict JSON schema, explicit prompt-cache breakpoints | Low effort is enough to check grammar level without slow, costly reasoning |
| Text-to-speech | **VOICEVOX** (local, free), speaker もち子さん (id 20), speed 0.9 | Auto-started by the server; WAV disk cache; browser `speechSynthesis` fallback |
| Database | SQLite via built-in `node:sqlite`, file `data/tutor.db` (WAL) | Gitignored. Path overridable with `DB_PATH`. |
| Vector search | `sqlite-vec` `vec0` table, cosine distance, `lesson` metadata column | Filtered KNN: `lesson <= current` |
| Embeddings | transformers.js `Xenova/multilingual-e5-base` (q8, 768-dim), in-process on CPU | ~280 MB model, downloaded once and warmed up at server start |
| Curriculum source | みんなの日本語 初級I 第2版 本冊 (scanned PDF in the repo root, gitignored) | Transcribed lesson by lesson (§7) |

### 5.1 Server layout

```
server/src/
  index.ts                 Express app; warms embeddings; ensures VOICEVOX is running
  systemPrompt.ts          Yoshimi persona + correction rules; buildSystemPrompt() appends curriculum
  schema.ts                Strict JSON schema for the correction/reply call
  types.ts                 Session / Turn / Correction types
  sessionStore.ts          Sessions, turns and errors in SQLite; creates review cards
  srsStore.ts              Review cards + FSRS scheduling (ts-fsrs)
  profileStore.ts          Current lesson (single profile row), ingested-lesson list
  db/db.ts                 Opens SQLite, loads sqlite-vec, runs migrations (PRAGMA user_version)
  rag/
    ingest.ts              CLI: curriculum/lesson-NN.json → chunks + embeddings (skips unchanged files)
    retrieval.ts           Builds the per-turn curriculum context (grammar, vocab, examples, level rules)
    types.ts               Curriculum JSON types
  routes/                  sessions, transcribe, turns, tts (+ /credit), profile, review
  services/
    openaiClient.ts        OpenAI SDK client
    correction.ts          The gpt-6-luna call (+ token usage logging)
    reviewCheck.ts         Grades a spoken review answer (gpt-6-luna, verdict + feedback)
    stt.ts                 Transcription call
    embeddings.ts          e5 query/passage embeddings
    tts.ts                 VOICEVOX synthesis behind the audio cache
    audioCache.ts          data/tts-cache/<sha256>.wav, LRU eviction at 500 MB
    voicevoxEngine.ts      Auto-start (winget install path) + credit lookup
server/scripts/
  render-lesson.mts        PDF pages → PNGs for one lesson (uses the PDF bookmark outline)
  markup-to-lesson.mts     Ruby markup → curriculum/lesson-NN.json
```

### 5.2 Prompt assembly & caching

`services/correction.ts` sends the prompt as separate messages, ordered from most to least stable:

1. **Persona prompt** (`SYSTEM_PROMPT`, ~2.5k tokens, never changes): persona, correction rules, English handling, furigana rules. Ends with a cache breakpoint.
2. **Lesson context** (`curriculumSection`, changes only when you switch lessons). Ends with a cache breakpoint. It contains:
   - **Grammar covered:** the current lesson's patterns in full (meaning and example), plus earlier lessons' patterns as a compact list. Yoshimi uses these for elicitation.
   - **Vocabulary covered:** the last two lessons' words with English glosses, and earlier lessons as words only.
   - **Level control:** replies must only use grammar from lessons up to the current one, with at most one new word per reply. For example, 〜ています (第14課) can't appear at 第1課. Corrections prefer forms from covered lessons, but correct later forms aren't marked as errors.
3. **Relevant textbook examples** (per turn, not cached): the top 6 chunks by similarity to the last tutor reply plus your sentence, restricted to lessons up to the current one, with a 0.05 cosine bonus for the current lesson.
4. The last 6 turns of conversation, then your new sentence.

**Why explicit breakpoints:** on gpt-6-luna a cache write costs 1.25× the normal input price and a read costs 0.1×. `prompt_cache_options.mode: "explicit"` writes only the two stable prefixes. The first turn writes ~2,950 tokens, and every later turn within 30 minutes reads them (measured: 2,950 of ~3,600–4,000 input tokens cached per turn). The cache options aren't in the installed OpenAI SDK's types (4.104) yet, so they're passed through with a narrow cast.

If no curriculum has been ingested, a hardcoded list of common Minna patterns is used instead.

---

## 6. Data Model (SQLite, `server/src/db/db.ts`)

```
profile(id=1, current_lesson, updated_at)                     single learner
sessions(id, lesson, started_at)                              lesson = current lesson at session start
turns(id, session_id, seq, role[learner|tutor], transcript,
      furigana JSON, english, correction JSON, created_at)
errors(id, turn_id, span, category, gravity, explanation,
       srs_worthy, created_at)                                one row per error; seed for SRS
lessons(number, grammar_points JSON, vocab JSON, source_hash, ingested_at)
chunks(id, lesson, kind[grammar|example], heading, label, content, english)
chunk_vectors  vec0(chunk_id, lesson, embedding FLOAT[768] cosine)
srs_cards(id, turn_id UNIQUE, due, fsrs JSON|NULL, created_at)  one card per sentence with an srs_worthy error
srs_reviews(id, card_id, rating 1–4, transcript, verdict, reviewed_at)
```

Migrations are an append-only list in `db.ts`, applied in order and tracked by `PRAGMA user_version`.

> Gotcha: `node:sqlite` binds JS numbers as REAL. Integers going into `vec0` metadata columns must be passed as `BigInt`.

---

## 7. Curriculum Pipeline

The textbook is transcribed **in Claude Code** (covered by the Claude Pro subscription, not paid API calls), one lesson at a time:

1. `npx tsx server/scripts/render-lesson.mts N` renders each section's pages to `curriculum/_pages/lesson-NN/` (deleted after ingest).
2. The pages are transcribed into `curriculum/_markup/lesson-NN.json`:
   - lines are `[text, english, speaker?]` with inline ruby `{漢字|かな}` on every kanji word;
   - 練習A substitution tables become one line per row, with slots joined by " / ";
   - picture-dependent items get a `visual_cue`;
   - each lesson also gets derived `grammar_points` and new `vocab`, because the 本冊 has no vocabulary list (that's in the separate 翻訳・文法解説 book).
3. `npx tsx server/scripts/markup-to-lesson.mts N` writes `curriculum/lesson-NN.json`, with furigana segments that concatenate exactly to the text.
4. `npm run ingest --workspace=server` chunks the lesson (one chunk per exercise item and per grammar point), embeds the chunks, and stores them. Unchanged files are skipped.

**Automation:** an OpenClaw job runs steps 1–4 for the next missing lesson **daily at 20:00 SGT**, reports to Telegram, and disables itself after 第25課. It's pinned to the `claude-cli` model so it uses the Pro subscription. To redo a lesson, delete its `curriculum/lesson-NN.json`.

**Status:** 第1課 done (39 chunks). 第2–25課 in progress via the nightly job, expected done around end of October 2026.

`curriculum/` is gitignored: the content is copyrighted and stays local.

---

## 7a. Mistake Review (Spaced Repetition)

- **Card creation:** when a learner turn has at least one `srs_worthy` error, `addTurn` creates a card for that sentence. Migration 2 backfilled cards from earlier errors.
- **Front of the card:** your original sentence with the error spans highlighted, error-category hints (e.g. *particle*), and the English meaning.
- **Answering:** hold the button and say the corrected sentence. `reviewCheck.ts` grades it with gpt-6-luna as `correct`, `almost` or `incorrect`, plus feedback. Grading ignores kanji-vs-kana, punctuation and fillers from speech-to-text, and accepts natural alternatives.
- **Showing the answer:** the corrected sentence (with furigana) and explanations appear, and Mochiko reads it aloud.
- **Rating:** the suggested rating (correct → Good, almost → Hard, incorrect → Again) is pre-selected. Override with buttons or keys 1–4; Enter accepts. "I don't know, show me" reveals the answer and suggests Again.
- **Scheduling:** FSRS via `ts-fsrs` (default parameters, fuzz on). Learning steps bring a failed card back within minutes, and the review screen reloads itself when the next card is due.
- **UI:** 会話 Talk / 復習 Review tabs, with a due-count badge on Review.

---

## 8. API

```
GET  /api/profile          → { currentLesson, lessonCount, ingestedLessons }
PUT  /api/profile          { currentLesson: 1–25 } → same shape

POST /api/sessions         → new session { id, lesson, turns: [], startedAt }
GET  /api/sessions/:id     → session with all turns (persisted; survives restarts)

POST /api/transcribe       multipart `audio` → { transcript }
POST /api/turns            { sessionId, transcript } → { learnerTurn, tutorTurn, correction }

POST /api/tts              { text } → audio/wav (X-TTS-Cache: hit|miss); 503 if VOICEVOX unavailable
GET  /api/tts/credit       → { credit: "VOICEVOX:もち子さん" }  (shown in the UI footer, required by VOICEVOX terms)

GET  /api/review/summary   → { due, new, total, nextDue }
GET  /api/review/next      → { card: { id, isNew, learnerText, english, errors[] } | null, summary }
POST /api/review/:id/check { transcript } → { verdict, feedback, suggestedRating, answer }
GET  /api/review/:id/answer → { suggestedRating: 1, answer }   ("I don't know")
POST /api/review/:id/rate  { rating: 1–4, transcript?, verdict? } → { nextDue, summary }
```

---

## 9. Running It

```bash
npm install
cp .env.example .env            # add OPENAI_API_KEY
npm run ingest --workspace=server   # after adding/changing curriculum JSON
npm run dev                     # server :3001 + Vite client
```

- **VOICEVOX** is installed via `winget install HiroshibaKazuyuki.VOICEVOX`, and the server auto-starts its engine on GPU (`vv-engine/run.exe`) if it isn't already listening on `:50021`. The engine is detached, so it keeps running (holding some VRAM) until reboot or until `run.exe` is closed.
- **Optional `.env` settings:** `DB_PATH`, `VOICEVOX_URL`, `VOICEVOX_SPEAKER`, `VOICEVOX_ENGINE_PATH`, `TTS_CACHE_DIR`, `TTS_CACHE_MAX_MB`.

---

## 10. Cost Model

Budget: **US$5 of OpenAI credit should last several months.** Per turn, assuming about 8 s of speech and about 3.3k prompt tokens (measured):

| Part | Model | Cost per turn |
|---|---|---|
| Speech-to-text | gpt-4o-mini-transcribe (US$0.003/min) | ~US$0.0004 |
| Correction + reply | gpt-6-luna (US$0.10 in / US$0.01 cached / US$0.50 out per 1M tokens) | ~US$0.0003 with caching |
| Speech output | VOICEVOX (local) | US$0 |
| Embeddings | multilingual-e5 (local) | US$0 |
| **Total** | | **~US$0.0007** |

A spoken review costs about the same (transcription + a smaller grading call, ~US$0.0007). "I don't know" reviews are free.

That's roughly 7,000 turns from US$5, or 6+ months at ~30 turns a day. Output tokens (~250–450 per turn, including low-effort reasoning) are now the largest part of the correction cost. The prompt grows as more lessons are ingested, but earlier lessons are compressed (pattern names and words only). The server logs token usage per turn (`[correction] N in (M cached, W written) / K out tokens`) for monitoring.

---

## 11. Roadmap

**Done**
- ✅ Push-to-talk voice loop, structured correction + in-character reply, furigana, correction cards.
- ✅ SQLite persistence for sessions, turns and per-error log.
- ✅ Curriculum RAG: lesson-scoped grammar elicitation and vocab/level control; lesson picker in the UI.
- ✅ Local VOICEVOX speech with disk cache; cheaper STT; gpt-6-luna correction model.
- ✅ Spoken mistake review with FSRS scheduling (§7a).

**Next**
1. **Session summary.** "12 sentences, 4 corrections, top issue: を particle", computed from `errors`.
2. **Weakness-aware elicitation.** Feed your most frequent error categories into the curriculum context, so Yoshimi steers toward weak spots.
3. **Session history UI.** Resume or browse past sessions (the data is already persisted).
4. **Pre-warm the TTS cache** with stock phrases (greetings, reactions).

**Later**
- Deterministic furigana (kuromoji/MeCab) as the source of truth instead of LLM-generated readings.
- Hands-free end-of-sentence detection (VAD silence threshold plus sentence-final-particle heuristic). Push-to-talk stays the default.
- Scenario role-plays (restaurant, station, self-introduction), register switching (丁寧語 ↔ casual).
- Streaming (start speaking on the first reply sentence) if the ~5 s turn latency feels slow.
- Pitch-accent hints and listening drills.

---

## 12. Risks & Mitigations

| Risk | Mitigation |
|---|---|
| STT mishears → corrects something you didn't say | Transcript is shown; English and mixed input are handled; consider a confirm/edit step |
| Replies drift above your level | Explicit level-control rules + lesson-scoped retrieval; gpt-6-luna follows them far better than gpt-4o-mini did. Next step if needed: a validation pass that rewrites out-of-level replies |
| LLM-generated kanji readings are wrong | Watch for it; deterministic furigana is on the roadmap |
| Transcription errors in the curriculum | Nightly job reports uncertain pages; delete `lesson-NN.json` to redo a lesson |
| VOICEVOX not running / GPU busy | Automatic fallback to browser speech synthesis; the engine can be closed when gaming |
| Credit runs out | Per-turn token logging; costs are ~US$0.001 per turn |
| Copyright | Textbook PDF, curriculum JSON and the database stay local and gitignored |

---

## 13. Open Questions

1. **Explanations language:** keep English explanations, or add a Japanese-only immersion mode for later lessons?
2. **Romaji/English scaffolding:** how much to show before going kana-only?
3. **Auto-advance lessons:** suggest moving to the next lesson once the current lesson's patterns are used correctly often enough?
4. **Review variety:** add AI-generated fresh sentences testing the same grammar point, so cards can't be passed by memorising one fix?
