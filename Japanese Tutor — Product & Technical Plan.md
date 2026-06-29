---
title: Japanese Tutor — Product & Technical Plan
status: draft
created: 2026-06-25
platform: web (voice-first)
ai_provider: Anthropic Claude
---

# Japanese Tutor — Product & Technical Plan

> A voice-first web application that helps learners improve their **speaking, listening, grammar, vocabulary, and conversational ability** in Japanese through AI-driven, turn-based conversation. The tutor **waits for the learner to finish each sentence, then corrects it** before continuing — mirroring how a patient human tutor works.

---

## 1. Executive Summary

The product is a browser-based conversational tutor. The learner speaks a sentence aloud in Japanese; the app transcribes it, the AI tutor (Claude) evaluates the **completed sentence** for grammar, word choice, naturalness, and pronunciation signals, returns structured corrections, and replies with a spoken follow-up that keeps the conversation moving at an appropriate difficulty. A spaced-repetition layer turns each mistake into review material.

**Core design constraint** (from the brief): corrections happen **after the learner completes a sentence**, never mid-utterance. This is both a UX rule (don't interrupt) and a technical rule (the correction pipeline is gated on a reliable *end-of-sentence* signal).

**Key decisions (locked):**
- **Platform:** Web app (browser SPA). Fastest to iterate, mic access via Web Audio/MediaRecorder, no app-store friction.
- **Modality:** Voice-first — speech is the primary interaction; text is a secondary/fallback channel.
- **AI brain:** Claude (`claude-opus-4-8` for pedagogy, `claude-haiku-4-5` for cheap utility calls).

---

## 2. Vision & Goals

**Vision.** Give every learner an always-available, infinitely patient Japanese conversation partner that corrects them the way a great human tutor does — at the sentence level, with explanations calibrated to their level, and with the boring memorization handled automatically.

**Primary goals**
1. Increase *speaking confidence* — measured by words/turn and session length growing over time.
2. Improve *accuracy* — measured by error-rate-per-sentence declining on recurring grammar points.
3. Build *durable vocabulary & grammar* — via integrated spaced repetition seeded from real mistakes.
4. Sustain *engagement* — daily streaks, sessions completed, retention.

**Non-goals (initially)**
- Not a JLPT test-prep cram tool (though progress should help).
- Not a kanji handwriting trainer.
- Not a human-tutor marketplace.
- Not a full social/community platform at launch.

---

## 3. Target Users & Personas

| Persona | Level | Need | What they value |
|---|---|---|---|
| **"Resumer" Rei** | Lapsed beginner (had textbook Japanese years ago) | Rebuild fluency without a class schedule | Low friction, encouragement, no judgment |
| **"Commuter" Carlos** | Upper-beginner / lower-intermediate (N5–N4) | Daily speaking practice in short bursts | Mobile-friendly web, quick sessions |
| **"Plateau" Priya** | Intermediate (N3) | Break out of "understand but can't speak" | Hard correction, naturalness feedback, register |
| **"Relocator" Ren** | Mixed | Survival + workplace Japanese before moving | Scenario role-play, polite/casual register switching |

Design the MVP around **upper-beginner to lower-intermediate**, the largest and best-served-by-conversation band. Beginners need more scaffolding (furigana, slower TTS, English support); advanced learners need register/nuance — both are later expansions.

---

## 4. Pedagogical Foundation

The teaching logic should be explicit and reviewable, not an emergent property of a vague prompt. Anchor it in established second-language-acquisition principles:

- **Comprehensible input + pushed output.** The tutor speaks slightly above the learner's level (i+1) and pushes the learner to produce.
- **Recast & explicit correction.** After each sentence, the tutor both *recasts* (models the correct form naturally) and, when useful, *explains* the rule briefly. The explanation depth is level-dependent.
- **Error gravity ranking.** Not every error is corrected every time — correcting everything kills flow and motivation. Rank errors:
  1. **Communication-breaking** (always correct)
  2. **Systematic grammar** (correct, and log for SRS)
  3. **Naturalness/register** (correct selectively, more at higher levels)
  4. **Minor/typo-equivalent** (usually let slide in early levels)
- **Spaced repetition.** Every logged error and new vocab item becomes an SRS card (SM-2 / FSRS-style scheduling).
- **Affective filter.** Tone is warm and encouraging; corrections lead with what was right.
- **Register awareness.** Track and teach 丁寧語 (polite) vs casual vs 敬語 (honorific) explicitly — a core Japanese-specific axis.

**Japanese-specific teaching surface**
- Script handling: kana vs kanji, **furigana** rendering, romaji as a beginner crutch (toggleable).
- Pitch-accent awareness (stretch goal — hard to assess from consumer ASR).
- Particle errors (は/が/を/に/で…) are the #1 systematic error class — give them dedicated tracking.
- Counters, keigo, and transitivity pairs (自動詞/他動詞) as named grammar topics.

---

## 5. The Core Interaction Loop

This is the heart of the product. Voice-first, turn-based, sentence-gated correction.

```
┌─────────────────────────────────────────────────────────────────┐
│  1. Tutor speaks a prompt/question (TTS)                          │
│         「今日は何をしましたか？」                                 │
│                                                                   │
│  2. Learner taps mic (or auto-listen) and SPEAKS one sentence    │
│         ↳ Live partial transcript shown (low-confidence, gray)    │
│                                                                   │
│  3. END-OF-SENTENCE DETECTION  ← the critical gate               │
│         • Voice-activity-detection silence threshold, OR          │
│         • Learner taps "done", OR                                 │
│         • Sentence-final particle / 。intonation heuristic         │
│                                                                   │
│  4. Finalize transcript (high-quality STT pass)                   │
│                                                                   │
│  5. Claude evaluates the COMPLETE sentence →                     │
│         structured correction object + spoken reply               │
│                                                                   │
│  6. UI shows: ✓ corrected sentence, diff highlights, brief note  │
│     Tutor SPEAKS the recast + next turn (TTS)                    │
│                                                                   │
│  7. Mistakes → SRS queue.  Loop back to 2.                        │
└─────────────────────────────────────────────────────────────────┘
```

**Why sentence-gated matters technically:** correcting mid-utterance would require streaming partial corrections (noisy, jarring, expensive). Gating on a clean end-of-sentence signal lets us do **one high-quality evaluation per sentence**, which is cheaper, calmer, and pedagogically correct.

**End-of-sentence detection strategy (layered):**
1. **Silence/VAD** — primary. Configurable trailing-silence threshold (e.g. 800–1500ms), tunable per learner (beginners pause more mid-sentence, so allow a longer window or a "still thinking" grace state).
2. **Explicit "I'm done" control** — always available; the reliable fallback. Push-to-talk mode is the simplest, most robust default for v1.
3. **Linguistic heuristic (assist, not authority)** — sentence-final particles (よ/ね/か) and copula endings (です/ます/だ) raise confidence that the sentence ended. Used to *shorten* the silence wait, never to cut someone off.

> **v1 recommendation:** ship **push-to-talk** (tap to start, tap to stop) as the default — it makes "wait for the learner to finish the sentence" trivially correct and dodges the hardest VAD-tuning work. Add hands-free auto-endpointing as a v2 enhancement once we have real usage to tune silence thresholds against.

---

## 6. Feature Set

### 6.1 MVP (Phase 1)
- Account + auth, learner profile (level, goals).
- **Free-conversation mode** with the sentence-gated correction loop.
- Japanese STT (push-to-talk capture → transcript).
- Japanese TTS for tutor turns.
- Claude-powered correction returning **structured feedback** (corrected sentence, error list, one-line explanation, naturalness rating).
- Transcript view with **diff highlighting** and **furigana toggle**.
- Basic mistake log.
- Session summary screen ("You practiced 12 sentences, 4 corrections, top issue: を particle").

### 6.2 Phase 2 — Stickiness
- **Spaced-repetition review** seeded from logged mistakes + new vocab (FSRS scheduling).
- **Scenario role-plays** (restaurant, train station, self-introduction, job interview) with goal completion.
- Hands-free auto-endpointing (VAD) mode.
- Register switching (polite ↔ casual) as an explicit toggle/lesson.
- Progress dashboard (accuracy trend per grammar topic, vocab growth, streaks).
- Adjustable difficulty / TTS speed.

### 6.3 Phase 3 — Depth & reach
- Pronunciation/pitch-accent feedback (where ASR confidence allows).
- Listening-comprehension drills (tutor speaks, learner answers).
- Curriculum tracks aligned loosely to JLPT bands.
- Shareable progress, optional leaderboards.
- Native/mobile wrapper (PWA → app stores) reusing the web core.

---

## 7. System Architecture

```
┌──────────────────────────────────────────────────────────────────────┐
│                          BROWSER (SPA)                                 │
│  React + TS                                                            │
│  • Mic capture (MediaRecorder / Web Audio + AudioWorklet)             │
│  • Streaming STT client (WebSocket) / push-to-talk                    │
│  • Conversation UI, diff/furigana rendering, SRS review UI            │
│  • Audio playback of TTS                                              │
└───────────────┬───────────────────────────────┬──────────────────────┘
                │ HTTPS / WSS                    │
                ▼                                ▼
┌──────────────────────────────┐   ┌────────────────────────────────────┐
│        API / BFF             │   │   Realtime Voice Gateway (WS)       │
│  (Node/TS or Python/FastAPI) │   │  • brokers audio ⇄ STT provider     │
│  • Auth, profiles, sessions  │   │  • returns partial + final transcript│
│  • Tutoring orchestration    │   │  • emits end-of-sentence events      │
│  • SRS scheduling            │   └──────────────┬─────────────────────┘
│  • Calls Claude              │                  │
└───────┬───────────┬─────────┘                  │
        │           │                            ▼
        ▼           ▼                   ┌──────────────────┐
┌──────────────┐ ┌───────────────┐      │  STT provider     │
│  Postgres    │ │ Anthropic API │      │  (Japanese ASR)   │
│  (durable)   │ │  Claude       │      └──────────────────┘
│  + Redis     │ └───────────────┘      ┌──────────────────┐
│  (sessions,  │                        │  TTS provider     │
│   cache)     │                        │  (Japanese voice) │
└──────────────┘                        └──────────────────┘
        │
        ▼
┌──────────────┐
│ Object store │  (audio clips for review / debugging, opt-in)
└──────────────┘
```

**Component responsibilities**
- **SPA** — capture, render, play. Holds no secrets; all provider keys live server-side.
- **API/BFF** — the brain's orchestrator: assembles the prompt (system + learner profile + recent turns), calls Claude, persists results, schedules SRS. This is where tutoring logic lives.
- **Voice gateway** — a thin realtime service that proxies audio to the STT provider and surfaces partial/final transcripts and the end-of-sentence event to the client. Kept separate so the request/response API tier stays stateless and the long-lived audio sockets scale independently.
- **Data tier** — Postgres for durable learner/session/SRS data; Redis for live session state and Claude prompt-cache-friendly assembly; object storage for optional audio retention.

> Keep all three providers (STT, TTS, Claude) behind **server-side adapters** with a common interface so any one can be swapped without touching the client. Voice-vendor markets move fast; don't hard-couple.

---

## 8. Voice Pipeline (STT · VAD · TTS)

Voice is the hardest and most differentiating part. Treat it as its own subsystem.

### 8.1 Capture (client)
- `getUserMedia` → `MediaRecorder` (push-to-talk) or an `AudioWorklet` streaming PCM frames over WebSocket (hands-free).
- 16 kHz mono is plenty for ASR; downsample client-side to cut bandwidth.
- Show a live level meter + partial transcript so the learner trusts the mic is working.

### 8.2 Speech-to-text (Japanese)
- **Requirement:** strong Japanese ASR, ideally with **word-level timestamps** and **confidence scores** (confidence feeds pronunciation hints and the "did they really say that?" guard).
- **Two-pass option:** cheap streaming partials for live feedback + one higher-quality final pass on the completed sentence for the correction step. The correction quality depends on transcript quality, so spend here.
- Japanese ASR returns kanji-mixed text; we generally want to evaluate the kanji-mixed form (that's what natural Japanese looks like) while still being able to show kana/furigana.
- **Provider:** select a managed Japanese ASR with streaming + timestamps. Abstract behind `SttAdapter`. (Evaluate candidates on Japanese WER, latency, streaming support, and price during Phase 0.)

### 8.3 End-of-sentence detection
- See §5. v1 = push-to-talk; v2 = VAD silence threshold + linguistic-heuristic assist.
- Expose the chosen threshold in settings; instrument false-cut rate (learner was still talking) and slow-cut rate (awkward dead air) to tune.

### 8.4 Text-to-speech (Japanese)
- **Requirement:** natural Japanese voice, controllable **speaking rate** (beginners need slower), ideally SSML or pitch control for future pitch-accent demos.
- Stream audio so the tutor starts speaking quickly (low time-to-first-audio).
- Cache TTS for repeated/static phrases (prompts, encouragement) to cut cost and latency.
- Abstract behind `TtsAdapter`.

### 8.5 Latency budget (target for a natural feel)
| Stage | Target |
|---|---|
| End-of-sentence → final transcript | < 400 ms |
| Claude correction (streamed first token) | < 800 ms |
| First TTS audio out | < 600 ms after reply text starts |
| **Perceived "my turn → tutor talks back"** | **~1.5–2.5 s** |

Stream everything: STT partials, Claude output, TTS audio. Begin TTS on the first sentence of Claude's reply rather than waiting for the full response.

---

## 9. AI / LLM Design (Claude)

The tutoring intelligence is Claude. Design the integration deliberately.

### 9.1 Model selection
| Role | Model | Why |
|---|---|---|
| **Sentence evaluation / tutoring brain** | `claude-opus-4-8` | Best reasoning for nuanced grammar/register judgment; 1M context for long sessions; strong Japanese. |
| **Cheap utility calls** (vocab gloss, furigana sanity-check, SRS card text, session summary) | `claude-haiku-4-5` | Fast and cheap for high-volume, low-difficulty calls. |
| **(Optional) mid-tier** | `claude-sonnet-4-6` | If Opus is too costly per correction at scale, Sonnet is the speed/cost/quality middle. A/B it. |

Pricing reference (per 1M tokens): Opus 4.8 **$5 in / $25 out**; Sonnet 4.6 **$3 / $15**; Haiku 4.5 **$1 / $5**.

> Default the correction call to Opus 4.8. If per-session cost is a problem at scale, route *easy* corrections to Sonnet/Haiku and reserve Opus for harder sentences — but only after measuring quality differences on a Japanese eval set.

### 9.2 The correction call — structured outputs
Each completed sentence triggers one Claude call that returns a **strict JSON object**, not free prose. Use `output_config.format` with a JSON schema (Claude's structured outputs) so the client can render diffs and the backend can seed SRS reliably.

Target schema (illustrative):

```json
{
  "type": "object",
  "properties": {
    "learner_text": { "type": "string" },
    "is_correct": { "type": "boolean" },
    "corrected_text": { "type": "string" },
    "corrected_reading_kana": { "type": "string" },
    "naturalness": { "type": "string", "enum": ["native", "natural", "understandable", "awkward", "incorrect"] },
    "errors": {
      "type": "array",
      "items": {
        "type": "object",
        "properties": {
          "span": { "type": "string" },
          "category": { "type": "string", "enum": ["particle", "conjugation", "word_choice", "word_order", "register", "transitivity", "counter", "other"] },
          "gravity": { "type": "string", "enum": ["breaking", "systematic", "naturalness", "minor"] },
          "explanation_short": { "type": "string" },
          "srs_worthy": { "type": "boolean" }
        },
        "required": ["span", "category", "gravity", "explanation_short", "srs_worthy"],
        "additionalProperties": false
      }
    },
    "tutor_reply": { "type": "string", "description": "spoken next turn that keeps the conversation going at i+1" },
    "tutor_reply_kana": { "type": "string" }
  },
  "required": ["learner_text", "is_correct", "corrected_text", "naturalness", "errors", "tutor_reply"],
  "additionalProperties": false
}
```

Notes:
- `tutor_reply` is generated in the **same call** so the tutor's spoken response is informed by the correction (one round trip → lower latency, lower cost).
- For streaming + TTS, you can run the spoken `tutor_reply` as a second lightweight streamed call if you want audio to start before the full structured object is ready — measure whether the single-call latency is acceptable first.
- Keep explanations **short and level-appropriate**; depth is controlled by the system prompt and the learner profile, not by asking for long text.

### 9.3 Adaptive thinking & effort
- Use **adaptive thinking** (`thinking: {type: "adaptive"}`) for the correction call — grammar/register judgment benefits from reasoning, and adaptive lets Claude decide depth per sentence.
- Tune **`output_config.effort`**: start at `medium` for routine corrections (good cost/quality balance), escalate to `high` only for flagged-hard cases. Sweep on a real eval set.

### 9.4 Prompt caching (big cost lever)
The system prompt (pedagogy rules, error-gravity policy, JSON contract) plus the learner profile and recent conversation are **largely stable across the many sentence-corrections in one session**. Use Claude **prompt caching**:
- Put the frozen pedagogy system prompt + learner profile first (stable prefix), `cache_control: ephemeral`.
- Append the volatile current sentence last.
- This yields ~0.1× input cost on the cached prefix across a session of many corrections — a large saving given each session is dozens of calls sharing the same preamble.
- Keep the prefix **byte-stable** (no timestamps/UUIDs in the system prompt). Inject per-turn context after the cache breakpoint.

### 9.5 Streaming
- Stream the correction call so `tutor_reply` text arrives token-by-token and TTS can start early. Default to streaming for anything user-facing/latency-sensitive.

### 9.6 Tool use (later phases)
Expose backend tools to Claude where deterministic data beats generation:
- `lookup_dictionary(term)` — authoritative readings/meanings (avoid hallucinated readings).
- `get_furigana(text)` — deterministic morphological analysis (a kana/MeCab-style service) rather than trusting the model for every reading.
- `schedule_srs_card(...)` — let the tutor explicitly enqueue review items.
- `get_learner_weaknesses()` — pull the learner's top recurring error categories to steer the next prompt.

> For furigana and dictionary readings specifically, prefer a **deterministic morphological analyzer** (server-side) as the source of truth and let Claude *teach* around it. LLM-generated kanji readings can be subtly wrong, which erodes trust fast in a language tutor.

### 9.7 Safety & correctness guardrails
- Validate Claude's JSON against the schema server-side; on parse/validation failure, retry once then degrade gracefully ("let me rephrase that") rather than showing broken output.
- Cross-check critical readings via the deterministic furigana/dictionary service.
- Handle the `refusal` stop reason defensively (unlikely for a language tutor, but check `stop_reason` before reading content).
- Never let raw model output drive irreversible actions without validation.

---

## 10. Data Model (core entities)

```
User(id, email, auth, created_at, locale, ui_language)
LearnerProfile(user_id, level_band, goals[], target_register,
               furigana_pref, romaji_pref, tts_rate, daily_goal)
Session(id, user_id, mode, scenario_id?, started_at, ended_at,
        sentence_count, correction_count, summary_json)
Turn(id, session_id, role[learner|tutor], audio_ref?, transcript,
     transcript_kana, created_at)
Correction(id, turn_id, corrected_text, naturalness, raw_model_json,
           latency_ms, model_id, token_usage_json)
ErrorEvent(id, correction_id, user_id, category, gravity, span,
           explanation, srs_worthy, created_at)
SrsCard(id, user_id, type[grammar|vocab], front, back, source_error_id?,
        ease, interval, due_at, reps, lapses, state)
SrsReview(id, card_id, user_id, grade, reviewed_at, next_due)
Scenario(id, title, goal, opening_line, level_band, rubric_json)
GrammarTopic(id, name, jlpt_band, description)   // for progress tracking
TopicMastery(user_id, topic_id, accuracy, attempts, last_seen)
```

Indexes/derived: per-user error-category rollups (for "your top issue is the を particle") and `TopicMastery` trends power the progress dashboard.

---

## 11. Backend APIs (sketch)

REST/JSON for state, WebSocket for the live voice loop.

```
POST   /auth/...                          login/signup/session
GET    /me/profile      PUT /me/profile   learner profile & prefs

POST   /sessions                          start a session (mode/scenario)
POST   /sessions/{id}/end                 finalize + get summary
GET    /sessions/{id}                     transcript + corrections

WS     /voice                             audio ⇄ partial/final transcript,
                                          end-of-sentence events
POST   /turns                             submit completed sentence →
                                          returns Correction + tutor_reply
                                          (server calls Claude)

GET    /srs/due                           cards due now
POST   /srs/review                        grade a card → reschedule

GET    /progress                          topic mastery, streaks, trends
GET    /dictionary?term=                  authoritative gloss (tool-backed)
```

The `/turns` endpoint is where the Claude correction call happens; the WS `/voice` channel feeds it the transcript.

---

## 12. Technology Stack (recommended)

| Layer | Choice | Rationale |
|---|---|---|
| Frontend | **React + TypeScript + Vite** | Mainstream, fast iteration, rich audio ecosystem |
| Audio | Web Audio API + AudioWorklet, MediaRecorder | Browser-native capture/playback |
| State/UI | Zustand/Redux, Tailwind | Lightweight, fast |
| Backend | **TypeScript (Node, Fastify/Nest)** *or* **Python (FastAPI)** | TS = one language across stack; Python = stronger NLP/morphology libs (MeCab, fugashi). Pick TS unless the team is Python-heavy. |
| Anthropic SDK | `@anthropic-ai/sdk` (TS) or `anthropic` (Python) | Official SDK |
| Realtime | WebSocket (ws / FastAPI WebSockets) | Long-lived audio sockets |
| DB | **PostgreSQL** | Relational fit for users/sessions/SRS |
| Cache/session | **Redis** | Live session state, rate limiting, cache |
| Morphology/furigana | **MeCab / fugashi / kuromoji** (server) | Deterministic readings — source of truth for furigana |
| STT | Managed Japanese ASR (adapter) | Streaming + timestamps + confidence |
| TTS | Managed Japanese TTS (adapter) | Natural voice, rate control, streaming |
| Object store | S3-compatible | Optional audio retention (opt-in) |
| Hosting | Containerized (Fly.io/Render/AWS) | Standard |

> The morphology service is worth calling out: a deterministic Japanese tokenizer (MeCab/kuromoji) gives you reliable furigana and dictionary-form lookup. This is the one place a Python sidecar earns its keep even in a TS-primary stack.

---

## 13. Roadmap / Phasing

**Phase 0 — Foundations & spike (weeks 1–3)**
- Provider bake-off: Japanese STT and TTS candidates measured on WER, latency, price, streaming.
- Vertical slice: mic → push-to-talk STT → Claude structured correction → TTS reply, end to end, single screen.
- Lock the correction JSON schema and the pedagogy system prompt v1; build a small Japanese eval set.

**Phase 1 — MVP (weeks 4–10)**
- Auth, profile, free-conversation mode, transcript + diff + furigana, mistake log, session summary.
- Prompt caching + streaming wired in. Push-to-talk only.
- Closed beta with ~20 learners.

**Phase 2 — Stickiness (weeks 11–18)**
- SRS (FSRS) from logged mistakes, scenario role-plays, progress dashboard, register switching.
- Hands-free VAD endpointing (opt-in).

**Phase 3 — Depth & reach (weeks 19+)**
- Pronunciation/pitch hints, listening drills, JLPT-aligned tracks, PWA → mobile.

---

## 14. Success Metrics

**Learning efficacy**
- Error-rate-per-sentence trend (down) on recurring grammar topics.
- Words/turn and sentences/session (up) — output growth.
- SRS retention rate; topic mastery progression.

**Engagement**
- D1/D7/D30 retention, daily streak length, sessions/week, avg session length.

**Quality/ops**
- Correction-JSON validity rate (target > 99% post-retry).
- Voice loop latency (p50/p95 of "my turn → tutor speaks").
- False end-of-sentence cut rate (target very low once VAD ships).
- Cost per active session (Claude + STT + TTS).

---

## 15. Risks & Mitigations

| Risk | Impact | Mitigation |
|---|---|---|
| **STT errors on Japanese → wrong corrections** | Tutor "corrects" something the learner didn't say | Two-pass STT, confidence gating, show transcript for confirm/edit, allow text fallback |
| **End-of-sentence mis-detection** | Interrupts learner (violates core constraint) | Ship push-to-talk first; tune VAD with real data; linguistic-heuristic only shortens the wait, never cuts |
| **LLM hallucinated kanji readings** | Erodes trust fatally for a tutor | Deterministic morphology service is source of truth for readings; Claude teaches around it |
| **Per-session AI cost** | Margins | Prompt caching (big lever), Haiku for utility calls, tiered model routing for easy vs hard corrections |
| **Latency feels robotic** | Disengagement | Stream STT/Claude/TTS; start TTS on first reply sentence; cache static TTS |
| **Over-correcting kills motivation** | Churn | Error-gravity ranking; lead with praise; correct selectively at low levels |
| **Provider lock-in / vendor churn** | Rework | Adapter interfaces for STT/TTS/LLM from day one |
| **Privacy (voice is biometric-adjacent)** | Trust/legal | Opt-in audio retention, clear data policy, regional considerations (GDPR/APPI), delete-on-request |

---

## 16. Cost Model (rough, per active session)

A session ≈ 25 learner sentences. Per correction call, the **cached** preamble (pedagogy prompt + profile + recent turns) is large but mostly cache-read; only the new sentence + reply is full-price.

- **Claude** (Opus 4.8, with prompt caching across the session): the dominant savings come from caching the stable prefix at ~0.1× input cost. Estimate per session in the low cents-to-tens-of-cents range depending on context size and effort; **measure on the real schema before committing.** Route easy corrections to Sonnet/Haiku to compress this further.
- **STT**: priced per audio-minute — typically the second-largest line.
- **TTS**: priced per character — cache static phrases to cut it.

> Action: build a cost dashboard from `token_usage_json` + provider usage from day one. Cost-per-session is a launch-gating KPI, not an afterthought.

---

## 17. Open Questions

1. **UI language for explanations** — English-only at first, or learner-selectable (Japanese-only "immersion" mode for higher levels)?
2. **Beginner on-ramp** — how much romaji/English scaffolding before pushing kana-only?
3. **Pronunciation scope** — how far to chase pitch-accent given consumer-ASR limits? (Likely Phase 3.)
4. **Monetization** — freemium (free daily minutes, paid unlimited) is the obvious shape; confirm.
5. **Single-call vs two-call** for correction + spoken reply — decide based on measured latency in Phase 0.
6. **STT/TTS vendors** — finalize after the Phase 0 bake-off.

---

## Appendix A — Claude integration notes (implementation-ready)

- **Models:** `claude-opus-4-8` (tutoring), `claude-haiku-4-5` (utility), optional `claude-sonnet-4-6` (mid-tier A/B). Use exact IDs as written.
- **Thinking:** `thinking: {type: "adaptive"}` on the correction call. `budget_tokens` is **not** supported on Opus 4.8 (400 error) — adaptive only.
- **Effort:** `output_config: {effort: "medium"}` default; escalate to `"high"` for hard cases.
- **Structured output:** `output_config: {format: {type: "json_schema", schema: ...}}` per §9.2. Validate server-side; retry once on failure.
- **No assistant prefill** on Opus 4.8 (returns 400) — use structured outputs / system prompt to shape output instead.
- **Prompt caching:** stable prefix first (`cache_control: {type: "ephemeral"}`), volatile sentence last; keep the prefix byte-stable. Verify via `usage.cache_read_input_tokens`.
- **Streaming:** stream the correction call; begin TTS on the first reply sentence.
- **Stop reasons:** check `stop_reason` before reading content; handle `refusal` gracefully.
- **`max_tokens`:** size generously for streamed replies (e.g. ~4–8k for a tutoring turn); never lowball and truncate mid-explanation.
