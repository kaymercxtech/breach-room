// The last machine in Zero to root is a real Linux computer: a sealed Daytona sandbox.
// It starts when a team becomes root, so it is awake by the time they reach it. It has no
// internet, holds only made-up files, and is thrown away afterwards. If anything goes wrong,
// the team gets the simulated machine in box.ts instead and can still finish.
import { v } from "convex/values";
import { internal } from "./_generated/api";
import type { Doc, Id } from "./_generated/dataModel";
import { internalAction, internalMutation, internalQuery, mutation } from "./_generated/server";
import type { MutationCtx } from "./_generated/server";
import { vaultResult } from "./box";
import { isOwner } from "./owner";

const DAY_MS = 86_400_000;
const LIFE_MIN = 30; // Daytona destroys the machine after this, whatever happens here
const PER_DAY = 40;
const AT_ONCE = 6;
const MAX_RUNS = 80;
const BUSY_MS = 25_000;
const MAX_OUT = 4000;
export const API = () => process.env.DAYTONA_API_URL || "https://app.daytona.io/api";

const hex = () => Array.from({ length: 12 }, () => "0123456789abcdef"[Math.floor(Math.random() * 16)]).join("");
const b64 = (s: string) => btoa(String.fromCharCode(...new TextEncoder().encode(s)));

export async function call(url: string, method: string, body?: unknown) {
  const res = await fetch(url, {
    method, headers: { Authorization: `Bearer ${process.env.DAYTONA_API_KEY}`, "Content-Type": "application/json" },
    ...(body ? { body: JSON.stringify(body) } : {}),
  });
  const text = await res.text();
  if (!res.ok) throw new Error(`Daytona said ${res.status}: ${text.slice(0, 200)}`);
  return text ? JSON.parse(text) : {};
}
// The script travels as base64, so nothing a player types can break out of the quoting.
export async function shell(url: string, script: string, timeout: number): Promise<string> {
  const r = await call(`${url}/process/execute`, "POST", { command: `bash -c 'echo ${b64(script)} | base64 -d | bash'`, timeout });
  return String(r.result ?? "");
}

// Daytona is asked to block the network, but some account levels ignore that for a single machine.
// So what players type also runs in its own network space, which has no connection at all. Neither
// way lets a player back out: the first has no rights outside its space, the second can never gain any.
const seals: Record<string, string> = {
  own: "unshare -Urn",
  sudo: "sudo -n unshare -n setpriv --reuid=1500 --regid=1500 --clear-groups --no-new-privs",
  none: "", // only when the machine itself has no way out
};
const checkSeal = Object.entries(seals).filter(([, how]) => how).map(([id, how]) => `
[ -z "$SEAL" ] && ${how} bash -c '
  [ "$(tail -n +3 /proc/net/dev | grep -vc "lo:")" = 0 ] || exit 1
  timeout 4 bash -c "exec 3<>/dev/tcp/1.1.1.1/443" 2>/dev/null && exit 1
  sudo -n true 2>/dev/null && exit 1
  cat /srv/archive/.flag >/dev/null || exit 1' >/tmp/.why 2>&1 && SEAL=${id}
[ -z "$SEAL" ] && echo "WHY ${id}: $(head -c 120 /tmp/.why | tr "\n" " ")"`).join("");

const seed = (flag: string, payroll: string) => `
export PATH=/usr/local/sbin:/usr/local/bin:/usr/sbin:/usr/bin:/sbin:/bin
S=$(sudo -n true 2>/dev/null && echo "sudo -n")
$S mkdir -p /srv/archive/regions /srv/payroll && $S chmod -R 777 /srv || exit 1
mkdir -p /tmp/.at && chmod 777 /tmp/.at
grep -q ^keeper: /etc/passwd || { echo "keeper:x:1500:1500::/srv:/bin/bash" | $S tee -a /etc/passwd; echo "keeper:x:1500:" | $S tee -a /etc/group; } >/dev/null
cd /srv
echo "212,480 customer records, split by region. You only needed to prove that you could reach them." > archive/customers.txt
for r in gauteng limpopo mpumalanga free-state north-west northern-cape western-cape eastern-cape kwazulu-natal; do
  for i in $(seq 1 60); do echo "$r,customer-$i,made-up,example"; done > archive/regions/$r.csv
done
echo "Backed up every night. The old proof of access is still in this folder somewhere. Hide it better." > archive/readme.txt
echo "${flag}" > archive/.flag
echo "Everyone's salary. Auditors only. Ref ${payroll}" > payroll/salaries.txt
SEAL=""${checkSeal}
if [ -z "$SEAL" ]; then
  SEAL=none
  for host in 1.1.1.1 github.com; do timeout 4 bash -c "exec 3<>/dev/tcp/$host/443" 2>/dev/null && SEAL=OPEN; done
fi
echo "SEAL=$SEAL"
echo SEEDED $(whoami) $(uname -sr)
`;

