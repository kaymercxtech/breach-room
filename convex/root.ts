// Zero to root: the whole team shares one shell. The puzzle itself is in box.ts.
import { internal } from "./_generated/api";
import { internalMutation, mutation, query } from "./_generated/server";
import type { QueryCtx } from "./_generated/server";
import type { Id } from "./_generated/dataModel";
import { v } from "convex/values";
import { boxPrompt, boxScore, flagInfo, lureResult, runBox } from "./box";
import { findRoom } from "./game";
import { labIn, send, sleep, spent, wake } from "./lab";
import { record } from "./results";
import { characters, scenarios } from "./scenario";

const LURE_MS = 12_000;
const WAKE_MS = 45_000; // how long a team waits for the real machine before it gets the simulated one
// These belong to the game. On the real machine, everything else goes to its own shell.
const GAME = new Set(["help", "brief", "flags", "hint", "clean", "report", "ssh", "hosts", "site", "dns", "staff", "posts", "relay", "domain", "page", "listen", "lure"]);
const MAX_LINES = 60;
const boxIn = (ctx: QueryCtx, roomId: Id<"rooms">) =>
  ctx.db.query("boxes").withIndex("by_room", (q) => q.eq("roomId", roomId)).unique();
const playersIn = (ctx: QueryCtx, roomId: Id<"rooms">) =>
  ctx.db.query("players").withIndex("by_room", (q) => q.eq("roomId", roomId)).take(8);

export const command = mutation({
  args: { code: v.string(), token: v.string(), line: v.string() },
  handler: async (ctx, { code, token, line }) => {
    const room = await findRoom(ctx, code);
    if (!room) throw new Error("Room not found");
    const player = (await playersIn(ctx, room._id)).find((p) => p.token === token);
    if (!player) throw new Error("Join the room first");
    const doc = await boxIn(ctx, room._id);
    const clean = line.trim().slice(0, 160);
    if (!clean || !doc || room.endedAt || !room.startedAt) return;
    const box = doc.box;
    const prompt = boxPrompt(box);
    const say = (out: string) => ctx.db.insert("terminal", { roomId: room._id, side: "red", by: player.name, prompt, line: clean, out, kind: "plain" });
    const word = clean.split(/\s+/)[0].toLowerCase();
    let lab = await labIn(ctx, room._id);
    if (lab?.state === "live" && spent(lab)) { await sleep(ctx, lab, "Used up its commands"); lab = null; }
    if (box.host === "vault" && lab?.state === "live" && !GAME.has(word)) {
      if (word === "exit" || word === "logout") return void await say("Type ssh build to go back.");
      if (lab.busyUntil > Date.now()) return void await say("vault is still busy with the last command.");
      return await send(ctx, lab, await say("..."), clean, player.name);
    }
    const from = box.host;
    if (from === "build" && box.hasKey && /^ssh (\S+@)?vault$/i.test(clean) && lab?.state === "starting" && Date.now() - lab._creationTime < WAKE_MS) {
      return void await say("vault is waking up. Try again in a few seconds.");
    }
    const out = runBox(box, clean, player.name, Math.round((Date.now() - room.startedAt) / 1000));
    if (box.host === "build" && box.user === "root" && !lab) await wake(ctx, room._id);
    if (from !== "vault" && box.host === "vault" && lab) {
      if (lab.state === "ready" || lab.state === "live") {
        if (lab.state === "ready") await ctx.db.patch("labs", lab._id, { state: "live" });
        if (lab.cwd) box.cwd = lab.cwd;
        if (lab.seal === "sudo") { box.user = "keeper"; out.text = "The key fits. You are on vault, as keeper. Remember the letter."; }
        out.text += "\nThis one is a real Linux computer, sealed off from the internet. Any command works here: find, grep, awk, python3 if it is there.";
      } else await sleep(ctx, lab, lab.note || "Not ready in time");
    }
    await ctx.db.insert("terminal", { roomId: room._id, side: "red", by: player.name, prompt, line: clean, out: out.text, kind: out.kind });
    await ctx.db.patch("boxes", doc._id, { box });
    if (out.reply) await ctx.scheduler.runAfter(LURE_MS, internal.root.reply, { roomId: room._id });
    if (box.done) {
      await ctx.db.patch("rooms", room._id, { endedAt: Date.now() });
      await record(ctx, room._id);
      if (lab) await sleep(ctx, lab, "Game finished");
    }
  },
});

