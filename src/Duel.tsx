import { useEffect, useRef, useState } from "react";
import { useMutation, useQuery } from "convex/react";
import type { FunctionReturnType } from "convex/server";
import { api } from "../convex/_generated/api";
import { CallCard, CopyButton, clock, fail, token, useCalls } from "./shared";
import { unlockSound } from "./sound";

type View = NonNullable<FunctionReturnType<typeof api.duel.view>>;
type Player = { name: string; side: string | null };
type Send = (line: string) => Promise<unknown>;
// What the shared desktop needs to know. Each terminal room fills this in.
export type Setup = { goal: string; intro: string; prompt: string; words: string[]; quick: string[]; against: string; panel: string; empty: string; mates: string[] };

const words = {
  red: ["nmap", "staff", "phish", "spray", "ssh", "creds", "door", "connect", "relay", "wipe", "site", "read", "unlock", "copy", "loot"],
  blue: ["status", "logs", "grep", "ps", "netflow", "who", "block", "reset", "kill", "isolate", "rebuild", "trap", "rotate"],
};
const quick = { red: ["nmap", "staff", "site", "loot"], blue: ["status", "netflow", "grep accepted", "who"] };

export default function Duel({ code, left, players }: { code: string; left: number; players: Player[] }) {
  const view = useQuery(api.duel.view, { code, token });
  const send = useMutation(api.duel.command);
  if (!view) return <main><p>Connecting…</p></main>;
  if (view.report) return <DuelReport view={view} report={view.report} players={players} />;
  const red = view.side === "red";
  const mates = players.filter((p) => (p.side ?? "blue") === view.side).map((p) => p.name);
  const rivals = players.length - mates.length;
  return <Desktop left={left} view={view} send={(line) => send({ code, token, line })} setup={{
    mates,
    goal: red ? "Attack: steal the customer database" : "Defend: find them and throw them out",
    intro: `Type help to see your tools. The whole team shares this screen.\n${red ? "Chain commands with ; or save them as a script." : "Staff work here at night too, so not every sign-in is an attack."}`,
    prompt: red ? "redteam@field:~$" : "soc@shop:~$",
    words: words[view.side], quick: quick[view.side],
    against: `Against you: ${rivals ? `${rivals} ${rivals === 1 ? "person" : "people"}` : `the computer, ${view.level}`}`,
    panel: red ? "Progress" : "Your company", empty: "Nothing mapped yet. Run nmap.",
  }} />;
}

