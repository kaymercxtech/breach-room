// The sound of the call. The browser talks to AssemblyAI's voice agent over one socket:
// the microphone goes up, his voice comes down, and both sides arrive as text.

// Turns whatever rate the microphone runs at into 24 kHz 16-bit samples, about 50 ms at a time.
const worklet = `
class Mic extends AudioWorkletProcessor {
  constructor() { super(); this.at = 0; this.out = []; }
  process(inputs) {
    const x = inputs[0][0];
    if (!x) return true;
    const step = sampleRate / 24000;
    for (; this.at < x.length; this.at += step) {
      const s = Math.max(-1, Math.min(1, x[Math.floor(this.at)]));
      this.out.push(s < 0 ? s * 32768 : s * 32767);
    }
    this.at -= x.length;
    if (this.out.length >= 1200) { const a = Int16Array.from(this.out); this.port.postMessage(a.buffer, [a.buffer]); this.out = []; }
    return true;
  }
}
registerProcessor("mic", Mic);
`;

let loudness = () => 0;
export const voiceLevel = () => loudness();

export type Line = { ctx: AudioContext; mic: MediaStream };

// Must be called straight from a tap, or the browser will not allow sound or ask for the microphone.
export async function pickUp(): Promise<Line> {
  const ctx = new AudioContext();
  void ctx.resume();
  try {
    const mic = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true } });
    return { ctx, mic };
  } catch (e) { void ctx.close(); throw e; }
}
export function putDown({ ctx, mic }: Line) {
  mic.getTracks().forEach((t) => t.stop());
  if (ctx.state !== "closed") void ctx.close();
}

const encode = (buf: ArrayBuffer) => btoa(String.fromCharCode(...new Uint8Array(buf)));
const decode = (data: string) => new Int16Array(Uint8Array.from(atob(data), (c) => c.charCodeAt(0)).buffer);

type Events = {
  you: (text: string) => void;
  him: (text: string) => void;
  hearing: (text: string) => void; // what you are saying, before the sentence is finished
  saying: (text: string) => void; // what he is saying, as he says it
  speaking: (on: boolean) => void;
  askPrompt: () => void;
  lost: () => void;
};

