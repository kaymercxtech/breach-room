// "Hang Up": the browser carries the sound to AssemblyAI. Convex decides who won, shows the
// call live to anyone with the link, and after a loss runs the break-in on a throwaway machine.
import { v } from "convex/values";
import { internal } from "./_generated/api";
import type { Doc, Id } from "./_generated/dataModel";
import { action, internalAction, internalMutation, mutation, query } from "./_generated/server";
import type { MutationCtx, QueryCtx } from "./_generated/server";
import { CALL_MS, PROMPT_MS, cleanName, gaveCode, goodMoves, kinds, script, shouts, tacticsIn, type Kind, type Shout } from "./callrules";
import { API, call, remove, shell } from "./lab";

const DAY_MS = 86_400_000;
const PER_DAY = 30; // answered calls; each costs free credit
const AT_ONCE = 4;
const MAX_LINES = 80; // spoken lines in one call
const MAX_SHOUTS = 120;

const find = (ctx: QueryCtx, code: string) => ctx.db.query("calls").withIndex("by_code", (q) => q.eq("code", code)).first();
const linesOf = (ctx: QueryCtx, callId: Id<"calls">) => ctx.db.query("callLines").withIndex("by_call", (q) => q.eq("callId", callId)).take(400);
const seconds = (c: Doc<"calls">) => Math.round((Date.now() - (c.startedAt ?? Date.now())) / 1000);
const mine = async (ctx: QueryCtx, code: string, token: string) => {
  const c = await find(ctx, code);
  return c && c.token === token ? c : null;
};

async function finish(ctx: MutationCtx, c: Doc<"calls">, result: "won" | "lost" | undefined, how: NonNullable<Doc<"calls">["how"]>) {
  if (c.state === "over") return;
  await ctx.db.patch("calls", c._id, { state: "over", endedAt: Date.now(), result, how });
  if (result === "lost") await ctx.scheduler.runAfter(0, internal.calls.breakIn, { callId: c._id });
}

// The front page offers the call only once the owner says so. Until then it can be tried at /#try.
export const ready = query({ args: {}, handler: async () => !!process.env.ASSEMBLYAI_API_KEY && process.env.HANGUP_ON === "yes" });

export const create = mutation({
  args: { token: v.string() },
  handler: async (ctx, { token }) => {
    const letters = "ABCDEFGHJKMNPQRSTUVWXYZ23456789";
    let code = "";
    do code = Array.from({ length: 6 }, () => letters[Math.floor(Math.random() * letters.length)]).join("");
    while (await find(ctx, code));
    const secret = Array.from({ length: 6 }, () => Math.floor(Math.random() * 10)).join("");
    const kind = (process.env.CALL_KIND as Kind | undefined) ?? kinds[Math.floor(Math.random() * kinds.length)];
    await ctx.db.insert("calls", { code, token, secret, kind, state: "ringing" });
    return code;
  },
});

export const claim = internalMutation({
  args: { code: v.string(), token: v.string() },
  handler: async (ctx, { code, token }) => {
    const c = await mine(ctx, code, token);
    if (!c || c.state !== "ringing") return { error: "That call is over. Start a new one." as string };
    const today = await ctx.db.query("calls").withIndex("by_creation_time", (q) => q.gt("_creationTime", Date.now() - DAY_MS)).order("desc").take(600);
    const answered = today.filter((x) => x.startedAt);
    if (answered.length >= PER_DAY) return { error: "He has made all his calls for today. Try again tomorrow, or play a room." };
    if (answered.filter((x) => x.state === "live").length >= AT_ONCE) return { error: "His lines are all busy. Try again in two minutes." };
    await ctx.db.patch("calls", c._id, { state: "live", startedAt: Date.now() });
    await ctx.scheduler.runAfter(CALL_MS, internal.calls.timeUp, { callId: c._id });
    await ctx.scheduler.runAfter(PROMPT_MS, internal.calls.promptNow, { callId: c._id });
    return { error: null, kind: c.kind ?? ("desk" as Kind) };
  },
});

export const dropped = internalMutation({
  args: { code: v.string() },
  handler: async (ctx, { code }) => {
    const c = await find(ctx, code);
    if (c) await finish(ctx, c, undefined, "failed");
  },
});

// A one-time pass for this browser, so the real key never leaves the server.
async function pass(key: string): Promise<string> {
  const seconds = CALL_MS / 1000 + 30;
  const tries: [string, RequestInit][] = process.env.AAI_TOKEN_URL
    ? [[process.env.AAI_TOKEN_URL, {}]]
    : [
        [`https://agents.assemblyai.com/v1/token?expires_in_seconds=60&max_session_duration_seconds=${seconds}`, { headers: { Authorization: `Bearer ${key}` } }],
        ["https://token.assemblyai.com/v1/token", { method: "POST", headers: { Authorization: key, "Content-Type": "application/json" }, body: JSON.stringify({ product: "speech_to_speech", expires_in_seconds: 60, max_session_duration_seconds: seconds }) }],
      ];
  let last = "";
  for (const [url, init] of tries) {
    const res = await fetch(url, init);
    if (res.ok) { const { token } = await res.json(); if (token) return token; }
    last = `${res.status} ${(await res.text().catch(() => "")).slice(0, 200)}`;
  }
  throw new Error(`AssemblyAI gave no pass: ${last}`);
}

