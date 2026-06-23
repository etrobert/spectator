// audio-worklet.js — runs on the audio render thread.
//
// Captures mic audio, converts Float32 -> PCM16, and batches ~128ms chunks back
// to the main thread, which base64-encodes and ships them to the model. The
// AudioContext is created at 16kHz, so the samples we receive are already at
// the rate the Live API wants (PCM16 16kHz mono) — no manual resampling.

class CaptureProcessor extends AudioWorkletProcessor {
  constructor() {
    super();
    this.buffer = [];
    // ~128ms at 16kHz. Big enough to keep message rate sane, small enough to
    // stay snappy / interruptible.
    this.targetSamples = 2048;
  }

  process(inputs) {
    const channel = inputs[0]?.[0];
    if (!channel) return true;

    for (let i = 0; i < channel.length; i++) {
      this.buffer.push(channel[i]);
    }

    if (this.buffer.length >= this.targetSamples) {
      const pcm16 = new Int16Array(this.buffer.length);
      for (let i = 0; i < this.buffer.length; i++) {
        const s = Math.max(-1, Math.min(1, this.buffer[i]));
        pcm16[i] = s < 0 ? s * 0x8000 : s * 0x7fff;
      }
      // Transfer the underlying buffer to avoid a copy.
      this.port.postMessage(pcm16.buffer, [pcm16.buffer]);
      this.buffer = [];
    }

    return true;
  }
}

registerProcessor("capture-processor", CaptureProcessor);
