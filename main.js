// main.js — Spectator 0.1 orchestration.
//
// Wires the browser's camera + mic to Gemini Live and back out to the speakers,
// with a functional dev console. Single page, no build step: the SDK is loaded
// as ESM from a CDN so this runs under any static server on localhost.
//
// Pipeline:
//   mic  --AudioWorklet--> PCM16 16kHz --> session.sendRealtimeInput(audio)
//   cam  --canvas/JPEG--->               --> session.sendRealtimeInput(video)
//   model --inlineData PCM16 24kHz------> scheduled playback (barge-in aware)

import { GoogleGenAI, Modality } from "https://esm.run/@google/genai";

import {
  PERSONA,
  MODEL,
  VOICE,
  VOICES,
  TOOLS,
  VIDEO_FPS,
  VIDEO_JPEG_QUALITY,
  VIDEO_MAX_WIDTH,
  INPUT_SAMPLE_RATE,
  OUTPUT_SAMPLE_RATE,
} from "./config.js";

// --- DOM ------------------------------------------------------------------
const els = {
  status: document.getElementById("status"),
  startBtn: document.getElementById("startBtn"),
  stopBtn: document.getElementById("stopBtn"),
  video: document.getElementById("preview"),
  log: document.getElementById("log"),
  heard: document.getElementById("heard"),
  said: document.getElementById("said"),
  keyRow: document.getElementById("keyRow"),
  keyInput: document.getElementById("keyInput"),
  voice: document.getElementById("voice"),
};

// --- runtime state --------------------------------------------------------
let session = null;
let mediaStream = null;
let inputCtx = null; // 16kHz, mic capture
let outputCtx = null; // 24kHz, model playback
let workletNode = null;
let micSource = null;
let videoTimer = null;
let running = false;

// Playback scheduling / barge-in.
let nextStartTime = 0;
let scheduledSources = [];

// Rolling transcript buffers (one model turn at a time).
let heardBuf = "";
let saidBuf = "";

// --- logging --------------------------------------------------------------
function log(msg, kind = "info") {
  const line = document.createElement("div");
  line.className = `log-line log-${kind}`;
  const t = new Date().toLocaleTimeString();
  line.textContent = `${t}  ${msg}`;
  els.log.appendChild(line);
  els.log.scrollTop = els.log.scrollHeight;
}

function setStatus(text, kind = "idle") {
  els.status.textContent = text;
  els.status.className = `status status-${kind}`;
}

// --- API key (never hardcoded) -------------------------------------------
// Try a gitignored apikey.txt first; fall back to the in-page prompt field.
async function getApiKey() {
  try {
    const res = await fetch("./apikey.txt", { cache: "no-store" });
    if (res.ok) {
      const k = (await res.text()).trim();
      if (k) {
        log("API key loaded from apikey.txt", "ok");
        return k;
      }
    }
  } catch {
    /* no file served — fall through to the input field */
  }

  const fromInput = els.keyInput.value.trim();
  if (fromInput) {
    localStorage.setItem("spectator_key", fromInput);
    return fromInput;
  }

  const stored = localStorage.getItem("spectator_key");
  if (stored) {
    els.keyInput.value = stored;
    return stored;
  }

  return "";
}

// --- base64 helpers -------------------------------------------------------
function bytesToBase64(bytes) {
  let bin = "";
  const chunk = 0x8000;
  for (let i = 0; i < bytes.length; i += chunk) {
    bin += String.fromCharCode.apply(null, bytes.subarray(i, i + chunk));
  }
  return btoa(bin);
}

function base64ToBytes(b64) {
  const bin = atob(b64);
  const bytes = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
  return bytes;
}

