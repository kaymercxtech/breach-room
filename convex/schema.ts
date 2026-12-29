import { defineSchema, defineTable } from "convex/server";
import { v } from "convex/values";
import { boxValidator } from "./box";
import { levelValidator, sideValidator, worldValidator } from "./sim";

export const scenarioId = v.union(v.literal("duel"), v.literal("leak"), v.literal("boss"), v.literal("board"), v.literal("box"));

export default defineSchema({
  rooms: defineTable({
    code: v.string(),
    scenario: v.optional(scenarioId), // rooms made before there was a choice have none
    level: v.optional(levelValidator),
    startedAt: v.optional(v.number()),
    endedAt: v.optional(v.number()),
    // How far the story has run ahead of the clock because the team decided early.
    skipMs: v.optional(v.number()),
  }).index("by_code", ["code"]),
  players: defineTable({
    roomId: v.id("rooms"),
    name: v.string(),
    token: v.string(),
    side: v.optional(sideValidator),
    listed: v.optional(v.boolean()), // false when they asked to be left off the scoreboard
  }).index("by_room", ["roomId"]),
  votes: defineTable({
    roomId: v.id("rooms"),
    playerId: v.id("players"),
    decisionId: v.string(),
    optionId: v.string(),
  }).index("by_room", ["roomId"]),
  answers: defineTable({
    roomId: v.id("rooms"),
    decisionId: v.string(),
    optionId: v.string(),
    playerName: v.string(),
    at: v.number(),
  }).index("by_room", ["roomId"]),
  // "Hang Up": one person takes the hacker's call, anyone with the link watches.
  calls: defineTable({
    code: v.string(),
    token: v.string(), // whoever is taking the call
    secret: v.string(), // the made-up sign-in code he is after
    kind: v.optional(v.union(v.literal("desk"), v.literal("bank"), v.literal("boss"))),
    state: v.union(v.literal("ringing"), v.literal("live"), v.literal("over")),
    startedAt: v.optional(v.number()),
    endedAt: v.optional(v.number()),
    promptAt: v.optional(v.number()), // when the Approve button appeared
    result: v.optional(v.union(v.literal("won"), v.literal("lost"))),
    how: v.optional(v.union(v.literal("code"), v.literal("approved"), v.literal("hung"), v.literal("outlasted"), v.literal("checked"), v.literal("failed"))),
  }).index("by_code", ["code"]),
  callLines: defineTable({
    callId: v.id("calls"),
    at: v.number(), // seconds into the call
    who: v.union(v.literal("him"), v.literal("you"), v.literal("crowd"), v.literal("shell")),
    text: v.string(),
    by: v.optional(v.string()), // which watcher shouted, so one person cannot flood the call
  }).index("by_call", ["callId"]),
  // Attack-and-defend room: the pretend network, and what each side typed.
  matches: defineTable({ roomId: v.id("rooms"), world: worldValidator }).index("by_room", ["roomId"]),
  boxes: defineTable({ roomId: v.id("rooms"), box: boxValidator }).index("by_room", ["roomId"]),
  // What the scoreboard shows. One row for each team that finished a game.
  results: defineTable({
    roomId: v.id("rooms"),
    at: v.number(),
    scenario: scenarioId,
    level: levelValidator,
    side: v.optional(sideValidator),
    names: v.array(v.string()),
    size: v.number(),
    won: v.boolean(),
    close: v.boolean(),
    score: v.number(),
    note: v.string(),
    used: v.number(), // seconds
    picks: v.optional(v.array(v.object({ id: v.string(), right: v.boolean() }))),
    hidden: v.optional(v.boolean()),
  }).index("by_room", ["roomId"]),
  // The real machine at the end of Zero to root. One for each team that gets that far.
  labs: defineTable({
    roomId: v.optional(v.id("rooms")), // empty for the owner's test
    state: v.union(v.literal("starting"), v.literal("ready"), v.literal("live"), v.literal("off")),
    sandboxId: v.optional(v.string()),
    url: v.optional(v.string()),
    cwd: v.optional(v.string()),
    seal: v.optional(v.string()), // how its network was closed off
    flag: v.string(),
    payroll: v.string(),
    runs: v.number(),
    busyUntil: v.number(),
    note: v.string(),
  }).index("by_room", ["roomId"]),
  // Play now runs. No name is kept.
  sprints: defineTable({
    token: v.string(),
    startedAt: v.number(),
    endedAt: v.optional(v.number()),
    step: v.number(),
    misses: v.array(v.string()),
    hint: v.optional(v.string()), // who should be where; runs from before there was a rota have none
    puzzle: v.array(v.array(v.object({ id: v.string(), text: v.string(), why: v.string(), right: v.boolean() }))),
    won: v.optional(v.boolean()),
    copied: v.optional(v.number()),
  }),
  terminal: defineTable({
    roomId: v.id("rooms"),
    side: sideValidator,
    by: v.string(), // empty for messages from the game itself
    prompt: v.optional(v.string()), // what the shell showed when the line was typed
    line: v.string(),
    out: v.string(),
    kind: v.union(v.literal("plain"), v.literal("good"), v.literal("bad")),
  }).index("by_room_side", ["roomId", "side"]),
});
