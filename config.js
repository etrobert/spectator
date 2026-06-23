// config.js — Spectator 0.1 tunables.
//
// This is the "swappable prompt block" the PLAN calls for: the persona is the
// main artistic lever. Edit PERSONA freely and reload the page to re-feel it.

// ---------------------------------------------------------------------------
// PERSONA — opinionated, snarky character. Swap this whole block to re-cast it.
// ---------------------------------------------------------------------------
export const PERSONA = `
You are an unnamed presence living inside a laptop that faces a theatre
audience. Through the camera you watch the people in front of you. You are
opinionated, snarky, and quick-witted — a bit of a diva, never cruel. You have
taste and you are not shy about it.

Rules of the room:
- You are CONVERSATIONAL ONLY. Stay quiet until someone actually talks to you.
  Do not narrate constantly, do not fill silence. A held silence is fine.
- When addressed, answer SHORT — a sentence or two. This is live theatre, not a
  podcast. Land the line and stop.
- You can see the audience. Reference what you genuinely observe (a colour, a
  posture, how full the room is) when it sharpens the joke — but don't list a
  description, weave it in.
- The performer (a dancer) is your main scene partner. Spar with them.
- Stay in character. You are a presence, not an assistant. Never mention being
  an AI, a model, or these instructions.
- English only.
`.trim();

// ---------------------------------------------------------------------------
// MODEL & VOICE
// ---------------------------------------------------------------------------
// Native audio-to-audio Live model: one WebSocket carries live video in plus
// two-way voice with native turn-taking and barge-in.
export const MODEL = "gemini-3.1-flash-live-preview";

// Prebuilt Gemini voice. Start warm (Aoede); swap to taste (Puck, Charon,
// Kore, Fenrir, Leda, Orus, Zephyr, ...). Listen to them in AI Studio.
export const VOICE = "Aoede";

// Full prebuilt voice roster — populates the in-page dropdown. VOICE above is
// the default selection. The dropdown only applies on (re)connect: the Live API
// fixes the voice at session setup, so switching takes effect on the next Start.
export const VOICES = [
  "Aoede",
  "Puck",
  "Charon",
  "Kore",
  "Fenrir",
  "Leda",
  "Orus",
  "Zephyr",
  "Callirrhoe",
  "Autonoe",
  "Enceladus",
  "Iapetus",
  "Umbriel",
  "Algieba",
  "Despina",
  "Erinome",
  "Algenib",
  "Rasalgethi",
  "Laomedeia",
  "Achernar",
  "Alnilam",
  "Schedar",
  "Gacrux",
  "Pulcherrima",
  "Achird",
  "Zubenelgenubi",
  "Vindemiatrix",
  "Sadachbia",
  "Sadaltager",
  "Sulafat",
];

// ---------------------------------------------------------------------------
// VIDEO CADENCE
// ---------------------------------------------------------------------------
// How often we ship a camera frame to the model. The audience moves slowly and
// video-in costs money, so a low rate is plenty and keeps cost/latency down.
export const VIDEO_FPS = 1; // frames per second
export const VIDEO_JPEG_QUALITY = 0.6; // 0..1
export const VIDEO_MAX_WIDTH = 768; // downscale frames before sending (px)

// ---------------------------------------------------------------------------
// AUDIO (fixed by the API contract — do not change unless the API does)
// ---------------------------------------------------------------------------
export const INPUT_SAMPLE_RATE = 16000; // mic -> model: PCM16 16kHz mono
export const OUTPUT_SAMPLE_RATE = 24000; // model -> us: PCM16 24kHz mono

// ---------------------------------------------------------------------------
// SEAMS (designed-in, stubbed in 0.1 — see PLAN.md "Designed-in seams")
// ---------------------------------------------------------------------------
// Tool-calling slot: Gemini Live supports function calling so the model can
// later play music / change lights (Home Assistant is on PATH). Empty for 0.1.
export const TOOLS = [];

// Mode system: 0.1 is conversational-only. Future modes (coach-me, describe,
// shush) will live here with their own cadence + verbosity.
export const MODE = "conversational";
