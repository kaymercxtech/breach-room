// Play now: ninety seconds against the intruder, three things to spot, no name needed.
// Like everything else here it is made-up text. The answers stay on the server.
import { v } from "convex/values";
import { internal } from "./_generated/api";
import type { Doc } from "./_generated/dataModel";
import { internalMutation, mutation, query } from "./_generated/server";
import type { MutationCtx } from "./_generated/server";
import { characters } from "./scenario";

export const QUICK_MS = 90_000;
const MISS_MS = 10_000;
const RECORDS = 18_400;

const calls = [
  { id: "n1", at: 0, who: "intruder", text: "Nice shop. Give me ninety seconds, and every customer you have is mine." },
  { id: "n2", at: 0, who: "zanele", text: "That's him! Now find out what he is taking." },
  { id: "n3", at: 0, who: "zanele", text: "He is copying the customers. Throw him out!" },
  { id: "n4", at: 0, who: "intruder", text: "Well played. I will be back, and next time I bring friends." },
  { id: "n5", at: 0, who: "intruder", text: "Every customer, in ninety seconds. Thank you for your business." },
] as const;

const steps = [
  { ask: "Someone is signed in who should not be. Which line is him?", hint: "Everyone on tonight's shift works from the Johannesburg office." },
  { ask: "What is he doing that you must stop?", hint: "Follow the person you just caught." },
  { ask: "How do you throw him out?", hint: "He is already inside." },
];

const pick = <T,>(xs: T[]) => xs[Math.floor(Math.random() * xs.length)];
function shuffle<T>(xs: T[]) {
  const a = [...xs];
  for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; }
  return a;
}

function newPuzzle() {
  const [thief, mate, other, third] = shuffle(["t.mokoena", "p.naidoo", "j.botha", "l.dlamini", "r.khan", "m.jacobs"]);
  const ip = pick(["192.0.2.", "198.51.100.", "203.0.113."]) + (20 + Math.floor(Math.random() * 200)); // documentation addresses
  const line = (text: string, why: string, right = false) => ({ id: "", text, why, right });
  // The first step reads like a log, so times are added after the shuffle.
  const signIns = shuffle([
    line(`${thief} signed in from ${ip}, outside the office. Status: on leave`, `${thief} is on leave, yet signed in at two in the morning from outside the office.`, true),
    line(`${mate} signed in from Johannesburg. Status: night shift`, "Right place, right shift. That is just someone working."),
    line(`${other} typed the wrong password twice, then signed in from Johannesburg. Status: night shift`, "Clumsy, but in the office and on shift. Attackers love it when you chase this one."),
    line("backup signed in from the server room. Status: runs every night", "The backup does this every night at the same time."),
  ]).map((l, i) => ({ ...l, text: `02:1${i + 1}  ${l.text}` }));
  const doing = shuffle([
    line(`${thief} is copying the customer list to ${ip}`, `A person on leave was sending every customer to ${ip}, outside the company.`, true),
    line("backup is copying every file to the server room", "Big, but it stays inside the company and happens every night."),
    line(`${third} is printing tomorrow's roster`, "One page, on the office printer. Not him."),
    line(`${thief}'s mailbox is sending "I am on leave" replies`, "Right person, but that is only an automatic reply."),
  ]);
  const act = shuffle([
    line(`Sign ${thief} out everywhere, then lock the account`, "Signing him out ends the copy at once. Locking the account keeps him from coming back.", true),
    line(`Change ${thief}'s password`, "He is already signed in. A new password does not end that."),
    line(`Block ${ip}`, "He switches to another address in seconds and carries on."),
    line("Switch off the whole shop", "That stops him, but it also stops every sale and wipes traces you need."),
  ]);
  return [signIns, doing, act].map((lines) => lines.map((l, i) => ({ ...l, id: String(i) })));
}