export const reply = internalMutation({
  args: { roomId: v.id("rooms") },
  handler: async (ctx, { roomId }) => {
    const room = await ctx.db.get("rooms", roomId);
    const doc = await boxIn(ctx, roomId);
    if (!doc || !room?.startedAt || room.endedAt) return;
    const out = lureResult(doc.box);
    if (!out) return;
    const at = Math.round((Date.now() - room.startedAt) / 1000);
    doc.box.log = doc.box.log.map((l) => (l.at < 0 ? { ...l, at } : l));
    await ctx.db.insert("terminal", { roomId, side: "red", by: "", line: "", out: out.text, kind: out.kind });
    await ctx.db.patch("boxes", doc._id, { box: doc.box });
  },
});

export const timeUp = internalMutation({
  args: { roomId: v.id("rooms") },
  handler: async (ctx, { roomId }) => {
    const room = await ctx.db.get("rooms", roomId);
    if (!room || room.endedAt) return;
    await ctx.db.patch("rooms", roomId, { endedAt: Date.now() });
    await record(ctx, roomId);
    const lab = await labIn(ctx, roomId);
    if (lab) await sleep(ctx, lab, "Time ran out");
  },
});

export const view = query({
  args: { code: v.string(), token: v.string() },
  handler: async (ctx, { code, token }) => {
    const room = await findRoom(ctx, code);
    if (!room) return null;
    const me = (await playersIn(ctx, room._id)).find((p) => p.token === token);
    const doc = await boxIn(ctx, room._id);
    if (!me || !doc) return null;
    const b = doc.box;
    const has = (id: string) => b.flags.some((f) => f.id === id);
    const rows = await ctx.db.query("terminal")
      .withIndex("by_room_side", (q) => q.eq("roomId", room._id).eq("side", "red")).order("desc").take(MAX_LINES);
    const calls = ["x1", ...(b.host ? ["x2"] : []), ...(b.user === "root" || b.host === "vault" ? ["x3"] : [])];
    const reached = (h: string) => b.host === h || (h === "front" && b.host !== "") || (h === "build" && b.host === "vault");

    return {
      side: "red" as const,
      level: b.level,
      prompt: boxPrompt(b),
      machines: b.host
        ? [["front", "10.20.0.14"], ["build", "10.20.0.30"], ["vault", "10.20.0.99"]].filter(([h]) => b.mapped || h === "front")
            .map(([id, ip]) => ({ id, ip, label: b.host === id ? "yours" : reached(id) ? "door left" : "" }))
        : [],
      gauges: [{ name: "Flags", value: b.flags.length * 20 }],
      facts: b.host
        ? [`You are ${b.user} on ${b.host}`, `Points lost: ${b.lost}`]
        : [`Address: ${b.relay ? "ready" : "none"}`, `Domain: ${b.domain || "none"}`, `Page: ${b.page ? "up" : "none"}`, `Listener: ${b.listening ? "on" : "off"}`, `Points lost: ${b.lost}`],
      scripts: [] as string[],
      calls: calls.map((id) => {
        const m = scenarios.box.messages.find((x) => x.id === id)!;
        return { id: m.id, who: m.who, text: m.text, name: characters[m.who].name, role: characters[m.who].role };
      }),
      lines: rows.reverse().map((x) => ({ id: x._id, by: x.by, prompt: x.prompt ?? "", line: x.line, out: x.out, kind: x.kind })),
      report: room.endedAt ? {
        score: boxScore(b),
        lost: b.lost,
        flags: flagInfo.map((f) => ({ ...f, by: b.flags.find((x) => x.id === f.id)?.by ?? null, got: has(f.id) })),
        used: Math.round((room.endedAt - (room.startedAt ?? room.endedAt)) / 1000),
        log: b.log,
      } : null,
    };
  },
});