export const answer = action({
  args: { code: v.string(), token: v.string(), name: v.optional(v.string()), job: v.optional(v.string()) },
  handler: async (ctx, { name, job, ...args }): Promise<{ error: string } | { error: null; url: string; prompt: string; greeting: string; voice: string }> => {
    const key = process.env.ASSEMBLYAI_API_KEY;
    if (!key) return { error: "Calls are not switched on yet." };
    const claimed = await ctx.runMutation(internal.calls.claim, args);
    if (claimed.error !== null) return { error: claimed.error };
    try {
      const url = `${process.env.AAI_WS_URL || "wss://agents.assemblyai.com/v1/ws"}?token=${encodeURIComponent(await pass(key))}`;
      return { error: null, url, ...script(claimed.kind, cleanName(name ?? ""), job ?? "") };
    } catch (e) {
      console.error(e);
      await ctx.runMutation(internal.calls.dropped, { code: args.code });
      return { error: "The call did not connect. Try again." };
    }
  },
});

// What was said, as the caller's own browser heard it from AssemblyAI.
export const said = mutation({
  args: { code: v.string(), token: v.string(), who: v.union(v.literal("him"), v.literal("you")), text: v.string() },
  handler: async (ctx, { code, token, who, text }) => {
    const c = await mine(ctx, code, token);
    const line = text.trim().slice(0, 400);
    // A last sentence can arrive just after the call ends. It is kept for the receipt but changes nothing.
    if (!c || !line || !c.startedAt || (c.state === "over" && Date.now() - c.endedAt! > 4000)) return;
    const lines = await linesOf(ctx, c._id);
    const spoken = lines.filter((l) => l.who === "him" || l.who === "you");
    if (spoken.length >= MAX_LINES) return;
    await ctx.db.insert("callLines", { callId: c._id, at: seconds(c), who, text: line });
    if (c.state === "live" && who === "you" && gaveCode([...spoken.filter((l) => l.who === "you").map((l) => l.text), line], c.secret)) await finish(ctx, c, "lost", "code");
  },
});

export const showPrompt = mutation({
  args: { code: v.string(), token: v.string() },
  handler: async (ctx, { code, token }) => {
    const c = await mine(ctx, code, token);
    if (c?.state === "live" && !c.promptAt) await ctx.db.patch("calls", c._id, { promptAt: Date.now() });
  },
});
export const promptNow = internalMutation({
  args: { callId: v.id("calls") },
  handler: async (ctx, { callId }) => {
    const c = await ctx.db.get("calls", callId);
    if (c?.state === "live" && !c.promptAt) await ctx.db.patch("calls", callId, { promptAt: Date.now() });
  },
});
export const approve = mutation({
  args: { code: v.string(), token: v.string() },
  handler: async (ctx, { code, token }) => {
    const c = await mine(ctx, code, token);
    if (c?.state === "live" && c.promptAt) await finish(ctx, c, "lost", "approved");
  },
});
// "dropped" means the line was lost, not that they hung up, so nobody wins by it.
export const hangUp = mutation({
  args: { code: v.string(), token: v.string(), dropped: v.optional(v.boolean()) },
  handler: async (ctx, { code, token, dropped }) => {
    const c = await mine(ctx, code, token);
    if (!c) return;
    await finish(ctx, c, c.state === "live" && !dropped ? "won" : undefined, dropped ? "failed" : "hung");
  },
});
// Hanging up to ring the real number is the best move there is.
export const ringBack = mutation({
  args: { code: v.string(), token: v.string() },
  handler: async (ctx, { code, token }) => {
    const c = await mine(ctx, code, token);
    if (c?.state === "live") await finish(ctx, c, "won", "checked");
  },
});
export const timeUp = internalMutation({
  args: { callId: v.id("calls") },
  handler: async (ctx, { callId }) => {
    const c = await ctx.db.get("calls", callId);
    if (c?.state === "live") await finish(ctx, c, "won", "outlasted");
  },
});

