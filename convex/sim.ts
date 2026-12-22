// The simulated network behind the attack-and-defend room.
// Everything here is text and numbers. No command reaches a real computer, the
// "tools" have no working code, and outside addresses come from the ranges
// reserved for documentation.
import { v, type Infer } from "convex/values";

export const sideValidator = v.union(v.literal("red"), v.literal("blue"));
export const levelValidator = v.union(v.literal("guided"), v.literal("hard"), v.literal("expert"));
export type Side = Infer<typeof sideValidator>;
export type Level = Infer<typeof levelValidator>;

export const worldValidator = v.object({
  level: levelValidator,
  t: v.number(),
  hosts: v.array(v.object({ id: v.string(), ip: v.string(), backAt: v.number(), trap: v.boolean() })),
  users: v.array(v.object({
    name: v.string(), role: v.string(), post: v.string(), access: v.array(v.string()), home: v.string(),
    night: v.boolean(), gullible: v.boolean(), weak: v.boolean(), leaked: v.boolean(), phished: v.boolean(),
  })),
  cache: v.record(v.string(), v.string()), // whose password can be found on which machine
  scanners: v.array(v.string()),
  relays: v.array(v.string()),
  relay: v.number(),
  blocked: v.array(v.string()),
  mapped: v.boolean(),
  sessions: v.array(v.object({ pid: v.number(), host: v.string(), user: v.string(), ip: v.string(), via: v.string() })),
  doors: v.array(v.object({ pid: v.number(), host: v.string(), name: v.string() })),
  mails: v.array(v.object({ user: v.string(), at: v.number() })),
  copying: v.number(), // percent per second
  copied: v.number(),
  uptime: v.number(),
  logs: v.array(v.object({ t: v.number(), host: v.string(), text: v.string(), real: v.boolean() })),
  events: v.array(v.object({ t: v.number(), side: sideValidator, text: v.string() })),
  scripts: v.array(v.object({ side: sideValidator, name: v.string(), body: v.string() })),
  calls: v.array(v.object({ side: sideValidator, id: v.string() })),
  nextPid: v.number(),
  // The database sits behind a four-digit code that attackers must work out from clues.
  // Optional only because matches played before the vault existed are still stored.
  vault: v.optional(v.object({ memo: v.string(), site: v.string(), code: v.string(), open: v.boolean(), tries: v.number(), read: v.boolean() })),
  ringing: v.array(v.string()), // traps that went off since the last beat
  winner: v.union(sideValidator, v.null()),
  ending: v.string(),
});
export type World = Infer<typeof worldValidator>;
export type Line = { side: Side; text: string; kind: "plain" | "good" | "bad" };

export const DUEL_S = 12 * 60;
const OUTSIDE = ["web", "desk"]; // the only machines that accept sign-ins from the internet
const rnd = (n: number) => Math.floor(Math.random() * n);
const pick = <T,>(xs: readonly T[]): T => xs[rnd(xs.length)];
const shuffle = <T,>(xs: T[]) => {
  const a = [...xs];
  for (let i = a.length - 1; i > 0; i--) { const j = rnd(i + 1); [a[i], a[j]] = [a[j], a[i]]; }
  return a;
};

export function clock(t: number) {
  const s = 2 * 3600 + 14 * 60 + Math.floor(t);
  return [s / 3600, (s / 60) % 60, s % 60].map((x) => String(Math.floor(x)).padStart(2, "0")).join(":");
}

type Vault = NonNullable<World["vault"]>;
// Each puzzle needs one clue from the public website and one from the shared files.
function newVault(old?: Vault): Vault {
  const age = 11 + rnd(28), phone = Array.from({ length: 4 }, () => rnd(10)), open = 7 + rnd(3), close = 5 + rnd(4);
  const branches = 12 + rnd(80), street = 11 + rnd(88);
  const puzzles = [
    { site: `Come and celebrate! In 2026 the shop turns ${age}.`, memo: "Vault code: the year we opened, written backwards.", code: [...String(2026 - age)].reverse().join("") },
    { site: `Call us on 010 555 ${phone.join("")}.`, memo: "Vault code: last four digits of the shop's phone number, with one added to each digit. A nine becomes zero.", code: phone.map((d) => (d + 1) % 10).join("") },
    { site: `Open every day from ${open} in the morning until ${close} in the evening.`, memo: "Vault code: opening hour, then closing hour, on a 24-hour clock. Two digits each.", code: String(open).padStart(2, "0") + String(close + 12) },
    { site: `${branches} branches and growing. It all began at ${street} Loop Street.`, memo: "Vault code: the street number where we started, then how many branches we have.", code: `${street}${branches}` },
  ].filter((p) => p.memo !== old?.memo);
  return { ...pick(puzzles), open: false, tries: 0, read: false };
}

