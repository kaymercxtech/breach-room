import { defineSchema, defineTable } from "convex/server";
import { v } from "convex/values";

export default defineSchema({
  rooms: defineTable({
    code: v.string(),
    startedAt: v.optional(v.number()),
    endedAt: v.optional(v.number()),
    // How far the story has run ahead of the clock because the team decided early.
    skipMs: v.optional(v.number()),
  }).index("by_code", ["code"]),
  players: defineTable({
    roomId: v.id("rooms"),
    name: v.string(),
    token: v.string(),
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
});
