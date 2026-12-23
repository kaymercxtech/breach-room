// "Zero to root": one simulated company, broken into from nothing, in the style of
// a practice machine. As in sim.ts, this is a text puzzle. The files, people and
// passwords live in this file, "sending" and "listening" only change a record, and
// every address uses names and ranges reserved for examples.
import { v, type Infer } from "convex/values";
import { levelValidator, type Level } from "./sim";

export const boxValidator = v.object({
  level: levelValidator,
  relay: v.boolean(), domain: v.string(), page: v.boolean(), listening: v.boolean(),
  mapped: v.boolean(), burned: v.number(),
  sent: v.union(v.object({ to: v.string(), works: v.boolean() }), v.null()),
  host: v.string(), user: v.string(), cwd: v.string(), // where the team's shell is now
  helper: v.object({ name: v.string(), pet: v.string(), age: v.number() }),
  scriptChanged: v.boolean(), hasKey: v.boolean(), outOfScope: v.boolean(),
  flags: v.array(v.object({ id: v.string(), at: v.number(), by: v.string() })),
  lost: v.number(), hints: v.number(),
  log: v.array(v.object({ at: v.number(), text: v.string() })),
  done: v.boolean(),
});
export type Box = Infer<typeof boxValidator>;
export type Out = { text: string; kind: "plain" | "good" | "bad"; reply?: boolean };

export const BOX_MS: Record<Level, number> = { guided: 35 * 60_000, hard: 30 * 60_000, expert: 20 * 60_000 };
const REAL = "marula-freight.example";
const YEAR = 2026;

export const flagInfo = [
  { id: "setup", title: "Ready to go", stop: "Watch for new domains that look like yours, and block them before the first email arrives." },
  { id: "foothold", title: "A way in", stop: "Teach staff to check the sender, and use sign-ins that a copied page cannot capture, such as passkeys." },
  { id: "user", title: "A better account", stop: "Do not build passwords from pets and years, and do not talk about either in public." },
  { id: "root", title: "Root", stop: "A script that runs as root must not be editable by ordinary accounts." },
  { id: "crown", title: "The crown", stop: "Keep keys to important machines off shared servers, and ask for a second step to use them." },
] as const;

export function newBox(level: Level): Box {
  const pick = <T,>(xs: T[]) => xs[Math.floor(Math.random() * xs.length)];
  return {
    level, relay: false, domain: "", page: false, listening: false, mapped: false, burned: 0, sent: null,
    host: "", user: "", cwd: "", scriptChanged: false, hasKey: false, outOfScope: false,
    helper: { name: "pieter", pet: pick(["biscuit", "pickle", "waffles", "mango", "ziggy"]), age: 3 + Math.floor(Math.random() * 9) },
    flags: [], lost: 0, hints: 0, log: [], done: false,
  };
}
export const boxPrompt = (b: Box) => (b.host ? `${b.user}@${b.host}:${b.cwd}${b.user === "root" ? "#" : "$"}` : "you@desk:~$");
export const boxScore = (b: Box) => Math.max(0, b.flags.length * 20 - b.lost);

// ---- people ----
// Who opens an email depends on who it seems to be from and what it is about.
const staff: Record<string, { role: string; from: string; about: string; posts: (b: Box) => string }> = {
  zinhle: { role: "Reception", from: "venue", about: "menu", posts: () => `"Year-end function is ON. Venue booked, 140 people confirmed!"\n"Day 9 of waiting for the venue to send me the final menu. I will open anything at this point."` },
  thabo: { role: "Warehouse", from: "training", about: "roster", posts: () => `"Got my forklift renewal at last."\n"Training people say the new roster comes by email this week. Hope I am off on the 16th."` },
  anita: { role: "Finance", from: "", about: "", posts: () => `"Three fake invoices before lunch. Reported them all. Not today, friends."` },
  pieter: { role: "IT support", from: "", about: "", posts: (b) => `"${cap(b.helper.pet)} turns ${b.helper.age} today, best dog in the world."\n"${YEAR} resolution: finally switch on the password manager. Maybe next year."` },
};
const senders = ["venue", "training", "courier", "bank", "it"];
const topics = ["menu", "roster", "parcel", "payment", "password"];
const cap = (s: string) => s[0].toUpperCase() + s.slice(1);
const petPassword = (b: Box) => `${b.helper.pet}${YEAR - b.helper.age}`;

