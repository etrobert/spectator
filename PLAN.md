# Spectator — Plan

A dance performance piece where a laptop faces the audience, watches them
through its camera, and runs a vision-capable AI that describes what it sees and
converses out loud in real time. The performer (Étienne) can talk with it live.

The project is named **Spectator** — a name that describes what the thing _does_
(watches) and reads as a sentient presence rather than an object. The character
itself is not named "Spectator"; it remains unnamed for now.

This document is the spec we arrived at by working down the decision tree
together. It is intentionally scoped: **0.1 is deliberately tiny**; everything
else is roadmap.

---

## Vision (the full idea)

Not just a _describer_ — an **agent that perceives, converses, and eventually
acts**:

- Sees the audience via the laptop's built-in webcam.
- Speaks aloud, in a chosen character, about what it perceives.
- Holds a real two-way voice conversation with the performer (low latency,
  interruptible).
- Can be told to take on autonomous behaviours ("watch the audience and guide my
  dance based on what they do").
- Could eventually **control external systems** — music and/or lighting —
  turning perception into action on stage.

The persona is the message: the character it speaks in is the main artistic
lever.

---

## Chosen stack

- **Brain:** Google **Gemini 3.1 Flash Live Preview** — one WebSocket carries
  live video in + two-way voice (speech in / speech out), with native
  turn-taking and barge-in (you can interrupt it).
- **Form:** a **single browser page**, run on the Mac (`aaron`).
  - Browser natively handles camera + mic (`getUserMedia`), audio playback, and
    a full-screen display via CSS. Gemini Live has a JS SDK that connects from
    the page.
- **Repository:** its **own repo**, separate from the `setup` dotfiles repo.
  Lives at `~/work/spectator`, to be `git init`'d and pushed when ready.

### Why cloud, not local

A fully-offline pipeline (Whisper STT → Qwen2.5-VL via Ollama → Piper TTS) is $0
and bulletproof for a venue, but adds 2–4s latency, no graceful interruption,
and three glued-together services. The _feel_ we're testing — snappy,
interruptible conversation — is exactly what the local pipeline cannot
demonstrate. So: cloud now; treat offline-for-the-venue as a later port decision
once the piece is worth it.

### Cost (not a constraint)

Per Google's published Live API rates for `gemini-3.1-flash-live-preview`: video
in ~$0.002/min, audio in ~$0.005/min, audio out ~$0.018/min.

- ~20-min performance: **$0.30–0.50**
- ~2-hour rehearsal: **$2–3**
- ~100 hrs total dev+rehearsal+shows: **~$100–150**

A free dev tier exists for prototyping. (Preview pricing; will change at GA.)

---

## Demo 0.1 — locked scope

The job of 0.1: prove **both** the artistic feel **and** that the full pipeline
actually works end-to-end (no faked legs).

| Aspect    | 0.1 decision                                                                                            |
| --------- | ------------------------------------------------------------------------------------------------------- |
| Modality  | Live video in + two-way voice, barge-in on                                                              |
| Behaviour | **Conversational only** — silent until addressed, then responds                                         |
| Persona   | An **opinionated, snarky character**, in a swappable prompt block at top of file                        |
| Voice     | A Gemini prebuilt voice (start warm, e.g. _Aoede_), swappable                                           |
| Language  | English                                                                                                 |
| Camera    | Built-in webcam; laptop faces the audience                                                              |
| Display   | Functional **dev console** (what it sees, connection/status). Pretty visuals later                      |
| Audio out | Laptop speakers; **dev with headphones** to dodge mic↔speaker echo                                      |
| Platform  | Browser page on `aaron`                                                                                 |
| API key   | Étienne supplies a Google AI Studio key; **never hardcoded** — read from a local file or prompt-on-load |

### Known technical risk (part of the "does the pipeline work" goal)

The laptop faces the audience, so its **own voice exits the speakers right next
to its mic** → potential feedback / echo that can confuse turn-taking. Browser
echo-cancellation handles mild cases; develop with **headphones**, and flag
external-speaker echo as a thing to test before any venue.

---

## Designed-in seams (stubbed in 0.1, built later)

Build the architecture so these drop in cleanly without a rewrite:

- **Tool-calling slot** — Gemini Live supports function calling, so the model
  can later invoke real actions (play a track, change lights). Home Assistant is
  already available (`hass-cli` on PATH; Hue/ESPHome) for lighting/music
  actuation.
- **Mode system** — beyond conversational. Planned future modes:
  - _Coach me_ — autonomous: every ~Ns, read the audience and give one short
    movement provocation, else quiet.
  - _Describe the room_ — autonomous periodic commentary.
  - _Quiet / shush_ — only respond when directly addressed.
  - Cadence + verbosity exposed as tunable constants.
- **Audience-facing visuals** — promote the dev console to a beautiful
  full-screen display (typography, motion); toggle between dev and performance
  views.
- **Alternate drivers** — voice is the 0.1 control method; later add
  **biosensors (e.g. heartbeat)** and/or **pre-scripted timelines** as
  additional ways to drive behaviour.
- **Offline port** — the local pipeline as a venue-reliability fallback.

---

## Decision log (the grilling, condensed)

1. **Demo's job?** → Artistic feel **and** technical viability (A&B). The
   riskiest unknown is whether the experience is compelling, not whether the
   socket connects — but 0.1 must still really do live video + two-way voice.
2. **Cloud or local?** → **Cloud / Gemini Live.** Only cloud can demonstrate the
   conversational snappiness we're testing.
3. **Browser, Python, or hybrid?** → **Browser-only.** Unifies camera, mic,
   speaker, conversation, and display in one fast-to-iterate artifact.
4. **Behaviour: narrator / responder / both?** → Hybrid is the long-term goal
   (responds when prompted; autonomous-but-instructed moments; never constantly
   talking). **0.1 = conversational only.**
5. **Scope: perceive+speak, or also act?** → **Perceive + speak now**,
   tool-calling seam designed in but stubbed. Music/lighting later.
6. **How to drive it mid-performance?** → **Voice-only** for the demo (hands
   busy dancing; most improvisational; zero extra hardware). Future: sensors,
   timelines.
7. **The screen?** → Laptop faces the public and can show something, but **0.1
   needs no interesting display** — dev console suffices. Performance visuals
   later.
8. **Persona & voice?** → A **distinct character** (it carries the message),
   specifically **opinionated and snarky**; swappable prompt block. Warm
   starting voice. English.
9. **Modes at launch?** → **Conversational only** for 0.1; add modes as we go.
10. **Where does this live?** → Its **own repo**, separate from `setup`, seeded
    at `~/work/spectator`.
11. **Name?** → **Spectator** is the **project** name — a descriptor of what the
    thing does (watches), read as a sentient presence, not an object (rejected:
    human names, and "mirror" for feeling like an object). The **character**
    itself stays unnamed for now.

---

## Next steps

1. Étienne obtains a Google AI Studio API key.
2. Build 0.1: the single browser page (camera + two-way voice + snarky persona +
   dev console), with API key read from a local file / prompt (never committed).
3. Live-tune persona and voice; sit with the feel.
4. `git init`, push as its own repo when ready.
5. Iterate toward the roadmap (modes → visuals → actuation).
