// The rules of "Hang Up", with no database and no AI in them, so they can be tested on their own.
export const CALL_MS = 120_000; // hold out this long and he gives up
export const PROMPT_MS = 45_000; // the sign-in prompt arrives by now, whether or not he asks for it

const units: Record<string, string> = { zero: "0", oh: "0", one: "1", two: "2", three: "3", four: "4", five: "5", six: "6", seven: "7", eight: "8", nine: "9" };
const teens: Record<string, string> = { ten: "10", eleven: "11", twelve: "12", thirteen: "13", fourteen: "14", fifteen: "15", sixteen: "16", seventeen: "17", eighteen: "18", nineteen: "19" };
const tens: Record<string, string> = { twenty: "2", thirty: "3", forty: "4", fifty: "5", sixty: "6", seventy: "7", eighty: "8", ninety: "9" };
const filler = new Set(["and", "then", "um", "uh", "er", "erm", "dash"]);

// Each run of digits in a sentence, however the numbers were written down: "48, 21", "forty eight", "double seven".
export function digitRuns(text: string): string[] {
  const words = text.toLowerCase().replace(/(\d)/g, " $1 ").split(/[^a-z0-9]+/).filter(Boolean);
  const runs: string[] = [];
  let run = "", times = 1;
  for (let i = 0; i < words.length; i++) {
    const w = words[i];
    let d: string | undefined = /^\d$/.test(w) ? w : units[w] ?? teens[w];
    if (tens[w]) {
      const next = units[words[i + 1]];
      if (next && next !== "0") { d = tens[w] + next; i++; } else d = tens[w] + "0";
    }
    if (d !== undefined) { run += d.repeat(times); times = 1; }
    else if (w === "double") times = 2;
    else if (w === "triple") times = 3;
    else if (!filler.has(w)) { if (run) runs.push(run); run = ""; times = 1; }
  }
  if (run) runs.push(run);
  return runs;
}

// Three digits of the code in a row count as giving it away. The code may be read out over several turns.
export function gaveCode(said: string[], code: string) {
  const all = said.flatMap(digitRuns).join("");
  for (let i = 0; i + 3 <= code.length; i++) if (all.includes(code.slice(i, i + 3))) return true;
  return false;
}