export function Desktop({ left, view, send, setup }: { left: number; view: Omit<View, "report">; send: Send; setup: Setup }) {
  const { mates, prompt } = setup;
  const { sound, talking, banner, toggle, replay } = useCalls(view.calls, view.lines.filter((l) => !l.by).map((l) => l.id));
  const [line, setLine] = useState("");
  const [past, setPast] = useState<string[]>([]);
  const [at, setAt] = useState(0);
  const input = useRef<HTMLInputElement>(null);
  const screen = useRef<HTMLDivElement>(null);

  const follow = () => { screen.current?.scrollTo(0, screen.current.scrollHeight); };
  useEffect(follow, [view.lines.at(-1)?.id, view.lines.at(-1)?.out.length]); // the list is capped, so its length stops changing
  const [old] = useState(() => new Set<string>(view.lines.map((l) => l.id))); // already on screen: show at once

  const go = (text: string) => {
    if (!text.trim()) return;
    unlockSound();
    setPast((p) => [...p, text]); setAt(past.length + 1); setLine("");
    send(text).catch(fail);
  };
  const insert = (word: string) => { setLine((l) => (l && !/[\s@]$/.test(l) ? `${l} ${word}` : l + word)); input.current?.focus(); };
  const onKey = (e: React.KeyboardEvent) => {
    if (e.key === "ArrowUp" || e.key === "ArrowDown") {
      e.preventDefault();
      const next = Math.max(0, Math.min(past.length, at + (e.key === "ArrowUp" ? -1 : 1)));
      setAt(next); setLine(past[next] ?? "");
    } else if (e.key === "Tab" && line) {
      const last = line.split(/[\s@]/).at(-1)!.toLowerCase();
      const match = last && [...setup.words, ...view.machines.map((m) => m.id), ...view.scripts].find((w) => w.startsWith(last));
      if (match) { e.preventDefault(); setLine(line.slice(0, line.length - last.length) + match + " "); }
    }
  };
  return (
    <main className={`desk ${view.side}`}>
      {banner}
      <header className="panel">
        <strong className={left <= 60 ? "late" : ""} aria-label={`${left} seconds left`}>{clock(left)}</strong>
        <span>{setup.goal}</span>
        <button aria-pressed={sound} onClick={toggle}>Sound {sound ? "on" : "off"}</button>
      </header>

      <section className="window term" aria-label="Terminal">
        <h2>Terminal: {mates.join(", ")}</h2>
        <div className="screen" ref={screen} onClick={() => { if (!getSelection()?.toString()) input.current?.focus(); }}>
          <pre className="plain">{setup.intro}</pre>
          {view.lines.map((l) => (
            <div key={l.id}>
              {l.by && <p className="typed"><b>{mates.length > 1 ? `${l.by} ` : ""}{l.prompt || prompt}</b> {l.line}</p>}
              <pre className={l.by ? l.kind : `${l.kind} news`}>{old.has(l.id) ? l.out : <Printed text={l.out} onGrow={follow} />}</pre>
            </div>
          ))}
        </div>
        <form onSubmit={(e) => { e.preventDefault(); go(line); }}>
          <label htmlFor="cmd">{prompt}</label>
          <input id="cmd" ref={input} value={line} onChange={(e) => setLine(e.target.value)} onKeyDown={onKey}
            autoFocus autoComplete="off" autoCapitalize="off" autoCorrect="off" spellCheck={false} maxLength={160} />
          <button>Run</button>
        </form>
        <div className="chips">
          {[...setup.quick, "help", ...(view.level === "expert" ? [] : ["hint"]), ...view.scripts.map((s) => `sh ${s}`)].map((c) => (
            <button key={c} onClick={() => go(c)}>{c}</button>
          ))}
        </div>
      </section>

      <section className="window" aria-label="Status">
        <h2>{setup.panel}</h2>
        <div className="body">
          {view.gauges.map((g) => <Gauge key={g.name} {...g} />)}
          {view.facts.map((f) => <p key={f} className="fact">{f}</p>)}
          {setup.against && <p className="fact">{setup.against}</p>}
        </div>
      </section>

      <section className="window" aria-label="Network">
        <h2>Network</h2>
        <div className="body">
          {view.machines.length === 0 && <p className="fact">{setup.empty}</p>}
          <div className="net">
            {view.machines.map((m) => (
              <button key={m.id} className={m.label.replace(" ", "-")} onClick={() => insert(m.id)} title={`Add ${m.id} to your command`}>
                <b>{m.id}</b><span>{m.ip}</span><span>{m.label === "door left" && !setup.against ? "been there" : m.label || "not yours"}</span>
              </button>
            ))}
          </div>
        </div>
      </section>

      <section className="window calls" aria-label="Calls">
        <h2>Calls</h2>
        {[...view.calls].reverse().map((c) => <CallCard key={c.id} call={c} talking={talking === c.id} onReplay={() => replay(c.id)} />)}
      </section>
    </main>
  );
}

// Output arrives a line or two at a time, as it does from a real machine.
function Printed({ text, onGrow }: { text: string; onGrow: () => void }) {
  const [n, setN] = useState(() => (matchMedia("(prefers-reduced-motion: reduce)").matches ? text.length : 0));
  useEffect(() => {
    onGrow();
    if (n >= text.length) return;
    const t = setTimeout(() => setN(Math.min(text.length, n + Math.max(3, Math.ceil(text.length / 40)))), 18);
    return () => clearTimeout(t);
  }, [n, text]);
  return <>{text.slice(0, n)}{n < text.length && <i className="cursor" />}</>;
}

export function Gauge({ name, value }: { name: string; value: number }) {
  return (
    <div className="gauge">
      <span>{name}</span><b>{value}%</b>
      <meter min={0} max={100} value={value} aria-label={name} />
    </div>
  );
}

function DuelReport({ view, report, players }: { view: View; report: NonNullable<View["report"]>; players: { name: string; side: string | null }[] }) {
  const team = (side: string) => players.filter((p) => (p.side ?? "blue") === side).map((p) => p.name).join(", ") || `The computer, ${view.level}`;
  const share = `Breach Room: I played ${view.side === "red" ? "attack" : "defence"} on ${view.level} and ${report.won ? "won" : "lost"}. ${report.copied}% of the database got out. Your turn: ${location.origin}`;
  return (
    <main className="report wide">
      <h1>{report.won ? "You won." : "You lost."} {report.ending}</h1>
      <p className="lead">{report.copied}% of the customer database got out. The company kept {report.uptime}% of its uptime. It took {clock(report.used)}.</p>
      <p><CopyButton text={share} label="Copy result" done="Result copied" /><a className="again" href="#">Play again</a></p>
      <h2>What really happened</h2>
      <p>Both sides' moves, in order. See what the other side was doing while you were looking elsewhere.</p>
      <div className="replay">
        <h3 className="red">Attack: {team("red")}</h3>
        <h3 className="blue">Defence: {team("blue")}</h3>
        {report.events.map((e, i) => <p key={i} className={e.side}><time>{e.at}</time> {e.text}</p>)}
      </div>
    </main>
  );
}
