// Every room anyone opened, for the owner only: finished, left midway, or never started.
// Nothing extra is collected for this. It is read from the moves the game saves anyway.
import { v } from "convex/values";
import type { Doc } from "./_generated/dataModel";
import { query } from "./_generated/server";
import type { QueryCtx } from "./_generated/server";
import { isOwner } from "./owner";
import { durationOf } from "./scenario";
import { decisionsFor, kind, levelOf } from "./score";

const mins = (s: number) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, "0")}`;

// How far a team got, when it last did anything, and whether it played to the end.
async function progress(ctx: QueryCtx, room: Doc<"rooms">, players: Doc<"players">[]) {
  const id = kind(room);
  if (id === "duel" || id === "box") {
    let lastAt = 0;
    for (const side of ["red", "blue"] as const) {
      const last = await ctx.db.query("terminal").withIndex("by_room_side", (q) => q.eq("roomId", room._id).eq("side", side))
        .order("desc").filter((q) => q.neq(q.field("by"), "")).first();
      lastAt = Math.max(lastAt, last?._creationTime ?? 0);
    }
    if (id === "box") {
      const b = (await ctx.db.query("boxes").withIndex("by_room", (q) => q.eq("roomId", room._id)).unique())?.box;
      const n = b?.flags.length ?? 0;
      return { lastAt, done: !!b?.done, reached: b?.done ? `${n} of 5 flags` : b ? `${n} of 5 flags${b.host ? `, on ${b.host}` : ", still outside"}` : "" };
    }
    const w = (await ctx.db.query("matches").withIndex("by_room", (q) => q.eq("roomId", room._id)).unique())?.world;
    const sides = new Set(players.map((p) => p.side ?? "blue"));
    const parts = w ? [sides.has("red") && `copied ${Math.floor(w.copied)}%`, sides.has("blue") && `defended for ${mins(w.t)}`].filter(Boolean).join(", ") : "";
    return { lastAt, done: false, reached: parts && parts[0].toUpperCase() + parts.slice(1) };
  }
  const answers = await ctx.db.query("answers").withIndex("by_room", (q) => q.eq("roomId", room._id)).take(8);
  const vote = await ctx.db.query("votes").withIndex("by_room", (q) => q.eq("roomId", room._id)).order("desc").first();
  return {
    lastAt: Math.max(0, vote?._creationTime ?? 0, ...answers.map((a) => a._creationTime)),
    done: !!room.endedAt, // a story room only ends early when its last decision is made
    reached: room.endedAt ? "Every decision made" : `${answers.length} of ${decisionsFor(room).length} decisions`,
  };
}

export const list = query({
  args: { key: v.string(), rooms: v.number() },
  handler: async (ctx, { key, rooms }) => {
    if (!(await isOwner(key))) return null;
    const limit = Math.min(200, Math.max(1, rooms));
    const latest = await ctx.db.query("rooms").order("desc").take(limit + 1);
    let nameless = 0;
    const sessions = [];
    for (const room of latest.slice(0, limit)) {
      const players = await ctx.db.query("players").withIndex("by_room", (q) => q.eq("roomId", room._id)).take(8);
      if (!players.length) { nameless++; continue; }
      const names = players.filter((p) => p.listed !== false).map((p) => p.name);
      const base = {
        id: room._id, names, others: players.length - names.length, scenario: kind(room), level: levelOf(room), openedAt: room._creationTime,
        startedAt: room.startedAt ?? null, endsAt: null as number | null, lastAt: 0, done: false, reached: "", results: [] as { won: boolean; score: number; side: "red" | "blue" | null }[],
      };
      if (room.startedAt) {
        const results = await ctx.db.query("results").withIndex("by_room", (q) => q.eq("roomId", room._id)).take(2);
        Object.assign(base, await progress(ctx, room, players), {
          endsAt: room.endedAt ?? room.startedAt + durationOf(kind(room), levelOf(room)),
          results: results.map((r) => ({ won: r.won, score: r.score, side: r.side ?? null })),
        });
      }
      sessions.push(base);
    }
    return { sessions, nameless, more: latest.length > limit && limit < 200 };
  },
});

// Play now asks for no names, so these are only counts.
export const quick = query({
  args: { key: v.string() },
  handler: async (ctx, { key }) => {
    if (!(await isOwner(key))) return null;
    const runs = await ctx.db.query("sprints").order("desc").take(1000);
    const over = runs.filter((r) => r.won !== undefined);
    const lost = over.filter((r) => !r.won);
    const tried = (r: Doc<"sprints">) => r.step > 0 || r.misses.length > 0;
    return {
      started: runs.length, caught: over.length - lost.length,
      untouched: lost.filter((r) => !tried(r)).length,
      stuck: [0, 1, 2].map((step) => lost.filter((r) => tried(r) && r.step === step).length),
    };
  },
});