const wrap = (line: string, cwd: string, seal: string) => `
export PATH=/usr/local/sbin:/usr/local/bin:/usr/sbin:/usr/bin:/sbin:/bin
cd "$(echo ${b64(cwd)} | base64 -d)" 2>/dev/null || cd /srv
echo ${b64(line)} | base64 -d > /tmp/.line; rm -f /tmp/.out; touch /tmp/.out; rm -f /tmp/.at/cwd; chmod 644 /tmp/.line
ulimit -f 20000
${seals[seal]} env HOME=/srv TERM=dumb timeout -k 1 8 bash --norc -c 'trap "pwd > /tmp/.at/cwd" EXIT; . /tmp/.line' > /tmp/.out 2>&1 < /dev/null
[ $? = 124 ] && echo "(stopped after 8 seconds)" >> /tmp/.out
head -c ${MAX_OUT} /tmp/.out
printf '\\n@@%s' "$([ -f /tmp/.at/cwd ] && timeout 1 head -c 400 /tmp/.at/cwd)"
`;

// ---- called from root.ts ----
export async function labIn(ctx: { db: MutationCtx["db"] }, roomId: Id<"rooms">) {
  return await ctx.db.query("labs").withIndex("by_room", (q) => q.eq("roomId", roomId)).first();
}

export async function wake(ctx: MutationCtx, roomId?: Id<"rooms">) {
  const today = await ctx.db.query("labs").withIndex("by_creation_time", (q) => q.gt("_creationTime", Date.now() - DAY_MS)).take(PER_DAY);
  const awake = today.filter((l) => l.state !== "off");
  if (today.length >= PER_DAY || awake.length >= AT_ONCE) return;
  const labId = await ctx.db.insert("labs", { roomId, state: "starting", flag: `MARULA{${hex()}}`, payroll: hex(), runs: 0, busyUntil: 0, note: "" });
  await ctx.scheduler.runAfter(0, internal.lab.prepare, { labId });
}

export async function sleep(ctx: MutationCtx, lab: Doc<"labs">, note: string) {
  if (lab.state === "off") return;
  await ctx.db.patch("labs", lab._id, { state: "off", note });
  if (lab.sandboxId) await ctx.scheduler.runAfter(0, internal.lab.destroy, { sandboxId: lab.sandboxId });
}

// Sends one line to the real machine. The reply fills in the row that is already on screen.
export async function send(ctx: MutationCtx, lab: Doc<"labs">, rowId: Id<"terminal">, line: string, by: string) {
  await ctx.db.patch("labs", lab._id, { runs: lab.runs + 1, busyUntil: Date.now() + BUSY_MS });
  await ctx.scheduler.runAfter(0, internal.lab.run, { labId: lab._id, rowId, line, by });
}
export const spent = (lab: Doc<"labs">) => lab.runs >= MAX_RUNS;

// ---- the machine itself ----
export const get = internalQuery({ args: { labId: v.id("labs") }, handler: async (ctx, { labId }) => await ctx.db.get("labs", labId) });

export const started = internalMutation({
  args: { labId: v.id("labs"), sandboxId: v.string(), url: v.string() },
  handler: async (ctx, { labId, sandboxId, url }) => { await ctx.db.patch("labs", labId, { sandboxId, url }); },
});

export const ready = internalMutation({
  args: { labId: v.id("labs"), seal: v.string(), note: v.string() },
  handler: async (ctx, { labId, seal, note }) => {
    const lab = await ctx.db.get("labs", labId);
    if (!lab || lab.state !== "starting") return; // the team has already moved on without it
    await ctx.db.patch("labs", labId, { state: "ready", seal, note });
    if (!lab.roomId) await ctx.scheduler.runAfter(0, internal.lab.check, { labId });
  },
});

export const failed = internalMutation({
  args: { labId: v.id("labs"), note: v.string() },
  handler: async (ctx, { labId, note }) => {
    const lab = await ctx.db.get("labs", labId);
    if (lab) await sleep(ctx, lab, note);
  },
});

export const prepare = internalAction({
  args: { labId: v.id("labs") },
  handler: async (ctx, { labId }) => {
    const lab = await ctx.runQuery(internal.lab.get, { labId });
    if (!lab) return;
    let sandboxId = "";
    try {
      if (!process.env.DAYTONA_API_KEY) throw new Error("No DAYTONA_API_KEY in Convex");
      const begun = Date.now();
      let box = await call(`${API()}/sandbox`, "POST", {
        networkBlockAll: true, public: false, labels: { app: "breach-room" },
        autoStopInterval: 15, autoDeleteInterval: 0, ttlMinutes: LIFE_MIN,
      });
      sandboxId = box.id;
      while (box.state !== "started" || !box.toolboxProxyUrl) {
        if (/error|fail|destroy/.test(box.state ?? "") || Date.now() - begun > 50_000) throw new Error(`The machine did not start (${box.state})`);
        await new Promise((r) => setTimeout(r, 700));
        box = await call(`${API()}/sandbox/${sandboxId}`, "GET");
      }
      const url = `${String(box.toolboxProxyUrl).replace(/\/$/, "")}/${sandboxId}`;
      await ctx.runMutation(internal.lab.started, { labId, sandboxId, url });
      const out = await shell(url, seed(lab.flag, lab.payroll), 20);
      const seal = out.match(/^SEAL=(\w+)$/m)?.[1] ?? "";
      if (!out.includes("SEEDED") || !seal) throw new Error(`Could not set up the files: ${out.slice(0, 200)}`);
      if (!(seal in seals)) throw new Error(`Not sealed. ${(out.match(/^WHY .*$/gm) ?? []).join(" ")}`);
      await ctx.runMutation(internal.lab.ready, { labId, seal, note: `Ready in ${((Date.now() - begun) / 1000).toFixed(1)} s. ${out.trim().split("\n").at(-1)}` });
    } catch (e) {
      console.error("Lab did not start", e);
      await ctx.runMutation(internal.lab.failed, { labId, note: String(e instanceof Error ? e.message : e).slice(0, 300) });
      if (sandboxId) await remove(sandboxId);
    }
  },
});