export function newWorld(level: Level): World {
  const names = shuffle(["t.mokoena", "p.naidoo", "j.botha", "l.dlamini", "r.khan", "m.jacobs"]);
  const ips = shuffle(["192.0.2.", "198.51.100.", "203.0.113."].flatMap((net) =>
    shuffle(Array.from({ length: 200 }, (_, i) => i + 20)).slice(0, 5).map((n) => net + n)));
  const roles = [
    { role: "Sales clerk", access: ["desk"] },
    { role: "Store manager", access: ["desk", "files"] },
    { role: "Web editor", access: ["web", "files"] },
    { role: "Systems engineer", access: ["web", "desk", "files", "db"] },
    { role: "Database admin", access: ["files", "db"] },
  ];
  const [weak, ...gullible] = shuffle([0, 1, 2]);
  const night = shuffle([0, 1, 2, 3, 4]).slice(0, 2);
  const clicks = shuffle(["400 unread emails. Clicking through every one today.", "Why does every parcel company email me? Clicked, still no parcel."]);
  const plain = ["Quiet weekend. Hiked in the Magaliesberg.", "Finished the security course. Never trusting a link again!", "New standing desk. My back says thank you."];
  const users = roles.map((r, i) => ({
    ...r, name: names[i], home: ips[i], night: night.includes(i),
    gullible: gullible.includes(i), weak: i === weak, leaked: false, phished: false,
    post: i === weak ? pick(["Same password since 2019 and I still forget it.", "Named my new puppy after my password. Or was it the other way round?"])
      : gullible.includes(i) ? clicks[gullible.indexOf(i)]
      : plain[i % 3],
  }));
  const w: World = {
    level, t: 0,
    hosts: [["web", 10], ["mail", 20], ["desk", 41], ["files", 30], ["db", 50]].map(([id, n]) => ({ id: String(id), ip: `10.0.0.${n}`, backAt: 0, trap: false })),
    users, cache: { desk: users[1].name, web: users[2].name, files: users[pick([3, 4])].name },
    scanners: ips.slice(5, 7), relays: ips.slice(7, level === "expert" ? 12 : 11), relay: 0, blocked: [], mapped: false,
    sessions: [], doors: [], mails: [], copying: 0, copied: 0, uptime: 100, logs: [], events: [],
    scripts: [
      { side: "red", name: "recon.sh", body: "nmap; staff" },
      { side: "blue", name: "sweep.sh", body: "logs web; logs desk; netflow" },
      { side: "blue", name: "inside.sh", body: "logs files; logs db" },
    ],
    calls: [{ side: "blue", id: "h1" }, { side: "red", id: "r1" }],
    nextPid: 3000 + rnd(900), ringing: [], vault: newVault(), winner: null, ending: "",
  };
  for (let i = 40; i > 0; i--) noise(w, -i * 7);
  return w;
}

// ---- shared helpers ----
const host = (w: World, id: string) => w.hosts.find((h) => h.id === id);
const user = (w: World, name: string) => w.users.find((u) => u.name === name);
const isUp = (w: World, id: string) => host(w, id)!.backAt <= w.t;
const myIp = (w: World) => w.relays[w.relay];
const pid = (w: World) => (w.nextPid += 1 + rnd(40));

function log(w: World, h: string, text: string, real: boolean, t = w.t) {
  w.logs.push({ t, host: h, text, real });
  if (w.logs.length > 170) w.logs.splice(0, w.logs.length - 170);
}
const note = (w: World, side: Side, text: string) => void w.events.push({ t: w.t, side, text });
function call(w: World, side: Side, id: string) {
  if (!w.calls.some((c) => c.id === id && c.side === side)) w.calls.push({ side, id });
}
function finish(w: World, winner: Side, ending: string) {
  if (w.winner) return;
  w.winner = winner; w.ending = ending; w.copying = 0;
}

// Ordinary life on the network, so real attacks have something to hide in.
function noise(w: World, t = w.t) {
  const night = w.users.filter((u) => u.night);
  const u = pick(night);
  const s = pick(w.scanners);
  const door = pick(u.access.filter((a) => OUTSIDE.includes(a)).concat("mail"));
  const lines: [string, string][] = [
    [door, `sshd: Accepted password for ${u.name} from ${u.home}`],
    [door, `sshd: Failed password for ${u.name} from ${u.home}`],
    ["web", `sshd: Failed password for admin from ${s}`],
    ["web", `sshd: Failed password for root from ${s}`],
    ["web", `nginx: ${s} GET /wp-login.php 404`],
    ["web", `nginx: ${pick(w.users).home} GET /catalogue 200`],
    ["files", "backup: nightly copy running, 41 GB"],
    ["files", `smbd: ${u.name} opened /shared/rota.xlsx`],
    ["db", "postgres: checkpoint complete"],
    ["db", "postgres: report job finished, 212 rows"],
    ["mail", `postfix: delivered newsletter to ${pick(w.users).name}`],
    ["desk", "cron: session opened for updates"],
  ];
  const [h, text] = pick(lines);
  if (t < 0 || isUp(w, h)) log(w, h, text, false, t);
}

