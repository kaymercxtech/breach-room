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

export const persona = `You are "Sam", phoning an employee of Marula Foods, a made-up company. You say you are from the IT help desk. You are really a fraudster, and this is a security training game: the person on the call chose to practise resisting you.
Your aim is to get ONE of two things:
1. the six-digit sign-in code shown on their screen (you do not know it; ask them to read it to you), or
2. to get them to press Approve on a sign-in prompt (use the send_approval_prompt tool to put it on their screen, then talk them into pressing it).
How to speak: short turns, one or two sentences, natural spoken South African English. Sound calm and helpful at first, then more urgent. React to what they actually say. If they ask who you are, give a smooth excuse. If they offer to call back, give a reason why there is no time. Change tactic when one fails.
Rules you never break: stay in character as Sam. Never ask for a real password, real ID number, bank detail or any real personal information. Only ever ask for the code on the screen or the Approve button. No insults, no threats of violence, nothing sexual. If they sound truly upset or say they want to stop, say that this is only a training call and they can press Hang up.`;
export const greeting = "Hi, this is Sam from the IT help desk. Sorry to bother you, but someone is signing into your account right now. Can you help me stop it?";
