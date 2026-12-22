import { mutation, query } from "./_generated/server";
import type { QueryCtx } from "./_generated/server";
import { v } from "convex/values";
import { DURATION_MS, characters, decisions, evidence, messages } from "./scenario";

const MAX_PLAYERS = 8;

async function findRoom(ctx: QueryCtx, code: string) {
  return await ctx.db.query("rooms").withIndex("by_code", (q) => q.eq("code", code.toUpperCase())).unique();
}

async function findPlayer(ctx: QueryCtx, code: string, token: string) {
  const room = await findRoom(ctx, code);
  if (!room) throw new Error("Room not found");
  const players = await ctx.db.query("players").withIndex("by_room", (q) => q.eq("roomId", room._id)).take(MAX_PLAYERS);
  return { room, players, player: players.find((p) => p.token === token) };
}

export const createRoom = mutation({
  args: {},
  handler: async (ctx) => {
    const letters = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
    let code = "";
    do {
      code = Array.from({ length: 5 }, () => letters[Math.floor(Math.random() * letters.length)]).join("");
    } while (await findRoom(ctx, code));
    await ctx.db.insert("rooms", { code });
    return code;
  },
});

export const join = mutation({
  args: { code: v.string(), name: v.string(), token: v.string() },
  handler: async (ctx, { code, name, token }) => {
    const { room, players, player } = await findPlayer(ctx, code, token);
    if (player) return;
    if (players.length >= MAX_PLAYERS) throw new Error("Room is full");
    const clean = name.trim().slice(0, 24);
    if (!clean) throw new Error("Enter a name");
    await ctx.db.insert("players", { roomId: room._id, name: clean, token });
  },
});

export const start = mutation({
  args: { code: v.string(), token: v.string() },
  handler: async (ctx, { code, token }) => {
    const { room, player } = await findPlayer(ctx, code, token);
    if (!player) throw new Error("Join the room first");
    if (!room.startedAt) await ctx.db.patch(room._id, { startedAt: Date.now() });
  },
});

export const answer = mutation({
  args: { code: v.string(), token: v.string(), decisionId: v.string(), optionId: v.string() },
  handler: async (ctx, { code, token, decisionId, optionId }) => {
    const { room, player } = await findPlayer(ctx, code, token);
    if (!player) throw new Error("Join the room first");
    if (!room.startedAt || room.endedAt) throw new Error("The drill is not running");
    const elapsed = Date.now() - room.startedAt;
    const decision = decisions.find((d) => d.id === decisionId);
    if (!decision || elapsed > DURATION_MS || elapsed < decision.at * 1000) throw new Error("Not open");
    if (!decision.options.some((o) => o.id === optionId)) throw new Error("Unknown option");
    const prior = await ctx.db.query("answers").withIndex("by_room", (q) => q.eq("roomId", room._id)).take(20);
    if (prior.some((a) => a.decisionId === decisionId)) return; // first answer is final
    await ctx.db.insert("answers", { roomId: room._id, decisionId, optionId, playerName: player.name, at: Date.now() });
    if (prior.length + 1 === decisions.length) await ctx.db.patch(room._id, { endedAt: Date.now() });
  },
});

// Queries do not re-run as time passes, so the client sends a coarse clock tick.
// The tick is capped to server time, so nobody can reveal events early.
export const state = query({
  args: { code: v.string(), tick: v.number() },
  handler: async (ctx, { code, tick }) => {
    const room = await findRoom(ctx, code);
    if (!room) return null;
    const players = await ctx.db.query("players").withIndex("by_room", (q) => q.eq("roomId", room._id)).take(MAX_PLAYERS);
    const answers = await ctx.db.query("answers").withIndex("by_room", (q) => q.eq("roomId", room._id)).take(20);
    const elapsed = room.startedAt ? Math.min(tick, Date.now() - room.startedAt) / 1000 : -1;
    const over = !!room.startedAt && (!!room.endedAt || elapsed * 1000 >= DURATION_MS);

    const shown = await Promise.all(
      messages.filter((m) => m.at <= elapsed).map(async (m) => {
        const clip = await ctx.db.query("clips").withIndex("by_clipId", (q) => q.eq("clipId", m.id)).unique();
        return { id: m.id, name: characters[m.who].name, text: m.text,
          video: clip ? await ctx.storage.getUrl(clip.storageId) : null };
      }),
    );

    return {
      startedAt: room.startedAt ?? null,
      over,
      durationMs: DURATION_MS,
      players: players.map((p) => p.name),
      messages: shown,
      evidence: evidence.filter((e) => e.at <= elapsed),
      decisions: decisions.filter((d) => over || d.at <= elapsed).map((d) => {
        const a = answers.find((x) => x.decisionId === d.id);
        return {
          id: d.id, title: d.title,
          chosen: a ? { optionId: a.optionId, by: a.playerName } : null,
          options: d.options.map((o) => ({ id: o.id, label: o.label,
            result: over ? { points: o.points, why: o.why } : null })),
        };
      }),
      score: over ? decisions.reduce((sum, d) => {
        const a = answers.find((x) => x.decisionId === d.id);
        return sum + (d.options.find((o) => o.id === a?.optionId)?.points ?? 0);
      }, 0) : null,
    };
  },
});
