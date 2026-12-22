import { mutation, query } from "./_generated/server";
import type { MutationCtx, QueryCtx } from "./_generated/server";
import type { Doc } from "./_generated/dataModel";
import { v } from "convex/values";
import { internal } from "./_generated/api";
import { boardScore, characters, durationOf, meterNames, paceOf, scenarios, type Meters, type ScenarioId } from "./scenario";
import { newBox } from "./box";
import { scenarioId } from "./schema";
import { levelValidator, newWorld, sideValidator } from "./sim";

const MAX_PLAYERS = 8;
const MAX_STEPS = 8;
const BREATHER_MS = 10_000; // time to see what a decision led to before the next one
const EVIDENCE_LEAD_S = 7; // evidence lands just before the decision it belongs to
export const BEAT_MS = 4000;
const kind = (room: Doc<"rooms">): ScenarioId => room.scenario ?? "leak";
const levelOf = (room: Doc<"rooms">) => room.level ?? "guided";
// On the harder levels some decisions swap in subtler options.
const decisionsFor = (room: Doc<"rooms">) => scenarios[kind(room)].decisions.map((d) => ({
  ...d, options: levelOf(room) !== "guided" && d.hard ? d.hard : d.options,
}));

export async function findRoom(ctx: QueryCtx, code: string) {
  return await ctx.db.query("rooms").withIndex("by_code", (q) => q.eq("code", code.toUpperCase())).unique();
}

async function inRoom(ctx: QueryCtx, room: Doc<"rooms">) {
  const [players, votes, answers] = await Promise.all([
    ctx.db.query("players").withIndex("by_room", (q) => q.eq("roomId", room._id)).take(MAX_PLAYERS),
    ctx.db.query("votes").withIndex("by_room", (q) => q.eq("roomId", room._id)).take(MAX_PLAYERS * MAX_STEPS),
    ctx.db.query("answers").withIndex("by_room", (q) => q.eq("roomId", room._id)).take(MAX_STEPS),
  ]);
  return { players, votes, answers };
}

export const createRoom = mutation({
  args: { scenario: scenarioId, level: levelValidator },
  handler: async (ctx, { scenario, level }) => {
    const letters = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
    let code = "";
    do {
      code = Array.from({ length: 5 }, () => letters[Math.floor(Math.random() * letters.length)]).join("");
    } while (await findRoom(ctx, code));
    await ctx.db.insert("rooms", { code, scenario, level });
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
    if (room.startedAt) return;
    await ctx.db.patch("rooms", room._id, { startedAt: Date.now() });
    if (kind(room) === "box") {
      await ctx.db.insert("boxes", { roomId: room._id, box: newBox(levelOf(room)) });
      await ctx.scheduler.runAfter(durationOf("box", levelOf(room)), internal.root.timeUp, { roomId: room._id });
    }
    if (kind(room) === "duel") {
      await ctx.db.insert("matches", { roomId: room._id, world: newWorld(levelOf(room)) });
      await ctx.scheduler.runAfter(BEAT_MS, internal.duel.beat, { roomId: room._id });
    }
  },
});

