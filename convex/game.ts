import { mutation, query } from "./_generated/server";
import type { MutationCtx, QueryCtx } from "./_generated/server";
import type { Doc } from "./_generated/dataModel";
import { v } from "convex/values";
import { DURATION_MS, characters, decisions, evidence, messages } from "./scenario";

const MAX_PLAYERS = 8;

async function findRoom(ctx: QueryCtx, code: string) {
  return await ctx.db.query("rooms").withIndex("by_code", (q) => q.eq("code", code.toUpperCase())).unique();
}

async function inRoom(ctx: QueryCtx, room: Doc<"rooms">) {
  const [players, votes, answers] = await Promise.all([
    ctx.db.query("players").withIndex("by_room", (q) => q.eq("roomId", room._id)).take(MAX_PLAYERS),
    ctx.db.query("votes").withIndex("by_room", (q) => q.eq("roomId", room._id)).take(MAX_PLAYERS * decisions.length),
    ctx.db.query("answers").withIndex("by_room", (q) => q.eq("roomId", room._id)).take(decisions.length),
  ]);
  return { players, votes, answers };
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
    const room = await findRoom(ctx, code);
    if (!room) throw new Error("Room not found");
    const { players } = await inRoom(ctx, room);
    if (players.some((p) => p.token === token)) return;
    if (players.length >= MAX_PLAYERS) throw new Error("Room is full");
    const base = name.trim().slice(0, 20);
    if (!base) throw new Error("Enter a name");
    let clean = base;
    for (let n = 2; players.some((p) => p.name === clean); n++) clean = `${base} ${n}`;
    await ctx.db.insert("players", { roomId: room._id, name: clean, token });
  },
});

export const start = mutation({
  args: { code: v.string(), token: v.string() },
  handler: async (ctx, { code, token }) => {
    const room = await findRoom(ctx, code);
    if (!room) throw new Error("Room not found");
    const { players } = await inRoom(ctx, room);
    if (!players.some((p) => p.token === token)) throw new Error("Join the room first");
    if (!room.startedAt) await ctx.db.patch("rooms", room._id, { startedAt: Date.now() });
  },
});

// Checks that this player may act on this decision right now.
async function openDecision(ctx: MutationCtx, code: string, token: string, decisionId: string) {
  const room = await findRoom(ctx, code);
  if (!room) throw new Error("Room not found");
  const { players, votes, answers } = await inRoom(ctx, room);
  const player = players.find((p) => p.token === token);
  if (!player) throw new Error("Join the room first");
  if (!room.startedAt || room.endedAt) throw new Error("The drill is not running");
  const elapsed = Date.now() - room.startedAt;
  const decision = decisions.find((d) => d.id === decisionId);
  if (!decision || elapsed > DURATION_MS || elapsed + (room.skipMs ?? 0) < decision.at * 1000) {
    throw new Error("Not open");
  }
  return { room, players, player, votes, answers, decision, elapsed };
}

type Open = Awaited<ReturnType<typeof openDecision>>;

// Locks the option with the most votes. A tie goes to the player who is locking.
async function lockIn(ctx: MutationCtx, o: Open, votes: { decisionId: string; optionId: string }[], mine: string) {
  const count = (id: string) => votes.filter((x) => x.decisionId === o.decision.id && x.optionId === id).length;
  const best = Math.max(...o.decision.options.map((x) => count(x.id)));
  const optionId = count(mine) === best ? mine : o.decision.options.find((x) => count(x.id) === best)!.id;
  await ctx.db.insert("answers", {
    roomId: o.room._id, decisionId: o.decision.id, optionId, playerName: o.player.name, at: Date.now(),
  });

  if (o.answers.length + 1 === decisions.length) {
    await ctx.db.patch("rooms", o.room._id, { endedAt: Date.now() });
    return;
  }
  // Everything due so far is decided, so bring the next part of the story forward.
  const done = new Set([...o.answers.map((a) => a.decisionId), o.decision.id]);
  const next = decisions.find((d) => !done.has(d.id))!;
  const skip = o.room.skipMs ?? 0;
  const ahead = next.at * 1000 - (o.elapsed + skip);
  if (ahead > 0) await ctx.db.patch("rooms", o.room._id, { skipMs: skip + ahead });
}

