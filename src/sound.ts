// Free, built-in browser audio: no paid voice service and no sound files.
let ctx: AudioContext | undefined;
const speech = () => (typeof window !== "undefined" ? window.speechSynthesis : undefined);

// Browsers only allow sound after a tap, so call this from a button.
export function unlockSound() {
  try {
    ctx ??= new AudioContext();
    void ctx.resume();
    speech()?.speak(new SpeechSynthesisUtterance(""));
  } catch { /* the drill still works silently */ }
}

export function ping() {
  if (!ctx) return;
  [880, 660].forEach((freq, i) => {
    const osc = ctx!.createOscillator();
    const gain = ctx!.createGain();
    const at = ctx!.currentTime + i * 0.14;
    osc.frequency.value = freq;
    gain.gain.setValueAtTime(0.12, at);
    gain.gain.exponentialRampToValueAtTime(0.001, at + 0.13);
    osc.connect(gain).connect(ctx!.destination);
    osc.start(at);
    osc.stop(at + 0.14);
  });
}

const WOMEN = /female|samantha|karen|moira|tessa|serena|kate|zira|libby|sonia|leah/i;
const MEN = /\bmale|daniel|alex|george|ryan|luke|david|arthur/i;
const BETTER = /natural|premium|enhanced|neural|google/i;

export function say(text: string, who: "customer" | "journalist", onChange: (talking: boolean) => void) {
  const synth = speech();
  if (!synth) return;
  const u = new SpeechSynthesisUtterance(text);
  const english = synth.getVoices().filter((v) => v.lang.startsWith("en"));
  const fits = english.filter((v) => (who === "customer" ? WOMEN : MEN).test(v.name));
  const voice = fits.find((v) => BETTER.test(v.name)) ?? fits[0] ?? english.find((v) => v.default) ?? english[0];
  if (voice) u.voice = voice;
  u.pitch = who === "customer" ? 1.15 : 0.85;
  u.onstart = () => onChange(true);
  u.onend = u.onerror = () => onChange(false);
  synth.cancel(); // the newest caller talks now, not after the older ones
  synth.speak(u);
}

export const hush = () => speech()?.cancel();
