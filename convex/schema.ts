import { defineSchema, defineTable } from "convex/server";
import { v } from "convex/values";

export default defineSchema({
  rooms: defineTable({
    code: v.string(),
    startedAt: v.optional(v.number()),
    endedAt: v.optional(v.number()),
  }).index("by_code", ["code"]),
  players: defineTable({
    roomId: v.id("rooms"),
    name: v.string(),
    token: v.string(),
  }).index("by_room", ["roomId"]),
  answers: defineTable({
    roomId: v.id("rooms"),
    decisionId: v.string(),
    optionId: v.string(),
    playerName: v.string(),
    at: v.number(),
  }).index("by_room", ["roomId"]),
  clips: defineTable({
    clipId: v.string(),
    storageId: v.id("_storage"),
  }).index("by_clipId", ["clipId"]),
});