export const vote = mutation({
  args: { code: v.string(), token: v.string(), decisionId: v.string(), optionId: v.string() },
  handler: async (ctx, { code, token, decisionId, optionId }) => {
    const o = await openDecision(ctx, code, token, decisionId);
    if (!o.decision.options.some((x) => x.id === optionId)) throw new Error("Unknown option");
    if (o.answers.some((a) => a.decisionId === decisionId)) return; // already locked
    const prior = o.votes.find((x) => x.playerId === o.player._id && x.decisionId === decisionId);
    if (prior) await ctx.db.patch("votes", prior._id, { optionId });
    else await ctx.db.insert("votes", { roomId: o.room._id, playerId: o.player._id, decisionId, optionId });

    const votes = [...o.votes.filter((x) => x._id !== prior?._id), { decisionId, optionId }];
    if (votes.filter((x) => x.decisionId === decisionId).length >= o.players.length) {
      await lockIn(ctx, o, votes, optionId);
    }
  },
});

// Lets the team move on without waiting for someone who is not voting.
export const lock = mutation({
  args: { code: v.string(), token: v.string(), decisionId: v.string() },
  handler: async (ctx, { code, token, decisionId }) => {
    const o = await openDecision(ctx, code, token, decisionId);
    if (o.answers.some((a) => a.decisionId === decisionId)) return;
    const mine = o.votes.find((x) => x.playerId === o.player._id && x.decisionId === decisionId);
    if (!mine) throw new Error("Vote first");
    await lockIn(ctx, o, o.votes, mine.optionId);
  },
});

// Queries do not re-run as time passes, so the client sends a coarse clock tick.
// The tick is capped to server time, so nobody can reveal events early.
export const state = query({
  args: { code: v.string(), tick: v.number(), token: v.string() },
  handler: async (ctx, { code, tick, token }) => {
    const room = await findRoom(ctx, code);
    if (!room) return null;
    const { players, votes, answers } = await inRoom(ctx, room);
    const you = players.find((p) => p.token === token);
    const real = room.startedAt ? Math.max(0, Math.min(tick, Date.now() - room.startedAt)) : -1;
    const story = room.startedAt ? (real + (room.skipMs ?? 0)) / 1000 : -1;
    const over = !!room.startedAt && (!!room.endedAt || real >= DURATION_MS);
    const nameOf = (id: string) => players.find((p) => p._id === id)?.name ?? "Someone";
    const picked = (decisionId: string) => {
      const a = answers.find((x) => x.decisionId === decisionId);
      return decisions.find((d) => d.id === decisionId)!.options.find((o) => o.id === a?.optionId);
    };

    return {
      startedAt: room.startedAt ?? null,
      over,
      durationMs: DURATION_MS,
      usedMs: room.startedAt && room.endedAt ? room.endedAt - room.startedAt : DURATION_MS,
      you: you?.name ?? null,
      players: players.map((p) => p.name),
      messages: messages.filter((m) => m.at <= story).map((m) => ({
        id: m.id, who: m.who, name: characters[m.who].name, role: characters[m.who].role, text: m.text,
      })),
      evidence: evidence.filter((e) => e.at <= story),
      decisions: decisions.filter((d) => over || d.at <= story).map((d) => {
        const a = answers.find((x) => x.decisionId === d.id);
        return {
          id: d.id, title: d.title,
          chosen: a ? { optionId: a.optionId, by: a.playerName } : null,
          yourVote: votes.find((x) => x.decisionId === d.id && x.playerId === you?._id)?.optionId ?? null,
          options: d.options.map((o) => ({
            id: o.id, label: o.label,
            voters: votes.filter((x) => x.decisionId === d.id && x.optionId === o.id).map((x) => nameOf(x.playerId)),
            result: over ? { points: o.points, why: o.why } : null,
          })),
        };
      }),
      report: over ? {
        score: decisions.reduce((sum, d) => sum + (picked(d.id)?.points ?? 0), 0),
        story: decisions.map((d) => picked(d.id)?.news ?? d.missed),
      } : null,
    };
  },
});