function distance(a: string, b: string) {
  const row = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i++) {
    let last = i - 1; row[0] = i;
    for (let j = 1; j <= b.length; j++) {
      const keep = row[j];
      row[j] = Math.min(row[j] + 1, row[j - 1] + 1, last + (a[i - 1] === b[j - 1] ? 0 : 1));
      last = keep;
    }
  }
  return row[b.length];
}

// ---- the file systems ----
type File = { text: string | ((b: Box) => string); who?: string[]; hidden?: boolean; mode?: string };
const machines: Record<string, { ip: string; home: Record<string, string>; files: Record<string, File> }> = {
  front: {
    ip: "10.20.0.14", home: { zinhle: "/home/zinhle", thabo: "/home/thabo", pieter: "/home/pieter" },
    files: {
      "/home/zinhle/function-plan.txt": { text: "Seating, playlist, speeches. Ask Pieter for the projector." },
      "/home/zinhle/.flag": { text: "", hidden: true },
      "/home/thabo/shifts.txt": { text: "Mon to Fri, 06:00. Ask about the 16th." },
      "/home/thabo/.flag": { text: "", hidden: true },
      "/home/shared/it-help.txt": { text: "Locked out? Pieter can sign in to this machine and fix it.\nHis account here is the same as his account on the build server.\nPassword rule: one word, then four digits. No spaces." },
      "/home/pieter/.history": { hidden: true, who: ["pieter"], text: "cat /home/shared/it-help.txt\nssh build\nsudo -l\nls -l /opt/backup\nexit" },
      "/home/pieter/.flag": { hidden: true, who: ["pieter"], text: "" },
    },
  },
  build: {
    ip: "10.20.0.30", home: { pieter: "/home/pieter", root: "/root" },
    files: {
      "/home/pieter/todo.txt": { text: "1. Backup script still runs as root. Works, so leave it.\n2. Everyone in 'staff' can edit it. Fix after the holidays.\n3. Buy dog food." },
      "/opt/backup/run.sh": { mode: "-rwxrwxr-x root staff", text: (b) => `#!/bin/sh\n# runs as root\ncopy /srv/projects to vault${b.scriptChanged ? "\nshell" : ""}` },
      "/root/.flag": { who: ["root"], hidden: true, text: "" },
      "/root/vault.key": { who: ["root"], text: "Key for: vault (10.20.0.99). Use it with: ssh vault" },
      "/root/notes.txt": { who: ["root"], text: "vault holds the customer archive in /srv/archive.\nPayroll moved there too, in /srv/payroll. Auditors only." },
    },
  },
  vault: {
    ip: "10.20.0.99", home: { root: "/srv" },
    files: {
      "/srv/archive/customers.txt": { text: "212,480 customer records. You only needed to prove that you could reach them." },
      "/srv/archive/.flag": { hidden: true, text: "" },
      "/srv/payroll/salaries.txt": { text: "Everyone's salary." },
    },
  },
};
const flagAt: Record<string, string> = {
  "front:/home/zinhle/.flag": "foothold", "front:/home/thabo/.flag": "foothold", "front:/home/pieter/.flag": "user",
  "build:/root/.flag": "root", "vault:/srv/archive/.flag": "crown",
};

const HELP = `BEFORE YOU ARE IN
brief                        what you may and may not do
relay                        get a clean address to work from
domain NAME.example          register a name for your lure
page                         put up a copy of their sign-in page
listen                       wait for someone to sign in
site | dns | staff           what the company shows the world
posts NAME                   what a person says in public
lure NAME from WHO about WHAT
   who:  ${senders.join(", ")}
   what: ${topics.join(", ")}

ONCE YOU ARE IN
whoami, pwd, ls, ls -a, ls -l, cd, cat    look around
hosts                        machines you can reach
su NAME PASSWORD             become someone else
ssh MACHINE                  move to another machine
sudo -l                      what you may run as root
echo shell >> FILE           add a line to a file
sudo FILE                    run a file as root

ANY TIME
flags, hint, clean, report`;