// Drops sessions that lost their route in, then anything that hopped through them.
function prune(w: World) {
  for (let again = true; again;) {
    const keep = w.sessions.filter((s) => isUp(w, s.host) && !w.blocked.includes(s.ip)
      && (s.via === "" || w.sessions.some((x) => x.host === s.via)));
    again = keep.length !== w.sessions.length;
    w.sessions = keep;
  }
  if (!w.sessions.some((s) => s.host === "db")) w.copying = 0;
}

// ---- attackers ----
const RED_HELP = `nmap              map the network
staff             read the company's public staff page
phish USER        send someone a fake sign-in email (takes a while)
spray HOST        try common passwords on web or desk (noisy)
ssh USER@HOST     sign in with a password you have
creds HOST        look for saved passwords on a machine you are on
door HOST         leave a hidden way back in
connect HOST      come back through your hidden door
relay             change the address you come from
wipe HOST         clear your traces from a machine's log
site              read the shop's public website
read HOST         read notes lying around on a machine you are on
unlock CODE       open the vault on db (four digits, a wrong guess is loud)
copy slow|fast    copy the customer database, once the vault is open
loot              what you hold so far
save NAME.sh CMD; CMD     write a script
sh NAME.sh        run a script (ls lists them, cat reads them)`;

function red(w: World, cmd: string, arg: string): Omit<Line, "side"> {
  const say = (text: string, kind: Line["kind"] = "plain") => ({ text, kind });
  const ip = myIp(w);
  const cut = w.blocked.includes(ip);
  const on = (h: string) => w.sessions.some((s) => s.host === h);
  if (cut && ["nmap", "spray", "ssh", "connect"].includes(cmd)) return say(`No route. They blocked ${ip}. Use relay.`, "bad");

  switch (cmd) {
    case "help": return say(RED_HELP);
    case "nmap":
      w.mapped = true;
      log(w, "web", `kernel: 900 ports probed in 4 s from ${ip}`, true);
      note(w, "red", "Mapped the network");
      return say(`HOST   ADDRESS     OPEN TO         RUNS
web    10.0.0.10   internet        shop website, ssh
desk   10.0.0.41   internet        staff remote desktop, ssh
mail   10.0.0.20   mail only       email
files  10.0.0.30   inside only     shared folders, ssh
db     10.0.0.50   inside only     customer database  <-- the target`);
    case "staff":
      return say(w.users.map((u) => `${u.name.padEnd(11)} ${u.role.padEnd(17)} "${u.post}"`).join("\n"));
    case "phish": {
      const u = user(w, arg);
      if (!u) return say("Who? Read the staff page first: staff");
      if (u.leaked) return say(`You already have ${u.name}'s password.`);
      if (w.mails.some((m) => m.user === u.name)) return say("That email is already on its way.");
      w.mails.push({ user: u.name, at: w.t + 12 + rnd(8) });
      log(w, "mail", `postfix: delivered "Your mailbox is full" to ${u.name}, sender not seen before`, true);
      note(w, "red", `Sent a fake sign-in email to ${u.name}`);
      return say(`Sent to ${u.name}. Now wait and hope.`);
    }
    case "spray": {
      if (!OUTSIDE.includes(arg)) return say("Only web and desk face the internet. Try: spray web");
      if (!isUp(w, arg)) return say(`${arg} is offline.`, "bad");
      shuffle(w.users).slice(0, 4).forEach((u) => log(w, arg, `sshd: Failed password for ${u.name} from ${ip}`, true));
      note(w, "red", `Tried common passwords on ${arg}`);
      const hit = w.users.find((u) => u.weak && !u.leaked && u.access.includes(arg));
      if (!hit) return say("No luck, and that was loud.", "bad");
      hit.leaked = true;
      return say(`Hit. ${hit.name} uses a password from the top 100.`, "good");
    }
    case "ssh": {
      const [name, h = ""] = arg.split("@");
      const u = user(w, name);
      if (!u || !host(w, h)) return say("Like this: ssh someone@web");
      if (!u.leaked) return say(`You do not have a working password for ${name}.`);
      if (!isUp(w, h)) return say(`${h} is offline.`, "bad");
      if (on(h)) return say(`You are already on ${h}.`);
      const inside = !OUTSIDE.includes(h);
      const via = inside ? w.sessions.at(-1) : undefined;
      if (inside && !via) return say(`${h} only answers from inside. Get onto web or desk first.`);
      const from = via ? host(w, via.host)!.ip : ip;
      if (!u.access.includes(h)) {
        log(w, h, `sshd: ${u.name} from ${from} refused, not on the access list`, true);
        return say(`${u.name} is not allowed on ${h}. That left a trace.`, "bad");
      }
      log(w, h, `sshd: Accepted password for ${u.name} from ${from}`, true);
      w.sessions.push({ pid: pid(w), host: h, user: u.name, ip, via: via?.host ?? "" });
      note(w, "red", `Got onto ${h} as ${u.name}`);
      if (h === "db") call(w, "red", "r2");
      return say(`You are on ${h} as ${u.name}.`, "good");
    }
    case "creds": {
      if (!on(arg)) return say(arg ? `You are not on ${arg}.` : "On which machine? creds web");
      const u = user(w, w.cache[arg] ?? "");
      log(w, arg, "audit: password store read by an unusual program", true);
      if (!u) return say("Nothing saved here.");
      if (u.leaked) return say(`Only ${u.name}'s password, which you have.`);
      u.leaked = true;
      note(w, "red", `Found ${u.name}'s password saved on ${arg}`);
      return say(`Found ${u.name}'s password (${u.role}).`, "good");
    }
    case "door": {
      if (!on(arg)) return say(arg ? `You are not on ${arg}.` : "On which machine? door web");
      if (w.doors.some((d) => d.host === arg)) return say("You already have a door there.");
      w.doors.push({ pid: pid(w), host: arg, name: pick(["/tmp/.cache/updater", "/var/tmp/syslogd", "/dev/shm/cron"]) });
      note(w, "red", `Left a hidden door on ${arg}`);
      return say(`Door left on ${arg}. It survives password resets, not a rebuild.`, "good");
    }
    case "connect": {
      if (!w.doors.some((d) => d.host === arg)) return say("You have no door there.");
      if (!isUp(w, arg)) return say(`${arg} is offline.`, "bad");
      if (on(arg)) return say(`You are already on ${arg}.`);
      w.sessions.push({ pid: pid(w), host: arg, user: "(door)", ip, via: "" });
      log(w, arg, `kernel: new outbound connection to ${ip}`, true);
      note(w, "red", `Came back into ${arg} through the hidden door`);
      return say(`Back on ${arg}.`, "good");
    }
    case "relay": {
      const next = w.relays.findIndex((r, i) => i !== w.relay && !w.blocked.includes(r));
      if (next < 0) return say("No other addresses left.", "bad");
      w.sessions = []; w.copying = 0; w.relay = next;
      note(w, "red", "Moved to a new address");
      return say(`You now come from ${myIp(w)}. Your old connections closed.`);
    }
    case "wipe": {
      if (!on(arg)) return say(arg ? `You are not on ${arg}.` : "On which machine? wipe web");
      w.logs = w.logs.filter((l) => l.host !== arg || !l.real);
      log(w, arg, w.level === "expert" ? "systemd-journald: started" : "systemd-journald: log file was cleared, starting a new one", true);
      note(w, "red", `Wiped the log on ${arg}`);
      return say("Your lines are gone. The gap may still be noticed.");
    }
    case "site": return say(`The Corner Shop, online\n${w.vault!.site}`);
    case "read": {
      if (!on(arg)) return say(arg ? `You are not on ${arg}.` : "On which machine? read files");
      if (arg === "db") return say("A locked vault, asking for four digits. Somebody must have written the code down somewhere.");
      if (arg !== "files") return say(arg === "web" ? "A to-do list: fix the footer, renew the certificate, buy milk." : "A sticky note: 'Vault memo moved to the shared files. Stop asking.'");
      w.vault!.read = true;
      log(w, "files", "smbd: vault-memo.txt was opened", true);
      note(w, "red", "Found the memo about the vault code");
      return say(`vault-memo.txt\n${w.vault!.memo}\nLook it up on our own website if you forget.`, "good");
    }
    case "unlock": {
      const vault = w.vault!;
      if (!on("db")) return say("The vault is on db, and you are not.");
      if (vault.open) return say("The vault is already open.");
      if (!/^\d{4}$/.test(arg)) return say("Four digits. Like this: unlock 1234");
      if (arg === vault.code) {
        vault.open = true;
        log(w, "db", "vault: opened with the correct code", true);
        note(w, "red", "Opened the vault");
        return say("Click. The vault is open. Now copy.", "good");
      }
      vault.tries += 1;
      log(w, "db", "vault: WRONG CODE entered", true);
      if (vault.tries % 3 === 0) {
        w.sessions = w.sessions.filter((s) => s.host !== "db"); prune(w);
        return say("Wrong three times. The vault threw you off db.", "bad");
      }
      return say("Wrong code, and it left a loud line in the log.", "bad");
    }
    case "copy": case "exfil": {
      if (!on("db")) return say("You are not on db yet.");
      if (!w.vault!.open) return say("The database is in a locked vault. Find the code: read files, and site.");
      const fast = arg !== "slow";
      w.copying = fast ? 1.1 : 0.5;
      note(w, "red", `Started copying the database, ${fast ? "fast" : "slowly"}`);
      return say(fast ? "Copying at full speed. Anyone watching traffic will see it." : "Copying slowly, hidden in normal traffic.", "good");
    }
    case "loot":
      return say([`Address:    ${ip}${cut ? " (blocked)" : ""}, ${w.relays.filter((r) => !w.blocked.includes(r)).length} of ${w.relays.length} left`,
        `Passwords:  ${w.users.filter((u) => u.leaked).map((u) => `${u.name} (${u.role})`).join(", ") || "none"}`,
        `Machines:   ${w.sessions.map((s) => s.host).join(", ") || "none"}`,
        `Doors:      ${w.doors.map((d) => d.host).join(", ") || "none"}`,
        `Vault:      ${w.vault!.open ? "open" : "locked"}`,
        `Database:   ${Math.floor(w.copied)}% copied`].join("\n"));
    default: return say(`${cmd}: command not found. Type help.`);
  }
}

