let audioCtx: AudioContext | null = null;

function getContext(): AudioContext | null {
  if (typeof window === 'undefined') return null;
  const Ctx =
    window.AudioContext ||
    (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
  if (!Ctx) return null;
  if (!audioCtx) {
    audioCtx = new Ctx();
  }
  if (audioCtx.state === 'suspended') {
    audioCtx.resume().catch(() => {});
  }
  return audioCtx;
}

function playTone(
  freq: number,
  durationMs: number,
  type: OscillatorType = 'triangle',
  gainPeak = 0.08,
  delayMs = 0
): void {
  const ctx = getContext();
  if (!ctx) return;

  const start = ctx.currentTime + delayMs / 1000;
  const end = start + durationMs / 1000;

  const osc = ctx.createOscillator();
  const gain = ctx.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(freq, start);

  gain.gain.setValueAtTime(0.0001, start);
  gain.gain.exponentialRampToValueAtTime(gainPeak, start + 0.015);
  gain.gain.exponentialRampToValueAtTime(0.0001, end);

  osc.connect(gain);
  gain.connect(ctx.destination);
  osc.start(start);
  osc.stop(end + 0.02);
}

export const gameSfx = {
  roll() {
    playTone(260, 55, 'square', 0.04, 0);
    playTone(320, 55, 'square', 0.04, 70);
    playTone(390, 75, 'triangle', 0.06, 140);
  },
  move() {
    playTone(460, 70, 'triangle', 0.06, 0);
    playTone(580, 70, 'triangle', 0.05, 55);
  },
  hop() {
    playTone(390, 48, 'triangle', 0.055, 0);
    playTone(520, 38, 'sine', 0.03, 28);
  },
  six() {
    playTone(523, 90, 'triangle', 0.08, 0);
    playTone(659, 90, 'triangle', 0.08, 80);
    playTone(784, 150, 'triangle', 0.09, 160);
  },
  capture() {
    playTone(220, 120, 'sawtooth', 0.06, 0);
    playTone(150, 180, 'sawtooth', 0.06, 90);
  },
  home() {
    playTone(587, 90, 'triangle', 0.08, 0);
    playTone(740, 90, 'triangle', 0.08, 85);
    playTone(880, 180, 'triangle', 0.09, 170);
  },
  win() {
    playTone(523, 120, 'triangle', 0.09, 0);
    playTone(659, 120, 'triangle', 0.09, 110);
    playTone(784, 120, 'triangle', 0.09, 220);
    playTone(1046, 320, 'triangle', 0.1, 330);
  },
};