// --- audio playback (24kHz PCM16, scheduled, interruptible) ---------------
function playAudioChunk(b64) {
  const bytes = base64ToBytes(b64);
  const pcm16 = new Int16Array(
    bytes.buffer,
    bytes.byteOffset,
    bytes.byteLength / 2,
  );
  const float32 = new Float32Array(pcm16.length);
  for (let i = 0; i < pcm16.length; i++) float32[i] = pcm16[i] / 0x8000;

  const buffer = outputCtx.createBuffer(1, float32.length, OUTPUT_SAMPLE_RATE);
  buffer.copyToChannel(float32, 0);

  const src = outputCtx.createBufferSource();
  src.buffer = buffer;
  src.connect(outputCtx.destination);

  const now = outputCtx.currentTime;
  if (nextStartTime < now) nextStartTime = now;
  src.start(nextStartTime);
  nextStartTime += buffer.duration;

  scheduledSources.push(src);
  src.onended = () => {
    scheduledSources = scheduledSources.filter((s) => s !== src);
  };
}

// Barge-in: the model said we were interrupted — drop everything queued.
function stopPlayback() {
  for (const src of scheduledSources) {
    try {
      src.stop();
    } catch {
      /* already stopped */
    }
  }
  scheduledSources = [];
  nextStartTime = 0;
}

// --- incoming server messages ---------------------------------------------
function handleMessage(message) {
  const sc = message.serverContent;
  if (!sc) {
    // Could be setupComplete, toolCall (future seam), etc.
    if (message.toolCall)
      log("toolCall received (no tools wired in 0.1)", "warn");
    return;
  }

  if (sc.interrupted) {
    stopPlayback();
    log("— interrupted (barge-in) —", "warn");
  }

  // Transcripts for the dev console.
  if (sc.inputTranscription?.text) {
    heardBuf += sc.inputTranscription.text;
    els.heard.textContent = heardBuf;
  }
  if (sc.outputTranscription?.text) {
    saidBuf += sc.outputTranscription.text;
    els.said.textContent = saidBuf;
  }

  // Audio out.
  const parts = sc.modelTurn?.parts ?? [];
  for (const part of parts) {
    if (part.inlineData?.data) playAudioChunk(part.inlineData.data);
  }

  if (sc.turnComplete) {
    if (heardBuf) log(`heard: ${heardBuf}`, "heard");
    if (saidBuf) log(`said:  ${saidBuf}`, "said");
    heardBuf = "";
    saidBuf = "";
  }
}

// --- video frame pump -----------------------------------------------------
function startVideoPump() {
  const canvas = document.createElement("canvas");
  const ctx = canvas.getContext("2d");

  const sendFrame = () => {
    if (!running || !session) return;
    const vw = els.video.videoWidth;
    const vh = els.video.videoHeight;
    if (!vw || !vh) return;

    const scale = Math.min(1, VIDEO_MAX_WIDTH / vw);
    canvas.width = Math.round(vw * scale);
    canvas.height = Math.round(vh * scale);
    ctx.drawImage(els.video, 0, 0, canvas.width, canvas.height);

    canvas.toBlob(
      async (blob) => {
        if (!blob || !running || !session) return;
        const buf = new Uint8Array(await blob.arrayBuffer());
        session.sendRealtimeInput({
          video: { data: bytesToBase64(buf), mimeType: "image/jpeg" },
        });
      },
      "image/jpeg",
      VIDEO_JPEG_QUALITY,
    );
  };

  videoTimer = setInterval(sendFrame, Math.max(200, 1000 / VIDEO_FPS));
}