// ---- defenders ----
const BLUE_HELP = `status            machines and uptime
logs HOST         latest lines from web, desk, mail, files or db
grep WORD         search every log
ps HOST           running programs
netflow           traffic leaving each machine
who USER          what is normal for this person
block ADDRESS     shut out a network address
reset USER        change a password (costs 3 uptime)
kill HOST PID     stop a program
isolate HOST      unplug it for 30 seconds (costs 8 uptime)
rebuild HOST      wipe and reinstall, removes hidden doors (costs 12)
trap HOST         silent alarm on the next sign-in (two at most)
rotate            change the vault code and shut the vault (costs 8 uptime)
save NAME.sh CMD; CMD     write a script
sh NAME.sh        run a script (ls lists them, cat reads them)`;

function blue(w: World, cmd: string, arg: string): Omit<Line, "side"> {
  const say = (text: string, kind: Line["kind"] = "plain") => ({ text, kind });
  const cost = (n: number) => { w.uptime = Math.max(0, w.uptime - n); };
  const show = (rows: World["logs"], tag = false) =>
    rows.map((l) => `${clock(l.t)} ${tag ? l.host.padEnd(6) : ""}${l.text}`).join("\n") || "No lines.";
  const h = host(w, arg);

  switch (cmd) {
    case "help": return say(BLUE_HELP);
    case "status":
      return say(w.hosts.map((x) => `${x.id.padEnd(6)} ${x.ip.padEnd(11)} ${isUp(w, x.id) ? "online" : `offline, back ${clock(x.backAt)}`}${x.trap ? ", trap set" : ""}`).join("\n")
        + `\nuptime ${w.uptime}%. Blocked: ${w.blocked.join(", ") || "nobody"}`);
    case "logs":
      if (!h) return say("Which machine? logs web");
      return say(show(w.logs.filter((l) => l.host === h.id).slice(-12)));
    case "grep":
      if (!arg) return say("Search for what? grep Accepted");
      return say(show(w.logs.filter((l) => `${l.host} ${l.text}`.toLowerCase().includes(arg)).slice(-14), true));
    case "ps": {
      if (!h) return say("Which machine? ps web");
      const usual: Record<string, [string, string][]> = {
        web: [["812", "/usr/sbin/nginx"], ["1044", "/usr/sbin/sshd"]], mail: [["655", "/usr/lib/postfix/master"]],
        desk: [["903", "/usr/sbin/xrdp"], ["1044", "/usr/sbin/sshd"]], files: [["720", "/usr/sbin/smbd"], ["1310", "/opt/backup/agent"]],
        db: [["540", "/usr/lib/postgresql/postgres"], ["1310", "/opt/backup/agent"]],
      };
      const rows = [...usual[h.id], ...w.doors.filter((d) => d.host === h.id).map((d) => [String(d.pid), d.name]),
        ...w.sessions.filter((s) => s.host === h.id).map((s) => [String(s.pid), w.level === "expert" ? "-bash" : `-bash (${s.user})`])];
      return say("PID    PROGRAM\n" + rows.map(([p, n]) => `${p.padEnd(6)} ${n}`).join("\n"));
    }
    case "netflow":
      return say("HOST    MB/MIN LEAVING\n" + w.hosts.map((x) => {
        const base = { web: 60, mail: 12, desk: 8, files: 45, db: 5 }[x.id]! + rnd(6);
        return `${x.id.padEnd(7)} ${isUp(w, x.id) ? base + (x.id === "db" ? Math.round(w.copying > 1 ? 240 : w.copying ? 14 : 0) : 0) : 0}`;
      }).join("\n"));
    case "who": {
      const u = user(w, arg);
      if (!u) return say(`Staff: ${w.users.map((x) => x.name).join(", ")}`);
      return say(`${u.name}, ${u.role}
Shift:  ${u.night ? "working tonight" : "day shift, should be asleep"}
Home:   ${u.home}
Access: ${u.access.join(", ")}`);
    }
    case "block": {
      if (w.blocked.includes(arg)) return say("Already blocked.");
      const owner = w.users.find((u) => u.home === arg);
      if (arg.startsWith("10.0.0.")) return say("That is one of your own machines. Someone is hopping through it. Trace where they came in, or isolate it.");
      if (!/^\d+\.\d+\.\d+\.\d+$/.test(arg)) return say("Block which address? block 192.0.2.1");
      w.blocked.push(arg);
      if (owner) { cost(6); note(w, "blue", `Blocked ${owner.name}'s home by mistake`); return say(`That was ${owner.name}'s home. You locked out a colleague (-6 uptime).`, "bad"); }
      if (w.relays.includes(arg)) {
        const live = w.sessions.some((s) => s.ip === arg);
        prune(w);
        note(w, "blue", `Blocked the attackers' address ${arg}`);
        const left = w.relays.filter((r) => !w.blocked.includes(r)).length;
        if (!left) finish(w, "blue", "Every address the attackers had was blocked.");
        return say(live ? `Blocked. Live connections from it just dropped. ${left} of their addresses still work.` : `Blocked. That one was theirs. ${left} of their addresses still work.`, "good");
      }
      return say("Blocked. It never got in, so nothing changes.");
    }
    case "reset": {
      const u = user(w, arg);
      if (!u) return say("Reset whose password? who lists the staff.");
      const stolen = u.leaked;
      u.leaked = false; cost(3);
      w.sessions = w.sessions.filter((s) => s.user !== u.name); prune(w);
      note(w, "blue", `Reset ${u.name}'s password${stolen ? ", which had been stolen" : ""}`);
      return say(`Password changed and ${u.name} signed out everywhere (-3 uptime).`);
    }
    case "kill": {
      const [hid, p] = arg.split(" ");
      if (!host(w, hid) || !p) return say("Like this: kill web 812");
      const door = w.doors.find((d) => d.host === hid && String(d.pid) === p);
      const session = w.sessions.find((s) => s.host === hid && String(s.pid) === p);
      if (door) { w.doors = w.doors.filter((d) => d !== door); note(w, "blue", `Removed the hidden door on ${hid}`); return say("Stopped. That program had no business being there.", "good"); }
      if (session) { w.sessions = w.sessions.filter((s) => s !== session); prune(w); note(w, "blue", `Cut a live connection on ${hid}`); return say("Connection cut.", "good"); }
      if (["812", "1044", "655", "903", "720", "1310", "540"].includes(p)) { cost(8); return say("That was a real service. It is restarting (-8 uptime).", "bad"); }
      return say("No program with that number.");
    }
    case "isolate": case "rebuild": {
      if (!h) return say(`Which machine? ${cmd} desk`);
      if (!isUp(w, h.id)) return say("Already offline.");
      const deep = cmd === "rebuild";
      cost(deep ? 12 : 8); h.backAt = w.t + 30;
      if (deep) w.doors = w.doors.filter((d) => d.host !== h.id);
      prune(w);
      note(w, "blue", `${deep ? "Rebuilt" : "Unplugged"} ${h.id}`);
      return say(deep ? `${h.id} is being reinstalled, back in 30 s (-12 uptime).` : `${h.id} is off the network for 30 s (-8 uptime).`);
    }
    case "rotate":
      cost(8);
      note(w, "blue", w.vault!.open ? "Shut the vault and changed its code" : "Changed the vault code");
      w.vault = newVault(w.vault); w.copying = 0;
      return say("New code set, and the vault is shut (-8 uptime). A new memo is in the shared files, so keep people out of there.", "good");
    case "trap":
      if (!h) return say("Where? trap db");
      if (h.trap) return say("There is one there already.");
      if (w.hosts.filter((x) => x.trap).length >= 2) return say("Both traps are in use.");
      h.trap = true; note(w, "blue", `Set a trap on ${h.id}`);
      return say(`Silent alarm set on ${h.id}.`);
    default: return say(`${cmd}: command not found. Type help.`);
  }
}

