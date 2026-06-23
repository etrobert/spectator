# Spectator

A dance-performance piece: a laptop faces the audience, watches them through its
camera, and runs a vision + voice AI that describes what it sees and converses
out loud in real time. The performer can talk with it live.

Early prototype. See [PLAN.md](./PLAN.md) for the full design and roadmap.

## Status

**0.1 built.** A single browser page: built-in webcam + two-way voice over one
WebSocket to **Gemini 3.1 Flash Live Preview**, an opinionated/snarky persona,
barge-in, and a functional dev console (camera preview, live transcripts,
status, log). Conversational-only — silent until addressed. No build step.

## Run

You need a Google AI Studio API key with Live API access.

```sh
# from the repo root — any static server on localhost works (localhost is a
# secure context, so getUserMedia for camera + mic is allowed)
python3 -m http.server 8000
```

Open <http://localhost:8000>, paste your key in the field (it's saved to
`localStorage`, never committed) — or drop it in a gitignored `apikey.txt` next
to `index.html` and it loads automatically. Press **Start**.

**Use headphones.** The laptop faces the audience, so its own voice exits the
speakers right next to its mic — browser echo-cancellation only handles mild
cases. External-speaker echo is a known risk to test before any venue.

## Files

| File               | Role                                                         |
| ------------------ | ------------------------------------------------------------ |
| `index.html`       | Dev-console page                                             |
| `config.js`        | **Swappable persona prompt**, model, voice, cadence tunables |
| `main.js`          | Orchestration: media → Live session → playback               |
| `audio-worklet.js` | Mic capture → PCM16 16 kHz on the audio thread               |
| `styles.css`       | Dev-console styling                                          |

## Tuning

Edit `config.js` and reload. `PERSONA` is the main artistic lever; `VIDEO_FPS`
trades cost for freshness. The **voice** is an in-page dropdown (defaulting to
`VOICE` in `config.js`); pick before pressing Start — it's locked while live
because the Live API fixes the voice at session setup, so changing it means Stop
→ reselect → Start (which begins a fresh conversation).