// Attack-and-defend room: choose a side in the lobby.
export const pickSide = mutation({
  args: { code: v.string(), token: v.string(), side: sideValidator },
  handler: async (ctx, { code, token, side }) => {
    const room = await findRoom(ctx, code);
    if (!room || room.startedAt) return;
    const player = (await inRoom(ctx, room)).players.find((p) => p.token === token);
    if (player) await ctx.db.patch("players", player._id, { side });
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
  const decisions = decisionsFor(room);
  const decision = decisions.find((d) => d.id === decisionId);
  if (!decision || elapsed > durationOf(kind(room), levelOf(room)) || elapsed * paceOf(levelOf(room)) + (room.skipMs ?? 0) < decision.at * 1000) {
    throw new Error("Not open");
  }
  return { room, players, player, votes, answers, decisions, decision, story: elapsed * paceOf(levelOf(room)) };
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

  if (o.answers.length + 1 === o.decisions.length) {
    await ctx.db.patch("rooms", o.room._id, { endedAt: Date.now() });
    return;
  }
  // Everything due so far is decided, so bring the next part of the story forward.
  const done = new Set([...o.answers.map((a) => a.decisionId), o.decision.id]);
  const next = o.decisions.find((d) => !done.has(d.id))!;
  const skip = o.room.skipMs ?? 0;
  const ahead = next.at * 1000 - (o.story + skip);
  if (ahead > BREATHER_MS) await ctx.db.patch("rooms", o.room._id, { skipMs: skip + ahead - BREATHER_MS });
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
    const id = kind(room);
    const scenario = scenarios[id];
    const decisions = decisionsFor(room);
    const durationMs = durationOf(id, levelOf(room));
    const { players, votes, answers } = await inRoom(ctx, room);
    const you = players.find((p) => p.token === token);
    const real = room.startedAt ? Math.max(0, Math.min(tick, Date.now() - room.startedAt)) : -1;
    const story = room.startedAt ? (real * paceOf(levelOf(room)) + (room.skipMs ?? 0)) / 1000 : -1;
    // The two terminal rooms are ended by the server. The others also end when the clock runs out.
    const hands = id === "duel" || id === "box";
    const over = !!room.startedAt && (!!room.endedAt || (!hands && real >= durationMs));
    const nameOf = (pid: string) => players.find((p) => p._id === pid)?.name ?? "Someone";
    const picked = (decisionId: string) =>
      decisions.find((d) => d.id === decisionId)?.options.find((o) => o.id === answers.find((a) => a.decisionId === decisionId)?.optionId);

    const board = scenario.meters
      ? boardScore(scenario.meters, decisions.map((d) => picked(d.id)?.effects
          ?? (over ? { ops: -10, cash: -10, trust: -10, legal: -10 } : { ops: 0, cash: 0, trust: 0, legal: 0 })))
      : null;
    const score = board?.score ?? Math.round(decisions.reduce((sum, d) => sum + (picked(d.id)?.points ?? 0), 0) * 4 / Math.max(1, decisions.length));
    const bars = board ? [70, 58, 45] : [100, 75, 40];
    const grade = bars.filter((b) => score < b).length;

    return {
      scenario: id,
      level: levelOf(room),
      title: scenario.title,
      steps: decisions.length,
      startedAt: room.startedAt ?? null,
      over,
      durationMs,
      usedMs: room.startedAt && room.endedAt ? room.endedAt - room.startedAt : durationMs,
      you: you?.name ?? null,
      side: you?.side ?? null,
      players: players.map((p) => ({ name: p.name, side: p.side ?? null })),
      messages: (hands ? [] : scenario.messages).filter((m) => m.at <= story).sort((a, b) => a.at - b.at).map((m) => ({
        id: m.id, who: m.who, name: characters[m.who].name, role: characters[m.who].role, text: m.text,
      })),
      evidence: scenario.evidence.filter((e) => e.at - (e.at ? EVIDENCE_LEAD_S : 0) <= story).sort((a, b) => a.at - b.at),
      meters: board ? (Object.keys(meterNames) as (keyof Meters)[]).map((k) => ({ name: meterNames[k], value: board.meters[k] })) : null,
      decisions: decisions.filter((d) => d.at <= story).map((d) => ({
        id: d.id, title: d.title,
        chosen: answers.find((x) => x.decisionId === d.id)?.optionId ?? null,
        news: picked(d.id)?.news ?? null,
        yourVote: votes.find((x) => x.decisionId === d.id && x.playerId === you?._id)?.optionId ?? null,
        options: d.options.map((o) => ({
          id: o.id, label: o.label,
          voters: votes.filter((x) => x.decisionId === d.id && x.optionId === o.id).map((x) => nameOf(x.playerId)),
        })),
      })),
      report: over && !hands ? {
        score,
        verdict: (board ? ["Steady hand", "Battered but standing", "Limping", "Out of a job"]
          : ["Textbook response", "Contained", "Damaged but standing", "Front-page scandal"])[grade],
        headline: scenario.headlines[grade],
        lesson: scenario.lesson,
        twist: scenario.twist ?? null,
        story: decisions.map((d) => picked(d.id)?.news ?? d.missed),
        review: decisions.map((d) => {
          const mine = picked(d.id);
          const best = d.options.find((o) => o.points === 25);
          return {
            id: d.id, title: d.title,
            mark: board ? null : `${mine?.points ?? 0} of 25`,
            good: board ? !!mine : mine === best,
            yours: mine ? `You chose: ${mine.label}` : "Not locked in before time ran out.",
            why: mine?.why ?? "",
            better: best && mine !== best ? `Better: ${best.label}. ${best.why}` : null,
          };
        }),
      } : null,
    };
  },
});