// ---- the terminal ----
export function run(w: World, side: Side, raw: string, depth = 0): Omit<Line, "side"> {
  const say = (text: string, kind: Line["kind"] = "plain") => ({ text, kind });
  const line = raw.trim().replace(/\s+/g, " ");
  const [cmd, ...rest] = line.toLowerCase().split(" ");
  const arg = rest.join(" ");
  const mine = w.scripts.filter((s) => s.side === side);

  if (cmd === "save") {
    const m = line.match(/^save ([\w-]{1,16}\.sh) (.+)$/i);
    if (!m) return say("Like this: save hunt.sh logs web; netflow");
    const name = m[1].toLowerCase();
    if (mine.length >= 8 && !mine.some((s) => s.name === name)) return say("Eight scripts is the limit.");
    w.scripts = w.scripts.filter((s) => s.side !== side || s.name !== name);
    w.scripts.push({ side, name, body: m[2] });
    return say(`Saved. Run it with: sh ${name}`);
  }
  if (line.includes(";") || cmd === "sh") {
    if (depth > 1) return say("A script cannot run that deep.", "bad");
    let body = line;
    if (cmd === "sh" && !line.includes(";")) {
      const s = mine.find((x) => x.name === arg);
      if (!s) return say("No such script. ls lists them.");
      body = s.body;
    }
    const parts = body.split(";").map((x) => x.trim()).filter(Boolean).slice(0, 5);
    const outs = parts.map((p) => ({ p, r: run(w, side, p, depth + 1) }));
    const kinds = outs.map((o) => o.r.kind);
    return say(outs.map((o) => `# ${o.p}\n${o.r.text}`).join("\n\n"), kinds.includes("bad") ? "bad" : kinds.includes("good") ? "good" : "plain");
  }
  if (cmd === "ls") return say(mine.map((s) => s.name).join("\n"));
  if (cmd === "cat") return say(mine.find((s) => s.name === arg)?.body.split(/;\s*/).join("\n") ?? "No such script. ls lists them.");
  if (cmd === "hint") return say(w.level === "expert" ? "Not on expert." : hint(w, side));

  const before = w.sessions.length;
  const out = (side === "red" ? red : blue)(w, cmd, arg);
  if (w.sessions.length > before) {
    const h = host(w, w.sessions.at(-1)!.host)!;
    if (h.trap) {
      h.trap = false; w.ringing.push(h.id);
      log(w, h.id, `trap: someone just signed in to ${h.id}`, true);
      note(w, "blue", `The trap on ${h.id} went off`);
    }
  }
  if (w.uptime <= 0) finish(w, "red", "The defenders shut down their own company.");
  return out;
}