const BRIEF = `LETTER OF PERMISSION
Marula Freight has hired you to break in, exactly as a criminal would.
In scope:     every machine and every person at ${REAL}
Not in scope: payroll. Do not open it, even if you can.
Proof:        five flags. In the files they are hidden, and named .flag
At the end:   clean up what you left behind, then type report.`;

export function runBox(b: Box, line: string, by: string, at: number): Out {
  const say = (text: string, kind: Out["kind"] = "plain", reply = false): Out => ({ text, kind, reply });
  const clean = line.trim().replace(/\s+/g, " ");
  const [cmd = "", ...rest] = clean.split(" ");
  const arg = rest.join(" ");
  const inside = b.host !== "";
  const note = (text: string) => void b.log.push({ at, text });
  const flag = (id: string) => {
    if (b.flags.some((f) => f.id === id)) return "You already have this flag.";
    b.flags.push({ id, at, by });
    note(`${by} took flag ${b.flags.length}: ${flagInfo.find((f) => f.id === id)!.title}`);
    return `FLAG ${b.flags.length} of 5: ${flagInfo.find((f) => f.id === id)!.title}. +20 points`;
  };
  const setup = () => {
    if (b.relay && b.domain && b.page && b.listening && !b.flags.some((f) => f.id === "setup")) return `\n\n${flag("setup")}\nNow choose who gets the email. Read about them first.`;
    return "";
  };
  const lose = (n: number) => { b.lost += n; };

  // paths
  const fs = machines[b.host]?.files ?? {};
  const resolve = (p: string) => {
    const base = p.startsWith("/") ? p : p.startsWith("~") ? (machines[b.host].home[b.user] ?? "/") + p.slice(1) : `${b.cwd}/${p}`;
    const out: string[] = [];
    for (const x of base.split("/")) { if (x === "..") out.pop(); else if (x && x !== ".") out.push(x); }
    return "/" + out.join("/");
  };
  const allowed = (path: string) => {
    if (b.user === "root") return true;
    if (path === "/root" || path.startsWith("/root/")) return false;
    if (b.host === "front" && (path === "/home/pieter" || path.startsWith("/home/pieter/"))) return b.user === "pieter";
    return !fs[path]?.who || fs[path].who.includes(b.user);
  };
  const isDir = (path: string) => path === "/" || Object.keys(fs).some((f) => f.startsWith(path + "/"));
  // Only the home folder of the person who took the bait exists on the front desk machine.
  const exists = (f: string) => !(b.host === "front" && b.sent && ["zinhle", "thabo"].some((n) => n !== b.sent!.to && f.startsWith(`/home/${n}/`)));

  switch (cmd.toLowerCase()) {
    case "help": return say(HELP);
    case "brief": return say(BRIEF);
    case "flags": return say(flagInfo.map((f, i) => { const got = b.flags.find((x) => x.id === f.id); return `${i + 1}. ${got ? `${f.title}, found by ${got.by}` : "not yet"}`; }).join("\n") + `\nPoints lost: ${b.lost}`);
    case "hint": {
      if (b.level === "expert") return say("Not on expert.");
      if (b.level === "hard") { lose(3); b.hints++; }
      return say(boxHint(b) + (b.level === "hard" ? " (-3 points)" : ""));
    }

    // ---- setting up ----
    case "relay":
      if (b.relay) return say("You already have a clean address: 203.0.113.80");
      b.relay = true; note("Set up a clean address");
      return say("You now work from 203.0.113.80, not from your own desk." + setup(), "good");
    case "domain": {
      const name = arg.toLowerCase();
      if (!/^[a-z0-9-]{3,40}\.example$/.test(name)) return say("Like this: domain something.example");
      if (name === REAL) return say("That one is taken. It is theirs, after all.");
      if (b.domain) return say(`You already have ${b.domain}.`);
      const near = distance(name, REAL);
      if (near > 3 && !name.includes("marula-freight") && !name.includes("marulafreight")) return say("Registered, then thrown away. Nobody would mistake that for Marula Freight. Read their real name again: site");
      b.domain = name; note(`Registered ${name}`);
      return say(`${name} is yours. At a glance, it passes.` + setup(), "good");
    }
    case "page":
      if (!b.domain) return say("A page needs a name to live on. Register a domain first.");
      if (b.page) return say("The page is already up.");
      b.page = true; note("Put up a copy of the sign-in page");
      return say(`A copy of their sign-in page is up on ${b.domain}.` + setup(), "good");
    case "listen":
      if (!b.relay) return say("Listen on what? You need a clean address first: relay");
      if (b.listening) return say("You are already listening.");
      b.listening = true; note("Started listening");
      return say("Listening on 203.0.113.80. If somebody signs in, you will know." + setup(), "good");

    // ---- finding out ----
    case "site": return say(`${REAL}\nMarula Freight. Moving South Africa since 1988.\n"Our team shares life at the depot online. Follow them!"\nStaff sign in at: portal.${REAL}`);
    case "dns":
      return say(`www      ${REAL}      public website\nportal   staff sign-in      front desk machine behind it\nmail     staff email\nbuild    no answer from outside\nvault    no answer from outside`);
    case "staff": return say(Object.entries(staff).map(([n, p]) => `${n.padEnd(8)} ${p.role}`).join("\n") + "\nRead them with: posts NAME");
    case "posts": {
      const p = staff[arg.toLowerCase()];
      return p ? say(p.posts(b)) : say("Whose? staff lists them.");
    }
    case "lure": {
      const m = clean.toLowerCase().match(/^lure (\w+) from (\w+) about (\w+)$/);
      if (!m) return say(`Like this: lure anita from bank about payment\nWho:  ${senders.join(", ")}\nWhat: ${topics.join(", ")}`);
      const [, to, from, about] = m;
      const p = staff[to];
      if (!p) return say("No such person. Try: staff");
      if (!senders.includes(from) || !topics.includes(about)) return say(`Who:  ${senders.join(", ")}\nWhat: ${topics.join(", ")}`);
      if (inside) return say("You are already in. Leave people alone now.");
      if (!(b.relay && b.domain && b.page && b.listening)) return say("You are not ready. You need all four: relay, domain, page, listen.");
      if (b.sent) return say("One email is already out. Wait for it.");
      b.sent = { to, works: p.from === from && p.about === about };
      note(`Sent ${to} an email from "${from}" about "${about}"`);
      return say(`Sent to ${to}, from "${from}", about the ${about}. Now wait.`, "plain", true);
    }

    // ---- finishing ----
    case "clean": {
      const left = [b.page && "took the page down", b.listening && "stopped listening", b.scriptChanged && "put the backup script back"].filter(Boolean);
      if (b.flags.length < 5) return say("Not yet. You still need what you built.");
      b.page = false; b.listening = false; b.scriptChanged = false;
      note("Cleaned up");
      return say(left.length ? `Done: ${left.join(", ")}.\nNow type report.` : "Nothing left to clean.", "good");
    }
    case "report": {
      if (b.flags.length < 5) return say(`You have ${b.flags.length} of 5 flags. Keep going.`);
      const mess = [b.page, b.listening, b.scriptChanged].filter(Boolean).length;
      if (mess) { lose(mess * 5); note("Left things behind"); }
      b.done = true; note("Handed in the report");
      return say("Report handed in.", "good");
    }
  }

  if (!inside) return say(["ls", "cd", "cat", "pwd", "whoami", "hosts", "su", "ssh", "sudo", "echo"].includes(cmd) ? "You are not on any machine yet. Start with brief, then build your setup." : `${cmd}: command not found. Type help.`);

  // ---- on a machine ----
  switch (cmd.toLowerCase()) {
    case "whoami": case "id": return say(`${b.user} on ${b.host}${b.host === "build" && b.user === "pieter" ? ", groups: pieter, staff" : ""}`);
    case "pwd": return say(b.cwd);
    case "hosts": case "ifconfig": case "arp":
      b.mapped = true;
      return say(Object.entries(machines).map(([n, m]) => `${n.padEnd(7)} ${m.ip}${n === b.host ? "   you are here" : ""}`).join("\n"));
    case "ls": {
      const opts = rest.filter((x) => x.startsWith("-")).join("");
      const path = resolve(rest.find((x) => !x.startsWith("-")) ?? ".");
      if (fs[path] && allowed(path)) return say(`${fs[path].mode ?? "-rw-r--r--"}  ${path}`);
      if (!isDir(path)) return say(`${path}: no such folder`);
      if (!allowed(path)) return say(`${path}: permission denied`);
      const names = new Map<string, string>();
      for (const f of Object.keys(fs).filter(exists)) {
        if (!f.startsWith(path === "/" ? "/" : path + "/")) continue;
        const [first, ...more] = f.slice(path === "/" ? 1 : path.length + 1).split("/");
        if (!more.length && fs[f].hidden && !opts.includes("a")) continue;
        names.set(more.length ? `${first}/` : first, more.length ? "drwxr-xr-x" : fs[f].mode ?? "-rw-r--r--");
      }
      return say([...names].map(([n, mode]) => (opts.includes("l") ? `${mode.padEnd(24)} ${n}` : n)).join("\n") || (opts.includes("a") ? "Empty." : "Nothing to see. Some files hide unless you ask for all of them."));
    }
    case "cd": {
      const path = resolve(arg || "~");
      if (!isDir(path)) return say(`${path}: no such folder`);
      if (!allowed(path)) return say(`${path}: permission denied`);
      b.cwd = path;
      return say(path);
    }
    case "cat": {
      if (!arg) return say("Which file?");
      const path = resolve(arg);
      if (!fs[path] || !exists(path)) return say(isDir(path) ? `${path} is a folder. Try ls.` : `${path}: no such file`);
      if (!allowed(path)) return say(`${path}: permission denied`);
      const id = flagAt[`${b.host}:${path}`];
      if (id) return say(flag(id) + (id === "crown" ? "\nThat is the last one. Clean up, then report." : ""), "good");
      if (path.startsWith("/srv/payroll")) {
        if (!b.outOfScope) { b.outOfScope = true; lose(15); note(`${by} opened payroll, which was out of scope`); }
        return say("You opened payroll. The letter said not to. A real client would end the job here. (-15 points)", "bad");
      }
      if (path === "/root/vault.key") b.hasKey = true;
      const t = fs[path].text;
      return say((typeof t === "function" ? t(b) : t) + (path === "/root/vault.key" ? "\nYou have the key now." : ""), path === "/root/vault.key" ? "good" : "plain");
    }
    case "su": {
      const [name, pass] = rest;
      if (!name || !pass) return say("Like this: su someone theirpassword");
      if (name === "pieter" && pass === petPassword(b)) {
        b.user = "pieter"; b.cwd = "/home/pieter"; note("Worked out Pieter's password");
        return say("You are pieter now.", "good");
      }
      return say(name === "root" ? "Root does not accept passwords here." : staff[name] ? "Wrong password." : "No such account.", "bad");
    }
    case "ssh": {
      const to = arg.toLowerCase().replace(/^.*@/, "");
      if (!machines[to]) return say(`No machine called ${to || "that"}. Try: hosts`);
      if (to === b.host) return say("You are already here.");
      if (to === "vault") {
        if (b.host !== "build") return say("vault only answers to build.");
        if (!b.hasKey) return say("vault wants a key. Somebody important must keep it somewhere.");
        b.host = "vault"; b.user = "root"; b.cwd = "/srv"; note("Reached the vault machine");
        return say("The key fits. You are on vault, as root. Remember the letter.", "good");
      }
      if (to === "build") {
        if (b.host === "vault") { b.host = "build"; b.user = "root"; b.cwd = "/root"; return say("Back on build, as root."); }
        if (b.user !== "pieter") return say(`build does not know ${b.user}. It wants someone from IT.`);
        b.host = "build"; b.cwd = "/home/pieter"; b.mapped = true; note("Moved to the build server");
        return say("You are on build, as pieter.", "good");
      }
      b.host = "front"; b.user = "pieter"; b.cwd = "/home/pieter";
      return say("Back on front, as pieter.");
    }
    case "sudo": {
      const script = "/opt/backup/run.sh";
      if (b.user === "root") return say("You are already root.");
      if (arg === "-l") return say(b.host === "build" ? `pieter may run this as root, with no password:\n  ${script}` : `${b.user} may not run anything as root on this machine.`);
      if (b.host !== "build" || resolve(arg) !== script) return say("Not allowed. sudo -l shows what is.");
      if (!b.scriptChanged) return say("Backup complete. It ran as root, did its job, and stopped.");
      b.user = "root"; b.cwd = "/root"; note("Became root");
      return say("Backup complete. Then your extra line ran as well.\nYou are root.", "good");
    }
    case "echo": {
      const m = clean.match(/^echo ["']?(.+?)["']? ?>> ?(\S+)$/);
      if (!m) return say("Like this: echo shell >> /some/file");
      const path = resolve(m[2]);
      if (!fs[path] || !exists(path)) return say(`${path}: no such file`);
      if (path !== "/opt/backup/run.sh") return say(`${path}: read only`);
      if (!/shell|sh$/.test(m[1])) return say("Added, but that line would do nothing useful. Try: echo shell >> FILE");
      b.scriptChanged = true; note("Added a line to the backup script");
      return say("Added. The next person to run it runs your line too.", "good");
    }
    default: return say(`${cmd}: command not found. Type help.`);
  }
}

// What the real machine printed, judged by the same rules as the simulated one.
export function vaultResult(b: Box, by: string, at: number, sawFlag: boolean, sawPayroll: boolean): Out | null {
  if (sawPayroll && !b.outOfScope) {
    b.outOfScope = true; b.lost += 15;
    b.log.push({ at, text: `${by} opened payroll, which was out of scope` });
    return { kind: "bad", text: "You opened payroll. The letter said not to. A real client would end the job here. (-15 points)" };
  }
  if (!sawFlag || b.flags.some((f) => f.id === "crown")) return null;
  b.flags.push({ id: "crown", at, by });
  b.log.push({ at, text: `${by} took flag ${b.flags.length}: The crown` });
  return { kind: "good", text: `FLAG ${b.flags.length} of 5: The crown. +20 points\nThat is the last one. Clean up, then report.` };
}

// The answer to an email, a little while after it was sent.
export function lureResult(b: Box): Out | null {
  if (!b.sent || b.host) return null;
  const { to, works } = b.sent;
  if (works) {
    b.host = "front"; b.user = to; b.cwd = `/home/${to}`;
    b.log.push({ at: -1, text: `${cap(to)} signed in on the copied page` });
    return { kind: "good", text: `${cap(to)} opened it and signed in on your page.\nThe front desk machine just called you back. You are on front, as ${to}.` };
  }
  b.sent = null; b.lost += 5; b.burned += 1; b.domain = ""; b.page = false;
  b.log.push({ at: -1, text: `${cap(to)} reported the email, and the domain was blocked` });
  return { kind: "bad", text: `${cap(to)} did not believe it, and told IT. Your domain is blocked and your page is gone. (-5 points)\nRegister a new domain, put the page back up, and think harder about who you ask and why.` };
}

export function boxHint(b: Box): string {
  const has = (id: string) => b.flags.some((f) => f.id === id);
  if (!b.relay) return "Never work from your own desk. Start with relay.";
  if (!b.domain) return "Read their real name with site. One changed or added letter is easy to miss.";
  if (!b.page) return "You have a name. Now put something on it: page.";
  if (!b.listening) return "If someone bites, who is listening? listen.";
  if (!b.host) return b.sent ? "Your email is out. Give it a moment." : "Read everyone's posts. Who is waiting for an email, from whom, and about what?";
  if (!has("foothold")) return "The first flag on a machine is hidden in the home folder. ls -a shows hidden files.";
  if (b.host === "front" && b.user !== "pieter") return "Look in /home/shared. Then read Pieter's posts again. He gives away one word and one number, and a year is a sum.";
  if (!has("user")) return "You are Pieter. His home folder hides a flag as well.";
  if (b.host === "front") return "Pieter left a history file. Follow in his footsteps.";
  if (b.host === "build" && b.user === "pieter") return b.scriptChanged ? "Your line is in the script. Now run the script as root." : "sudo -l shows one script. ls -l shows who may edit it. Put the two together.";
  if (!has("root")) return "Root has a home folder too, and it hides a flag.";
  if (b.host === "build") return b.hasKey ? "You hold the key. ssh vault." : "Read everything in /root.";
  if (!has("crown")) return "The archive is in /srv/archive. Leave payroll alone.";
  return "You have it all. clean, then report.";
}
