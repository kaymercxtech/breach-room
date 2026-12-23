// Zero to root: the whole team shares one shell. The puzzle itself is in box.ts.
import { internal } from "./_generated/api";
import { internalMutation, mutation, query } from "./_generated/server";
import type { QueryCtx } from "./_generated/server";
import type { Id } from "./_generated/dataModel";
import { v } from "convex/values";
import { boxPrompt, boxScore, flagInfo, lureResult, runBox } from "./box";
import { findRoom } from "./game";
import { record } from "./results";
import { characters, scenarios } from "./scenario";

const LURE_MS = 12_000;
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
    const out = runBox(box, clean, player.name, Math.round((Date.now() - room.startedAt) / 1000));
    await ctx.db.insert("terminal", { roomId: room._id, side: "red", by: player.name, prompt, line: clean, out: out.text, kind: out.kind });
    await ctx.db.patch("boxes", doc._id, { box });
    if (out.reply) await ctx.scheduler.runAfter(LURE_MS, internal.root.reply, { roomId: room._id });
    if (box.done) {
      await ctx.db.patch("rooms", room._id, { endedAt: Date.now() });
      await record(ctx, room._id);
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
    const calls = ["x1", ...(b.host ? ["x2"] : []), ...(b.user === "root" ? ["x3"] : [])];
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
