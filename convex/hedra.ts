import { internalAction } from "./_generated/server";
import { internal } from "./_generated/api";
import { characters, messages, type CharacterId } from "./scenario";

const API = "https://api.hedra.com/v3";

type Output = { url: string | null; asset_id: string | null };

async function call(path: string, body?: unknown) {
  const key = process.env.HEDRA_API_KEY;
  if (!key) throw new Error("Set HEDRA_API_KEY in Convex first");
  const res = await fetch(API + path, {
    method: body ? "POST" : "GET",
    headers: { Authorization: `Key ${key}`, "Content-Type": "application/json" },
    body: body ? JSON.stringify(body) : undefined,
  });
  if (!res.ok) throw new Error(`Hedra ${res.status} on ${path}: ${await res.text()}`);
  return await res.json();
}

async function run(model: string, input: Record<string, unknown>): Promise<Output> {
  const { job_id } = await call(`/models/${model}`, { input });
  for (let i = 0; i < 100; i++) {
    await new Promise((r) => setTimeout(r, 5000));
    const job = await call(`/jobs/${job_id}`);
    if (job.status === "FAILED") throw new Error(`${model} failed (job ${job_id})`);
    if (job.status === "COMPLETED") return job.outputs[0];
  }
  throw new Error(`${model} timed out (job ${job_id})`);
}

// Run once: `npm run clips`. Costs real money from your Hedra wallet.
// Clips already saved are skipped, so it is safe to re-run after a failure.
export const generateClips = internalAction({
  args: {},
  handler: async (ctx) => {
    const { data: voices } = await call("/models/elevenlabs-v3/voices");
    const portraits: Partial<Record<CharacterId, string>> = {};
    for (const m of messages) {
      if (await ctx.runQuery(internal.clips.exists, { clipId: m.id })) continue;
      const who = characters[m.who];
      const voice = voices.find((x: { name: string }) => x.name === who.voice) ?? voices[0];
      portraits[m.who] ??= (await run("flux-dev", {
        prompt: who.portrait, aspect_ratio: "16:9", resolution: "720p",
      })).asset_id!;
      const speech = await run("elevenlabs-v3", { text: m.text, voice_id: voice.id });
      const video = await run("omnihuman-15", {
        start_image: { source: "asset", asset_id: portraits[m.who] },
        audio: { source: "asset", asset_id: speech.asset_id },
        resolution: "720p",
      });
      const bytes = await (await fetch(video.url!)).blob();
      const storageId = await ctx.storage.store(bytes);
      await ctx.runMutation(internal.clips.save, { clipId: m.id, storageId });
    }
  },
});