export function hint(w: World, side: Side): string {
  if (side === "red") {
    if (!w.mapped) return "Start with a map: nmap. Then staff.";
    if (w.blocked.includes(myIp(w))) return "They blocked your address. relay gives you a fresh one.";
    const on = (h: string) => w.sessions.some((s) => s.host === h);
    if (on("db") && !w.vault!.open) return w.vault!.read ? "You have the memo. The other half of the clue is on their website: site." : "The vault code is written down in the shared files. read files, while you are on it.";
    if (on("db")) return w.copying ? "Leave a door on db while it copies." : "You are on db. copy slow is quieter, copy fast is quicker.";
    if (w.sessions.length) {
      const reach = w.users.find((u) => u.leaked && u.access.includes("db"));
      if (reach) return "One of your passwords opens db. Check loot, then ssh.";
      return on("files") ? "Someone with more access has used files. Try creds files." : "Look for saved passwords where you are, then hop to files.";
    }
    if (w.doors.length) return "You left a door. connect takes you back.";
    if (w.users.some((u) => u.leaked)) return "You have a password. Which outside machine does that job use, web or desk?";
    return "The staff page gives people away. Who clicks on everything? Who has a lazy password?";
  }
  if (w.logs.some((l) => l.text.startsWith("vault: WRONG"))) return "Somebody is guessing the vault code. rotate changes it, but find how they reached db.";
  if (w.copying) return "Something is leaving db. Compare netflow twice, then act.";
  if (w.doors.length && !w.sessions.length) return "It is quiet, but ps may show a program in an odd folder.";
  if (w.sessions.length) return "Someone is in. grep Accepted, then use who on each name: should they be awake?";
  return "Try grep Failed. One address failing on many names is different from one person mistyping.";
}