const deadline = (s: Doc<"sprints">) => s.startedAt + QUICK_MS - s.misses.length * MISS_MS;
const copiedAt = (s: Doc<"sprints">, now: number) =>
  Math.min(RECORDS, Math.max(0, Math.round((RECORDS * (now - s.startedAt + s.misses.length * MISS_MS)) / QUICK_MS)));

export const start = mutation({
  args: { token: v.string() },
  handler: async (ctx, { token }) => {
    const now = Date.now();
    const id = await ctx.db.insert("sprints", { token, startedAt: now, step: 0, misses: [], puzzle: newPuzzle() });
    await ctx.scheduler.runAfter(QUICK_MS, internal.quick.timeUp, { id });
    return { id, now };
  },
});

async function lose(ctx: MutationCtx, s: Doc<"sprints">) {
  await ctx.db.patch("sprints", s._id, { won: false, copied: RECORDS, endedAt: Date.now() });
}

export const choose = mutation({
  args: { id: v.id("sprints"), token: v.string(), step: v.number(), option: v.string() },
  handler: async (ctx, { id, token, step, option }) => {
    const s = await ctx.db.get("sprints", id);
    if (!s || s.token !== token || s.endedAt || s.step !== step) return; // a late or double tap
    const now = Date.now();
    if (now >= deadline(s)) return await lose(ctx, s);
    const chosen = s.puzzle[step].find((l) => l.id === option);
    const key = `${step}:${option}`;
    if (!chosen || s.misses.includes(key)) return;
    if (chosen.right) {
      if (step + 1 < steps.length) await ctx.db.patch("sprints", id, { step: step + 1 });
      else await ctx.db.patch("sprints", id, { step: step + 1, won: true, copied: copiedAt(s, now), endedAt: now });
      return;
    }
    const next = { ...s, misses: [...s.misses, key] };
    await ctx.db.patch("sprints", id, { misses: next.misses });
    const left = deadline(next) - now;
    if (left <= 0) await lose(ctx, next);
    else await ctx.scheduler.runAfter(left, internal.quick.timeUp, { id });
  },
});

// Each miss brings the end closer and books another of these. Whichever fires first after the deadline ends it.
export const timeUp = internalMutation({
  args: { id: v.id("sprints") },
  handler: async (ctx, { id }) => {
    const s = await ctx.db.get("sprints", id);
    if (s && !s.endedAt && Date.now() >= deadline(s) - 50) await lose(ctx, s);
  },
});

export const view = query({
  args: { id: v.id("sprints"), token: v.string() },
  handler: async (ctx, { id, token }) => {
    const s = await ctx.db.get("sprints", id);
    if (!s || s.token !== token) return null;
    const over = s.won !== undefined;
    const call = calls[over ? (s.won ? 3 : 4) : s.step];
    // Only runs where somebody actually tried something count.
    const played = over ? (await ctx.db.query("sprints").order("desc").take(300)).filter((x) => x.won !== undefined && (x.step > 0 || x.misses.length > 0)) : [];
    return {
      startedAt: s.startedAt, step: s.step, misses: s.misses.length, total: QUICK_MS, missMs: MISS_MS, records: RECORDS,
      calls: [{ id: call.id, who: call.who, text: call.text, name: characters[call.who].name, role: characters[call.who].role }],
      now: over ? null : {
        ...steps[s.step],
        options: s.puzzle[s.step].map((l) => {
          const wrong = s.misses.includes(`${s.step}:${l.id}`);
          return { id: l.id, text: l.text, why: wrong ? l.why : null };
        }),
      },
      report: over ? {
        won: s.won!, copied: s.copied ?? RECORDS, used: Math.round(((s.endedAt ?? s.startedAt) - s.startedAt) / 1000),
        clues: s.puzzle.map((lines) => { const r = lines.find((l) => l.right)!; return { text: r.text, why: r.why }; }),
        played: played.length, stopped: played.filter((x) => x.won).length,
      } : null,
    };
  },
});