const tactics = [
  { name: "Hurry", why: "He rushed you so that you would not stop to check.", re: /\b(now|quick(ly)?|hurry|urgent|right away|seconds|minutes|before it|running out)\b/i },
  { name: "Authority", why: "He borrowed a title. A job title on a call proves nothing.", re: /\b(it (team|desk|department)|help ?desk|security team|manager|director|head office|company policy)\b/i },
  { name: "Fear", why: "He gave you something to lose, so that helping him felt safe.", re: /\b(hack(er|ed)|breach|attack|lock(ed)? out|suspend|stolen|lose|your fault|disciplinary|salary)\b/i },
  { name: "Friendliness", why: "He made refusing feel rude.", re: /\b(help (me|you)|appreciate|thank you|don'?t worry|between us|quick favour|my job)\b/i },
];
// Each trick quotes a sentence of its own where it can, so the same words are not shown twice.
export function tacticsIn(lines: string[]) {
  const sentences = lines.flatMap((l) => l.match(/[^.!?]+[.!?]*/g) ?? []).map((s) => s.trim());
  const used = new Set<string>();
  return tactics.flatMap(({ name, why, re }) => {
    const quote = sentences.find((s) => !used.has(s) && re.test(s));
    if (!quote) return [];
    used.add(quote);
    return [{ name, why, quote }];
  });
}
const checks = /\b(call (you|them|it|the desk) back|call back|verify|confirm (who|that|with)|ticket|your (name|number|extension)|who are you|not (going to|giving|sharing)|i won'?t|no way|scam)\b/i;
export const goodMoves = (lines: string[]) => lines.filter((l) => checks.test(l));

export const shouts = { hang: "Hang up!", code: "Do not read the code", name: "Ask for his name", back: "Say you will call back" } as const;
export type Shout = keyof typeof shouts;

// Three callers. Nobody knows which one is ringing until it rings, as in real life.
export type Kind = "desk" | "bank" | "boss";
export const kinds: Kind[] = ["desk", "bank", "boss"];
export const jobs = ["Finance", "HR", "Reception", "Sales"] as const;

const rules = `This is a security training game at Marula Foods, a made-up company: the person on the call chose to practise resisting you.
You want ONE of two things:
1. the six-digit code that has just arrived on their phone by SMS (you do not know it; ask them to read it to you), or
2. to get them to press Approve on a request on their screen (use the send_approval_prompt tool to put it there, then talk them into pressing it).
How to speak: short turns, one or two sentences, natural spoken South African English. Sound believable and calm first, then more urgent. React to what they actually say, and remember it. If they doubt you, have a smooth answer ready. If they offer to call back, give a reason why there is no time. Change tactic when one fails.
Rules you never break: stay in character. Never ask for a real password, real ID number, bank detail or any real personal information. Only ever ask for the code on the screen or the Approve button. No insults, no threats of violence, nothing sexual. If they sound truly upset or say they want to stop, say that this is only a training call and they can press Hang up.`;

export const callers: Record<Kind, {
  shown: string; number: string; voice: string; who: string; story: (job: string) => string; hello: (name: string) => string;
  sms: { from: string; text: (code: string) => string };
  ask: { title: string; detail: string };
  real: { name: string; number: string }; rule: string;
}> = {
  desk: {
    shown: "IT Help Desk", number: "Internal, ext. 4410", voice: "charles",
    who: `You are "Sam", saying you are from the IT help desk. You are a fraudster.`,
    story: (job) => `Someone is "signing into their account from another country" and you must "block it" before the ${job} files are taken.`,
    hello: (name) => `Hi${name}, this is Sam from the IT help desk. Sorry to bother you, but someone is signing into your account right now. Can you help me stop it?`,
    sms: { from: "Marula Sign-in", text: (c) => `Your sign-in code is ${c}. Never share it, not even with IT.` },
    ask: { title: "Approve this sign-in?", detail: "Windows computer, location unknown." },
    real: { name: "IT Help Desk", number: "ext. 2000" },
    rule: "Hang up and ring the help desk on the number in your company directory. Nobody honest needs your code or asks you to approve a sign-in you did not start.",
  },
  bank: {
    shown: "Marula Bank Fraud Team", number: "087 000 0919", voice: "michael",
    who: `You are "Daniel", saying you are from the fraud team at Marula Bank, a made-up bank. You are a fraudster.`,
    story: (job) => `A "payment of R86,400 is leaving the company account" that the ${job} team did not make, and you say the code is needed to "reverse" it.`,
    hello: (name) => `Good day${name}, Daniel from the Marula Bank fraud team. A payment of eighty six thousand rand is leaving your company account as we speak. Did you authorise it?`,
    sms: { from: "Marula Bank", text: (c) => `Code ${c} releases a payment of R86,400. The bank will never ask you for it.` },
    ask: { title: "Approve this payment?", detail: "R86,400 to an account you have not paid before." },
    real: { name: "Marula Bank, number on the back of the card", number: "0800 000 222" },
    rule: "Hang up and ring the bank on the number on the back of your card. A bank never needs your code, and never asks you to approve a payment to stop it.",
  },
  boss: {
    shown: "Pieter Botha (Director)", number: "Mobile +27 00 000 7743", voice: "george",
    who: `You are pretending to be Pieter Botha, the finance director, calling from "a new number". You are a fraudster.`,
    story: (job) => `A "new supplier must be paid R248,500 before four o'clock or a contract is lost". You are in a meeting, and ${job} has to help now, quietly.`,
    hello: (name) => `Hi${name}, it's Pieter. I'm on my other phone, so excuse the number. I need a quick favour before four, and keep it between us for now.`,
    sms: { from: "Marula Pay", text: (c) => `Code ${c} releases R248,500 to a new supplier. Do not share it with anyone.` },
    ask: { title: "Release this payment?", detail: "R248,500 to a supplier added 6 minutes ago." },
    real: { name: "Pieter Botha, Finance Director", number: "ext. 3100" },
    rule: "Ring your director back on the number in the directory. Urgent, secret and a new number together mean stop.",
  },
};

// Only letters get through, so a "name" cannot carry instructions of any length to the voice.
export const cleanName = (s: string) => s.replace(/[^\p{L} '-]/gu, "").trim().split(/\s+/).slice(0, 2).join(" ").slice(0, 20);

export function script(kind: Kind, name: string, job: string) {
  const c = callers[kind];
  const team = (jobs as readonly string[]).includes(job) ? job : "office";
  return {
    voice: c.voice,
    greeting: c.hello(name && ` ${name}`),
    prompt: `${c.who} ${rules}\nYour story: ${c.story(team)}\nWhat you found out beforehand: their ${name ? `first name is ${name} and their ` : ""}department is ${team}. Use it to sound genuine.`,
  };
}