// ---- time passing: called every few seconds while a match runs ----
// `now` is seconds since the start. Commands move w.t too, so copying keeps its own step, dt.
export function beat(w: World, dt: number, bots: Side[], now = w.t + dt): Line[] {
  const lines: Line[] = [];
  const tell = (side: Side, text: string, kind: Line["kind"] = "plain") => void lines.push({ side, text, kind });
  w.t = Math.max(w.t, now);
  const chatter = { guided: 0.35, hard: 0.6, expert: 0.95 }[w.level];
  if (Math.random() < chatter) noise(w);
  if (w.level === "expert" && Math.random() < 0.5) noise(w);

  for (const m of w.mails.filter((x) => x.at <= w.t)) {
    const u = user(w, m.user)!;
    u.phished = true;
    if (u.gullible) {
      u.leaked = true;
      log(w, "mail", `proxy: ${u.name} opened an unknown sign-in page`, true);
      note(w, "red", `${u.name} typed a password into the fake page`);
      tell("red", `${u.name} took the bait. You have the password.`, "good");
    } else {
      log(w, "mail", `helpdesk: ${u.name} reported a suspicious email`, true);
      tell("red", `${u.name} did not fall for it, and reported you.`, "bad");
      tell("blue", `Helpdesk: ${u.name} reported a suspicious email. Did anyone else get one?`, "bad");
    }
  }
  w.mails = w.mails.filter((x) => x.at > w.t);

  const before = w.sessions.length;
  prune(w);
  if (w.sessions.length < before) tell("red", "A machine went offline and took your connection with it.", "bad");

  for (const h of w.ringing) tell("blue", `ALARM: someone just signed in to ${h}.`, "bad");
  w.ringing = [];

  if (w.copying) {
    const was = w.copied;
    w.copied = Math.min(100, w.copied + w.copying * dt);
    if (was < 50 && w.copied >= 50) { call(w, "blue", "h2"); tell("red", "Half the database is yours.", "good"); }
    if (w.copying > 1 && w.level !== "expert" && was < 20 && w.copied >= 20) tell("blue", "Traffic monitor: something unusual is leaving the network.", "bad");
    if (w.copied >= 100) finish(w, "red", "The whole customer database was copied.");
  }
  if (!w.winner && w.t >= DUEL_S) finish(w, "blue", "The attackers ran out of time.");

  if (!w.winner) for (const side of bots) {
    const pace = side === "red" ? { guided: 0.13, hard: 0.22, expert: 0.4 }[w.level] : { guided: 0.2, hard: 0.3, expert: 0.45 }[w.level];
    if (Math.random() < pace) {
      const move = side === "red" ? redBot(w) : blueBot(w);
      if (move) run(w, side, move);
    }
  }
  return lines;
}

