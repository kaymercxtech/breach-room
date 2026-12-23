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
    listed: v.optional(v.boolean()), // true when they were told about the scoreboard and stayed on it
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