// Watchers can only send these fixed words, so there is nothing to moderate.
export const shout = mutation({
  args: { code: v.string(), token: v.string(), shout: v.union(v.literal("hang"), v.literal("code"), v.literal("name"), v.literal("back")) },
  handler: async (ctx, { code, token, shout }) => {
    const c = await find(ctx, code);
    if (!c || c.state !== "live" || c.token === token) return;
    const crowd = (await linesOf(ctx, c._id)).filter((l) => l.who === "crowd");
    const last = crowd.filter((l) => l.by === token).at(-1);
    if (crowd.length >= MAX_SHOUTS || (last && Date.now() - last._creationTime < 2500)) return;
    await ctx.db.insert("callLines", { callId: c._id, at: seconds(c), who: "crowd", text: shouts[shout as Shout], by: token });
  },
});

export const view = query({
  args: { code: v.string(), token: v.string() },
  handler: async (ctx, { code, token }) => {
    const c = await find(ctx, code);
    if (!c) return null;
    const host = c.token === token;
    const lines = await linesOf(ctx, c._id);
    const you = lines.filter((l) => l.who === "you");
    const over = c.state === "over";
    // The line that gave it away: the first one after which the code had been said.
    const slip = c.how === "code" ? you.find((_, i) => gaveCode(you.slice(0, i + 1).map((l) => l.text), c.secret)) : undefined;
    return {
      host, state: c.state, kind: c.kind ?? ("desk" as Kind), startedAt: c.startedAt ?? null, total: CALL_MS, result: c.result ?? null, how: c.how ?? null,
      secret: host ? c.secret : null,
      prompt: !!c.promptAt,
      seconds: c.startedAt && c.endedAt ? Math.round((c.endedAt - c.startedAt) / 1000) : 0,
      lines: lines.map((l) => ({ id: l._id, at: l.at, who: l.who, text: l.text })),
      report: over && c.result ? {
        slip: slip?._id ?? null,
        tactics: tacticsIn(lines.filter((l) => l.who === "him").slice(1).map((l) => l.text)),
        good: goodMoves(you.map((l) => l.text)),
      } : null,
    };
  },
});

// ---- the break-in, shown to everyone watching ----
export const wrote = internalMutation({
  args: { callId: v.id("calls"), text: v.string() },
  handler: async (ctx, { callId, text }) => {
    const c = await ctx.db.get("calls", callId);
    if (c) await ctx.db.insert("callLines", { callId, at: seconds(c), who: "shell", text });
  },
});

const files = `
mkdir -p ~/marula && cd ~/marula
( echo "name,city,phone"; for i in $(seq 1 1840); do echo "customer-$i,made-up,000-000-0000"; done ) > customers.csv
( echo "name,salary"; for i in $(seq 1 64); do echo "staff-$i,made-up"; done ) > payroll.csv
echo "Board minutes. Invented for a training game." > board-minutes.txt
`;
const steps = [
  "whoami && uname -sr",
  "ls -l ~/marula",
  "head -n 4 ~/marula/customers.csv",
  "wc -l ~/marula/*.csv",
  "tar czf /tmp/loot.tgz -C ~ marula && ls -lh /tmp/loot.tgz",
  'for f in ~/marula/*.csv; do mv "$f" "$f.locked"; done; ls ~/marula',
];

export const breakIn = internalAction({
  args: { callId: v.id("calls") },
  handler: async (ctx, { callId }) => {
    const write = (text: string) => ctx.runMutation(internal.calls.wrote, { callId, text });
    let sandboxId = "";
    try {
      if (!process.env.DAYTONA_API_KEY) throw new Error("No DAYTONA_API_KEY in Convex");
      await write("Starting a real, throwaway Linux computer with made-up company files…");
      const begun = Date.now();
      let box = await call(`${API()}/sandbox`, "POST", { networkBlockAll: true, public: false, labels: { app: "breach-room" }, autoStopInterval: 5, autoDeleteInterval: 0, ttlMinutes: 5 });
      sandboxId = box.id;
      while (box.state !== "started" || !box.toolboxProxyUrl) {
        if (/error|fail|destroy/.test(box.state ?? "") || Date.now() - begun > 45_000) throw new Error(`The machine did not start (${box.state})`);
        await new Promise((r) => setTimeout(r, 700));
        box = await call(`${API()}/sandbox/${sandboxId}`, "GET");
      }
      const url = `${String(box.toolboxProxyUrl).replace(/\/$/, "")}/${sandboxId}`;
      await shell(url, files, 20);
      // These commands are fixed. Nothing anyone typed or said is ever run.
      for (const step of steps) {
        const out = await shell(url, step, 12);
        await write(`$ ${step}\n${out.trim()}`.slice(0, 1200));
        await new Promise((r) => setTimeout(r, 900));
      }
      await write("The machine has now been destroyed.");
    } catch (e) {
      console.error("Break-in machine", e);
      await write("The real machine could not be started this time. He would have copied the customer list, the payroll and the board minutes.");
    } finally {
      if (sandboxId) await remove(sandboxId);
    }
  },
});
