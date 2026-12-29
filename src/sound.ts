// Callers were recorded once with Kokoro, a free speech model, and ship as small files.
let ctx: AudioContext | undefined;
let player: HTMLAudioElement | undefined;
let stopped: (() => void) | undefined;
let later: ReturnType<typeof setTimeout> | undefined;
let lined = false;

// Callers come down a phone line: the lows and highs are cut away. Left alone on iPhones,
// where sound sent through this route goes quiet when the ringer switch is off.
function phoneLine() {
  if (lined || !ctx || ctx.state !== "running" || !player || /iPhone|iPad/.test(navigator.userAgent)) return;
  lined = true;
  const high = ctx.createBiquadFilter(), low = ctx.createBiquadFilter();
  high.type = "highpass"; high.frequency.value = 300;
  low.type = "lowpass"; low.frequency.value = 3400;
  ctx.createMediaElementSource(player).connect(high).connect(low).connect(ctx.destination);
}

// Two short rings, the double ring used here, before a new caller speaks.
function ringTwice() {
  if (!ctx) return;
  [0, 0.45].forEach((start) => [400, 450].forEach((freq) => {
    const osc = ctx!.createOscillator(), gain = ctx!.createGain();
    osc.frequency.value = freq; gain.gain.value = 0.05;
    osc.connect(gain).connect(ctx!.destination);
    osc.start(ctx!.currentTime + start);
    osc.stop(ctx!.currentTime + start + 0.3);
  }));
}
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
export function say(id: string, onChange: (talking: boolean) => void, ringFirst = false) {
  hush();
  player ??= new Audio();
  player.src = `/voices/${id}.mp3`;
  player.onplaying = () => onChange(true);
  player.onended = player.onerror = () => onChange(false);
  stopped = () => onChange(false);
  void ctx?.resume();
  phoneLine();
  const go = () => player!.play().catch(() => onChange(false));
  if (ringFirst && ctx) { ringTwice(); later = setTimeout(go, 900); } else void go();
}

export function hush() {
  clearTimeout(later);
  player?.pause();
  stopped?.();
  stopped = undefined;
}
