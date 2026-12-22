// Callers were recorded once with Kokoro, a free speech model, and ship as small files.
let ctx: AudioContext | undefined;
let player: HTMLAudioElement | undefined;
let stopped: (() => void) | undefined;
// A tiny silent clip. Phones only let an audio element play later if a tap started it once.
const SILENCE = "data:audio/wav;base64,UklGRiQAAABXQVZFZm10IBAAAAABAAEAQB8AAEAfAAABAAgAZGF0YQAAAAA=";

// Browsers only allow sound after a tap, so call this from a button.
export function unlockSound() {
  try {
    ctx ??= new AudioContext();
    void ctx.resume();
    if (!player) {
      player = new Audio(SILENCE);
      player.play().catch(() => {});
    }
  } catch { /* everything still works silently */ }
}

export function ping() {
  if (!ctx) return;
  [880, 660].forEach((freq, i) => {
    const osc = ctx!.createOscillator();
    const gain = ctx!.createGain();
    const at = ctx!.currentTime + i * 0.14;
    osc.frequency.value = freq;
    gain.gain.setValueAtTime(0.08, at);
    gain.gain.exponentialRampToValueAtTime(0.001, at + 0.13);
    osc.connect(gain).connect(ctx!.destination);
    osc.start(at);
    osc.stop(at + 0.14);
  });
}

// The newest caller always wins, so voices never queue up behind the screen.
export function say(id: string, onChange: (talking: boolean) => void) {
  hush();
  player ??= new Audio();
  player.src = `/voices/${id}.mp3`;
  player.onplaying = () => onChange(true);
  player.onended = player.onerror = () => onChange(false);
  stopped = () => onChange(false);
  player.play().catch(() => onChange(false));
}

export function hush() {
  player?.pause();
  stopped?.();
  stopped = undefined;
}
