// The scoreboard, for the owner only. One result is saved for each team that finished a game.
import { v } from "convex/values";
import { internal } from "./_generated/api";
import type { Doc, Id } from "./_generated/dataModel";
import { internalMutation, query } from "./_generated/server";
import type { MutationCtx } from "./_generated/server";
import { boxScore } from "./box";
import { durationOf, scenarios, type ScenarioId } from "./scenario";
import { decisionsFor, kind, levelOf, storyScore } from "./score";
import { DUEL_S } from "./sim";

type Entry = Pick<Doc<"results">, "won" | "close" | "score" | "note" | "side" | "picks"> & { players: Doc<"players">[] };
const mins = (s: number) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, "0")}`;

// Works out how a finished game went. A team that never did anything gets no result.
async function entriesFor(ctx: MutationCtx, room: Doc<"rooms">): Promise<Entry[]> {
  const players = await ctx.db.query("players").withIndex("by_room", (q) => q.eq("roomId", room._id)).take(8);
  const id = kind(room);

  if (id === "duel") {
    const w = (await ctx.db.query("matches").withIndex("by_room", (q) => q.eq("roomId", room._id)).unique())?.world;
    if (!w?.winner) return [];
    const entries: Entry[] = [];
    for (const side of ["red", "blue"] as const) {
      const team = players.filter((p) => (p.side ?? "blue") === side);
      const typed = await ctx.db.query("terminal").withIndex("by_room_side", (q) => q.eq("roomId", room._id).eq("side", side))
        .filter((q) => q.neq(q.field("by"), "")).first();
      if (!team.length || !typed) continue;
      const won = w.winner === side;
      const copied = Math.floor(w.copied);
      const held = Math.min(99, Math.floor((w.t / DUEL_S) * 100));
      entries.push(side === "red"
        ? { players: team, side, won, score: won ? 100 : Math.min(99, copied), close: !won && (copied >= 40 || !!w.vault?.open), note: won ? `Took the database in ${mins(w.t)}` : `Copied ${copied}% of the database` }
        : { players: team, side, won, score: won ? w.uptime : held, close: !won && held >= 60, note: won ? `Kept ${w.uptime}% uptime` : `Held out for ${mins(w.t)} of ${mins(DUEL_S)}` });
    }
    return entries;
  }

  if (id === "box") {
    const b = (await ctx.db.query("boxes").withIndex("by_room", (q) => q.eq("roomId", room._id)).unique())?.box;
    if (!b || !b.log.length) return [];
    const won = b.done;
    const flags = b.flags.length;
    return [{ players, won, score: boxScore(b), close: !won && flags >= 3, note: won ? "All five flags" : flags === 5 ? "All five flags, no report" : `${flags} of 5 flags` }];
  }

  const answers = await ctx.db.query("answers").withIndex("by_room", (q) => q.eq("roomId", room._id)).take(8);
  if (!answers.length) return [];
  const { score, bars, board, picked } = storyScore(room, answers, true);
  const decisions = decisionsFor(room);
  const picks = board ? undefined : decisions.filter((d) => picked(d.id)).map((d) => ({ id: d.id, right: picked(d.id)?.points === 25 }));
  const right = picks?.filter((p) => p.right).length;
  return [{
    players, score, picks, won: score >= bars[0], close: score < bars[0] && score >= bars[1],
    note: picks ? `${right} of ${decisions.length} calls right` : score >= bars[0] ? "Company still standing" : `${bars[0] - score} points short of safe`,
  }];
}

export async function record(ctx: MutationCtx, roomId: Id<"rooms">, at = Date.now()) {
  const room = await ctx.db.get("rooms", roomId);
  if (!room?.startedAt) return;
  if (await ctx.db.query("results").withIndex("by_room", (q) => q.eq("roomId", roomId)).first()) return;
  const usedMs = Math.min(at - room.startedAt, durationOf(kind(room), levelOf(room)));
  for (const { players, ...rest } of await entriesFor(ctx, room)) {
    await ctx.db.insert("results", {
      ...rest, roomId, at, scenario: kind(room), level: levelOf(room), used: Math.round(usedMs / 1000), size: players.length,
      names: players.filter((p) => p.listed !== false).map((p) => p.name),
    });
  }
}

// Booked when a decision room starts, because nothing else happens there when the clock runs out.
export const timeUp = internalMutation({
  args: { roomId: v.id("rooms") },
  handler: async (ctx, { roomId }) => { await record(ctx, roomId); },
});

// Adds results for games that ended before the scoreboard existed. Safe to run again.
export const catchUp = internalMutation({
  args: { cursor: v.optional(v.union(v.string(), v.null())) },
  handler: async (ctx, { cursor }) => {
    const page = await ctx.db.query("rooms").paginate({ cursor: cursor ?? null, numItems: 25 });
    for (const room of page.page) {
      if (!room.startedAt) continue;
      const end = room.endedAt ?? room.startedAt + durationOf(kind(room), levelOf(room));
      if (end <= Date.now()) await record(ctx, room._id, end);
    }
    if (!page.isDone) await ctx.scheduler.runAfter(0, internal.results.catchUp, { cursor: page.continueCursor });
  },
});

// The key itself is not in this repository. It is 128 random bits, so its hash gives nothing away.
const OWNER = "d66090275880f19f9fc45932797e0c8aee443ce7459a53edf93ad7deb07cddaa";
async function isOwner(key: string) {
  const bytes = new Uint8Array(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(key)));
  return [...bytes].map((b) => b.toString(16).padStart(2, "0")).join("") === OWNER;
}

const LATEST = 1000;
const TOP = 10;

export const board = query({
  args: { key: v.string() },
  handler: async (ctx, { key }) => {
    if (!(await isOwner(key))) return null;
    // To leave a result off the lists, set hidden to true on its row in the Convex dashboard.
    const all = await ctx.db.query("results").order("desc").take(LATEST);
    const rank = (a: Doc<"results">, b: Doc<"results">) => Number(b.won) - Number(a.won) || b.score - a.score || a.used - b.used;
    // How far along the way to winning. The boardroom is won at 70, not 100.
    const near = (r: Doc<"results">) => Math.min(99, Math.round(r.scenario === "board" ? (r.score / 70) * 100 : r.score));
    const row = async (r: Doc<"results">) => {
      // Read from the players, so games saved while the page was public have names too.
      const players = await ctx.db.query("players").withIndex("by_room", (q) => q.eq("roomId", r.roomId)).take(8);
      const names = players.filter((p) => p.listed !== false && (!r.side || (p.side ?? "blue") === r.side)).map((p) => p.name);
      return {
        id: r._id, names, others: Math.max(0, r.size - names.length), scenario: r.scenario, side: r.side ?? null,
        level: r.level, won: r.won, score: r.score, note: r.note, used: r.used, near: near(r),
      };
    };
    const seen = all.filter((r) => !r.hidden);
    const ids = Object.keys(scenarios) as ScenarioId[];
    const tally = new Map<string, { scenario: ScenarioId; title: string; right: number; games: number }>();
    for (const r of all) for (const p of r.picks ?? []) {
      const key = `${r.scenario} ${p.id}`;
      const t = tally.get(key) ?? { scenario: r.scenario, title: scenarios[r.scenario].decisions.find((d) => d.id === p.id)?.title ?? "", right: 0, games: 0 };
      t.games++; if (p.right) t.right++;
      tally.set(key, t);
    }
    return {
      games: all.length,
      players: all.reduce((n, r) => n + r.size, 0),
      won: all.filter((r) => r.won).length,
      hours: all.reduce((n, r) => n + r.used, 0) / 3600,
      rooms: ids.map((id) => {
        const mine = all.filter((r) => r.scenario === id);
        return { id, games: mine.length, won: mine.filter((r) => r.won).length, close: mine.filter((r) => r.close).length };
      }),
      close: await Promise.all(seen.filter((r) => r.close).sort((a, b) => near(b) - near(a) || b.at - a.at).slice(0, 8).map(row)),
      top: await Promise.all(ids.map(async (id) => ({ id, rows: await Promise.all(seen.filter((r) => r.scenario === id && r.score > 0).sort(rank).slice(0, TOP).map(row)) }))),
      hard: [...tally.values()].filter((t) => t.right < t.games).sort((a, b) => a.right / a.games - b.right / b.games || b.games - a.games).slice(0, 5),
    };
  },
});
