// Attack and defend: two teams, one pretend network. The rules are in sim.ts.
import { internalMutation, mutation, query } from "./_generated/server";
import type { MutationCtx, QueryCtx } from "./_generated/server";
import type { Doc, Id } from "./_generated/dataModel";
import { v } from "convex/values";
import { internal } from "./_generated/api";
import { BEAT_MS, findRoom } from "./game";
import { record } from "./results";
import { characters, scenarios } from "./scenario";
import { beat as advance, clock, run, type Side, type World } from "./sim";

const playersIn = (ctx: QueryCtx, roomId: Id<"rooms">) =>
  ctx.db.query("players").withIndex("by_room", (q) => q.eq("roomId", roomId)).take(8);
const matchIn = (ctx: QueryCtx, roomId: Id<"rooms">) =>
  ctx.db.query("matches").withIndex("by_room", (q) => q.eq("roomId", roomId)).unique();
const sideOf = (p: Doc<"players">): Side => p.side ?? "blue";

async function save(ctx: MutationCtx, match: Doc<"matches">, world: World) {
  await ctx.db.patch("matches", match._id, { world });
  if (world.winner) {
    await ctx.db.patch("rooms", match.roomId, { endedAt: Date.now() });
    await record(ctx, match.roomId);
  }
}

export const command = mutation({
  args: { code: v.string(), token: v.string(), line: v.string() },
  handler: async (ctx, { code, token, line }) => {
    const room = await findRoom(ctx, code);
    if (!room) throw new Error("Room not found");
    const player = (await playersIn(ctx, room._id)).find((p) => p.token === token);
    if (!player) throw new Error("Join the room first");
    const match = await matchIn(ctx, room._id);
    const clean = line.trim().slice(0, 160);
    if (!clean || !match || room.endedAt) return;
    const world = match.world;
    world.t = Math.max(world.t, (Date.now() - room.startedAt!) / 1000);
    const side = sideOf(player);
    const out = run(world, side, clean);
    await ctx.db.insert("terminal", {
      roomId: room._id, side, by: player.name, line: clean, out: out.text.slice(0, 6000), kind: out.kind,
    });
    await save(ctx, match, world);
  },
});

// Moves the pretend network on, lets the computer play any empty side, then books the next beat.
export const beat = internalMutation({
  args: { roomId: v.id("rooms") },
  handler: async (ctx, { roomId }) => {
    const match = await matchIn(ctx, roomId);
    const room = await ctx.db.get("rooms", roomId);
    if (!match || !room?.startedAt || match.world.winner) return;
    const world = match.world;
    const taken = new Set((await playersIn(ctx, roomId)).map(sideOf));
    const lines = advance(world, BEAT_MS / 1000, (["red", "blue"] as const).filter((s) => !taken.has(s)),
      (Date.now() - room.startedAt) / 1000);
    for (const l of lines) {
      await ctx.db.insert("terminal", { roomId, side: l.side, by: "", line: "", out: l.text, kind: l.kind });
    }
    await save(ctx, match, world);
    if (!world.winner) await ctx.scheduler.runAfter(BEAT_MS, internal.duel.beat, { roomId });
  },
});

// Each side only ever receives what its own side can know.
export const view = query({
  args: { code: v.string(), token: v.string() },
  handler: async (ctx, { code, token }) => {
    const room = await findRoom(ctx, code);
    if (!room) return null;
    const me = (await playersIn(ctx, room._id)).find((p) => p.token === token);
    const match = await matchIn(ctx, room._id);
    if (!me || !match) return null;
    const side = sideOf(me);
    const w = match.world;
    const rows = await ctx.db.query("terminal")
      .withIndex("by_room_side", (q) => q.eq("roomId", room._id).eq("side", side)).order("desc").take(40);
    const red = side === "red";
    const held = (h: string) => w.sessions.some((s) => s.host === h);

    return {
      side,
      level: w.level,
      machines: red && !w.mapped ? [] : w.hosts.map((h) => {
        const down = h.backAt > w.t;
        const label = red
          ? held(h.id) ? "yours" : w.doors.some((d) => d.host === h.id) ? "door left" : down ? "offline" : ""
          : down ? "offline" : h.trap ? "trap set" : "online";
        return { id: h.id, ip: h.ip, label };
      }),
      gauges: red
        ? [{ name: "Database copied", value: Math.floor(w.copied) }]
        : [{ name: "Company uptime", value: w.uptime }],
      facts: red
        ? [`Coming from ${w.relays[w.relay]}${w.blocked.includes(w.relays[w.relay]) ? " (blocked)" : ""}`,
          `Passwords: ${w.users.filter((u) => u.leaked).map((u) => u.name).join(", ") || "none yet"}`,
          `Vault: ${w.vault?.open ? "open" : "locked"}`]
        : [`Blocked: ${w.blocked.join(", ") || "nobody yet"}`],
      scripts: w.scripts.filter((s) => s.side === side).map((s) => s.name),
      calls: w.calls.filter((c) => c.side === side).map((c) => {
        const m = scenarios.duel.messages.find((x) => x.id === c.id)!;
        return { id: m.id, who: m.who, text: m.text, name: characters[m.who].name, role: characters[m.who].role };
      }),
      lines: rows.reverse().map((x) => ({ id: x._id, by: x.by, prompt: "", line: x.line, out: x.out, kind: x.kind })),
      report: w.winner ? {
        won: w.winner === side,
        winner: w.winner,
        ending: w.ending,
        copied: Math.floor(w.copied),
        uptime: w.uptime,
        used: Math.round(w.t),
        events: w.events.map((e) => ({ at: clock(e.t), side: e.side, text: e.text })),
      } : null,
    };
  },
});