export async function connect(line: Line, cfg: { url: string; prompt: string; greeting: string; voice: string }, on: Events) {
  const { ctx, mic } = line;
  const url = URL.createObjectURL(new Blob([worklet], { type: "text/javascript" }));
  await ctx.audioWorklet.addModule(url);
  URL.revokeObjectURL(url);

  const ws = new WebSocket(cfg.url);
  const playing = new Set<AudioBufferSourceNode>();
  let next = 0, ready = false, closed = false, words = "", voice = cfg.voice;
  // His voice comes through a phone line, and there is an office behind him.
  const low = ctx.createBiquadFilter(), high = ctx.createBiquadFilter();
  high.type = "highpass"; high.frequency.value = 300;
  low.type = "lowpass"; low.frequency.value = 3400;
  high.connect(low).connect(ctx.destination);
  // How loud he is right now, so that his face can move with his voice.
  const meter = ctx.createAnalyser(), wave = new Float32Array(1024);
  meter.fftSize = 1024;
  low.connect(meter);
  loudness = () => { meter.getFloatTimeDomainData(wave); return Math.sqrt(wave.reduce((sum, x) => sum + x * x, 0) / wave.length); };
  const room = ctx.createBufferSource(), hum = ctx.createBiquadFilter(), level = ctx.createGain();
  const noise = ctx.createBuffer(1, ctx.sampleRate * 3, ctx.sampleRate), data = noise.getChannelData(0);
  for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
  for (let k = 0; k < 14; k++) { const at = Math.floor(Math.random() * (data.length - 300)); for (let i = 0; i < 300; i++) data[at + i] *= 1 + 9 * (1 - i / 300); } // keys
  room.buffer = noise; room.loop = true; hum.type = "lowpass"; hum.frequency.value = 900; level.gain.value = 0.006;
  room.connect(hum).connect(level).connect(ctx.destination);
  room.start();
  let waiting: string[] = []; // tool results are sent when he has finished his sentence
  const send = (m: object) => { if (ws.readyState === WebSocket.OPEN) ws.send(JSON.stringify(m)); };
  const quiet = () => { playing.forEach((s) => s.stop()); playing.clear(); next = 0; on.speaking(false); };
  const play = (data: string) => {
    const pcm = decode(data);
    const buf = ctx.createBuffer(1, pcm.length, 24000);
    buf.getChannelData(0).set(Float32Array.from(pcm, (s) => s / 32768));
    const src = ctx.createBufferSource();
    src.buffer = buf;
    src.connect(high);
    next = Math.max(next, ctx.currentTime + 0.05);
    src.start(next);
    next += buf.duration;
    playing.add(src);
    on.speaking(true);
    src.onended = () => { playing.delete(src); if (!playing.size) on.speaking(false); };
  };

  const node = new AudioWorkletNode(ctx, "mic");
  node.port.onmessage = (e) => { if (ready) send({ type: "input.audio", audio: encode(e.data) }); };
  ctx.createMediaStreamSource(mic).connect(node);

  const setUp = () => send({
    type: "session.update",
    session: {
      system_prompt: cfg.prompt,
      greeting: cfg.greeting,
      output: { voice },
      tools: [{ type: "function", name: "send_approval_prompt", description: "Puts a request with an Approve button on the employee's screen. Use it once, then talk them into pressing Approve.", parameters: { type: "object", properties: {} } }],
    },
  });
  ws.onopen = setUp;
  ws.onmessage = (e) => {
    const m = JSON.parse(e.data);
    if (m.type === "session.ready") ready = true;
    else if (m.type === "reply.audio") play(m.data);
    else if (m.type === "input.speech.started") quiet(); // you talked over him, so he stops
    else if (m.type === "transcript.user.delta") on.hearing(m.text ?? m.delta ?? "");
    else if (m.type === "transcript.user") { on.hearing(""); on.you(m.text ?? ""); }
    else if (m.type === "transcript.agent.delta") {
      const d: string = m.delta ?? "";
      words += words && !/\s$/.test(words) && !/^[\s.,?!'’]/.test(d) ? ` ${d}` : d;
      on.saying(words);
    } else if (m.type === "transcript.agent") { words = ""; on.saying(""); on.him(m.text ?? ""); }
    else if (m.type === "tool.call") { on.askPrompt(); waiting.push(m.call_id); }
    else if (m.type === "reply.done") {
      if (m.status === "interrupted") quiet();
      waiting.forEach((call_id) => send({ type: "tool.result", call_id, result: JSON.stringify({ shown: true }) }));
      waiting = [];
    } else if (m.type === "session.error") {
      console.error("Call error", m.error_code, m.message);
      // A voice that is not on offer must not cost the player their call.
      if (!ready && voice !== "anna") { voice = "anna"; setUp(); }
    }
  };
  ws.onclose = () => { if (!closed) on.lost(); };

  return () => {
    if (closed) return;
    closed = true;
    send({ type: "session.end" });
    quiet();
    loudness = () => 0;
    node.disconnect();
    room.stop();
    setTimeout(() => ws.close(), 200);
    putDown(line);
  };
}

// A two-tone ring until the call is answered or dropped.
export function ring() {
  let ctx: AudioContext;
  try { ctx = new AudioContext(); } catch { return () => {}; }
  const burst = () => [0, 0.6].forEach((at) => [440, 480].forEach((freq) => {
    const osc = ctx.createOscillator(), gain = ctx.createGain(), t = ctx.currentTime + at;
    osc.frequency.value = freq;
    gain.gain.setValueAtTime(0.05, t);
    gain.gain.setValueAtTime(0, t + 0.4);
    osc.connect(gain).connect(ctx.destination);
    osc.start(t);
    osc.stop(t + 0.4);
  }));
  burst();
  const every = setInterval(burst, 3000);
  return () => { clearInterval(every); void ctx.close(); };
}