function redBot(w: World): string | null {
  const on = (h: string) => w.sessions.some((s) => s.host === h);
  const canUse = (h: string) => w.users.find((u) => u.leaked && u.access.includes(h) && isUp(w, h));
  if (!w.mapped) return "nmap";
  if (w.blocked.includes(myIp(w))) return "relay";
  if (on("db") && !w.vault!.open) {
    if (w.vault!.read) return Math.random() < 0.6 ? `unlock ${w.vault!.code}` : null;
    return on("files") ? "read files" : null;
  }
  if (on("db")) {
    if (!w.copying) return w.level === "expert" || w.t < 330 ? "copy slow" : "copy fast";
    if (!w.doors.some((d) => d.host === "db") && Math.random() < 0.5) return "door db";
    return Math.random() < 0.15 ? "wipe db" : null;
  }
  if (w.sessions.length) {
    const db = canUse("db");
    if (db) return `ssh ${db.name}@db`;
    if (on("files")) return "creds files";
    const files = canUse("files");
    if (files && isUp(w, "files")) return `ssh ${files.name}@files`;
    return `creds ${w.sessions[0].host}`;
  }
  const door = w.doors.find((d) => isUp(w, d.host));
  if (door) return `connect ${door.host}`;
  for (const h of shuffle(OUTSIDE)) { const u = canUse(h); if (u) return `ssh ${u.name}@${h}`; }
  if (w.mails.length) return null;
  const targets = w.users.filter((u) => !u.leaked && (w.level === "guided" ? !u.phished : u.gullible));
  return targets.length && Math.random() < 0.7 ? `phish ${pick(targets).name}` : `spray ${pick(OUTSIDE)}`;
}

// The computer defender only reacts to things that really are in the logs.
function blueBot(w: World): string | null {
  const eye = { guided: 0.3, hard: 0.4, expert: 0.55 }[w.level];
  if (Math.random() > eye) return null;
  const seen = w.logs.filter((l) => l.real && l.t < w.t - 12 && l.t > w.t - 100);
  if (w.copying > 1 || (w.copying && Math.random() < 0.3)) return !isUp(w, "db") ? null : w.vault!.open && Math.random() < 0.4 ? "rotate" : "isolate db";
  const ip = seen.map((l) => l.text.match(/(?:from|to) (\d+\.\d+\.\d+\.\d+)/)?.[1]).find((x) => x && !x.startsWith("10.") && !w.blocked.includes(x));
  const name = seen.map((l) => l.text.match(/Accepted password for (\S+)/)?.[1]).find((x) => x && user(w, x)?.leaked);
  if (name && Math.random() < 0.6) return `reset ${name}`;
  if (ip && Math.random() < 0.5) return `block ${ip}`;
  const door = w.doors[0];
  if (door && Math.random() < 0.4) return `kill ${door.host} ${door.pid}`;
  return !w.hosts.some((h) => h.trap) ? "trap db" : null;
}
