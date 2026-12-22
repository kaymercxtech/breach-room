import { internalMutation, internalQuery } from "./_generated/server";
import { v } from "convex/values";

export const exists = internalQuery({
  args: { clipId: v.string() },
  handler: async (ctx, { clipId }) =>
    !!(await ctx.db.query("clips").withIndex("by_clipId", (q) => q.eq("clipId", clipId)).unique()),
});

export const save = internalMutation({
  args: { clipId: v.string(), storageId: v.id("_storage") },
  handler: async (ctx, args) => { await ctx.db.insert("clips", args); },
});