// --- start / stop ---------------------------------------------------------
async function start() {
  if (running) return;

  const apiKey = await getApiKey();
  if (!apiKey) {
    setStatus("need API key", "error");
    log("No API key. Paste one in the field or add apikey.txt.", "error");
    els.keyRow.classList.add("flash");
    return;
  }

  // Voice is fixed at session setup, so we read the dropdown here (on connect)
  // and lock it for the life of the session.
  const voice = els.voice.value || VOICE;

  els.startBtn.disabled = true;
  setStatus("connecting…", "connecting");
  log(`Connecting to ${MODEL} (voice: ${voice})…`);

  try {
    // 1) Media: camera + mic. Echo cancellation on — the laptop faces the
    //    audience so its own voice exits speakers next to the mic (PLAN risk).
    //    Develop with headphones anyway.
    mediaStream = await navigator.mediaDevices.getUserMedia({
      video: { facingMode: "user" },
      audio: {
        echoCancellation: true,
        noiseSuppression: true,
        autoGainControl: true,
      },
    });
    els.video.srcObject = mediaStream;
    await els.video.play().catch(() => {});

    // 2) Audio contexts. Input at 16kHz so the worklet yields model-ready PCM.
    inputCtx = new AudioContext({ sampleRate: INPUT_SAMPLE_RATE });
    outputCtx = new AudioContext({ sampleRate: OUTPUT_SAMPLE_RATE });
    await inputCtx.audioWorklet.addModule("./audio-worklet.js");

    // 3) Connect the Live session.
    const ai = new GoogleGenAI({ apiKey });
    session = await ai.live.connect({
      model: MODEL,
      config: {
        responseModalities: [Modality.AUDIO],
        systemInstruction: PERSONA,
        speechConfig: {
          voiceConfig: { prebuiltVoiceConfig: { voiceName: voice } },
        },
        inputAudioTranscription: {},
        outputAudioTranscription: {},
        ...(TOOLS.length ? { tools: TOOLS } : {}),
      },
      callbacks: {
        onopen: () => {
          setStatus("live", "live");
          log("Session open — watching and listening.", "ok");
        },
        onmessage: handleMessage,
        onerror: (e) => log(`socket error: ${e?.message ?? e}`, "error"),
        onclose: (e) => {
          log(`socket closed: ${e?.reason ?? ""}`, "warn");
          if (running) teardown();
        },
      },
    });

    // 4) Wire mic -> worklet -> session.
    micSource = inputCtx.createMediaStreamSource(mediaStream);
    workletNode = new AudioWorkletNode(inputCtx, "capture-processor");
    workletNode.port.onmessage = (ev) => {
      if (!session) return;
      const bytes = new Uint8Array(ev.data);
      session.sendRealtimeInput({
        audio: {
          data: bytesToBase64(bytes),
          mimeType: `audio/pcm;rate=${INPUT_SAMPLE_RATE}`,
        },
      });
    };
    micSource.connect(workletNode);
    // Keep the graph pulling without echoing the mic to the speakers.
    const sink = inputCtx.createGain();
    sink.gain.value = 0;
    workletNode.connect(sink).connect(inputCtx.destination);

    running = true;
    startVideoPump();
    els.stopBtn.disabled = false;
    els.voice.disabled = true; // locked for the session — Stop to change
    els.keyRow.classList.add("hidden");
  } catch (err) {
    log(`start failed: ${err?.message ?? err}`, "error");
    setStatus("error", "error");
    els.startBtn.disabled = false;
    teardown();
  }
}

function teardown() {
  running = false;
  if (videoTimer) clearInterval(videoTimer);
  videoTimer = null;
  stopPlayback();

  try {
    workletNode?.disconnect();
    micSource?.disconnect();
  } catch {}
  try {
    session?.close();
  } catch {}
  session = null;

  mediaStream?.getTracks().forEach((t) => t.stop());
  mediaStream = null;
  inputCtx?.close();
  outputCtx?.close();
  inputCtx = outputCtx = null;

  els.startBtn.disabled = false;
  els.stopBtn.disabled = true;
  els.voice.disabled = false;
  setStatus("idle", "idle");
  log("Stopped.");
}

// --- boot -----------------------------------------------------------------
els.startBtn.addEventListener("click", start);
els.stopBtn.addEventListener("click", teardown);

// Populate the voice dropdown, defaulting to config.VOICE.
for (const name of VOICES) {
  const opt = document.createElement("option");
  opt.value = opt.textContent = name;
  els.voice.appendChild(opt);
}
els.voice.value = VOICE;
const stored = localStorage.getItem("spectator_key");
if (stored) els.keyInput.value = stored;
setStatus("idle", "idle");
log("Spectator 0.1 ready. Press Start (use headphones).");