export const run = internalAction({
  args: { labId: v.id("labs"), rowId: v.id("terminal"), line: v.string(), by: v.string() },
  handler: async (ctx, { labId, rowId, line, by }) => {
    const lab = await ctx.runQuery(internal.lab.get, { labId });
    if (!lab?.url) return;
    try {
      const raw = await shell(lab.url, wrap(line, lab.cwd ?? "/srv", lab.seal ?? "own"), 14);
      const cut = raw.lastIndexOf("\n@@");
      if (cut < 0) throw new Error("The machine gave no answer");
      await ctx.runMutation(internal.lab.answered, { labId, rowId, by, text: raw.slice(0, cut).trimEnd(), cwd: raw.slice(cut + 3).trim() || "/srv" });
    } catch (e) {
      console.error("Lab command failed", e);
      await ctx.runMutation(internal.lab.answered, { labId, rowId, by, text: null, cwd: String(e instanceof Error ? e.message : e).slice(0, 300) });
    }
  },
});

export const answered = internalMutation({
  args: { labId: v.id("labs"), rowId: v.id("terminal"), by: v.string(), text: v.union(v.string(), v.null()), cwd: v.string() },
  handler: async (ctx, { labId, rowId, by, text, cwd }) => {
    const lab = await ctx.db.get("labs", labId);
    if (!lab?.roomId) return;
    const room = await ctx.db.get("rooms", lab.roomId);
    const doc = await ctx.db.query("boxes").withIndex("by_room", (q) => q.eq("roomId", lab.roomId!)).unique();
    if (!room?.startedAt || !doc) return;
    if (text === null) {
      await sleep(ctx, lab, `Stopped mid-game: ${cwd}`);
      await ctx.db.patch("terminal", rowId, { out: "vault restarted and dropped what you typed. Try again.", kind: "bad" });
      if (doc.box.host === "vault") await ctx.db.patch("boxes", doc._id, { box: { ...doc.box, cwd: "/srv", user: "root" } });
      return;
    }
    await ctx.db.patch("labs", labId, { busyUntil: 0, cwd });
    if (room.endedAt) return;
    const box = doc.box;
    const at = Math.round((Date.now() - room.startedAt) / 1000);
    const out = vaultResult(box, by, at, text.includes(lab.flag), text.includes(lab.payroll));
    if (box.host === "vault") box.cwd = cwd;
    await ctx.db.patch("boxes", doc._id, { box });
    await ctx.db.patch("terminal", rowId, { out: [text || (out ? "" : "(no output)"), out?.text].filter(Boolean).join("\n\n"), kind: out?.kind ?? "plain" });
  },
});

export async function remove(sandboxId: string) {
  // If this fails, the machine still destroys itself when its time is up.
  try { await call(`${API()}/sandbox/${sandboxId}`, "DELETE"); } catch (e) { console.error("Could not remove the machine", e); }
}
export const destroy = internalAction({ args: { sandboxId: v.string() }, handler: async (_ctx, { sandboxId }) => await remove(sandboxId) });

// ---- the owner's test button ----
export const test = mutation({
  args: { key: v.string() },
  handler: async (ctx, { key }) => { if (await isOwner(key)) await wake(ctx); },
});
export const check = internalAction({
  args: { labId: v.id("labs") },
  handler: async (ctx, { labId }) => {
    const lab = await ctx.runQuery(internal.lab.get, { labId });
    let note = "";
    try {
      const raw = await shell(lab!.url!, wrap("cd archive && whoami && cat .flag; timeout 4 bash -c 'exec 3<>/dev/tcp/1.1.1.1/443' 2>/dev/null && echo GOT-OUT", "/srv", lab!.seal!), 14);
      note = raw.includes(lab!.flag) && raw.endsWith("@@/srv/archive") && !raw.includes("GOT-OUT") ? `Works, sealed (${lab!.seal}). ${lab!.note}` : `Odd answer: ${raw.slice(0, 200)}`;
    } catch (e) { note = `Commands fail: ${String(e instanceof Error ? e.message : e).slice(0, 250)}`; }
    await ctx.runMutation(internal.lab.failed, { labId, note });
  },
});
