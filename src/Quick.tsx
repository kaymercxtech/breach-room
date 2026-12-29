import { useEffect, useRef, useState } from "react";
import { useMutation, useQuery } from "convex/react";
import { api } from "../convex/_generated/api";
import type { Id } from "../convex/_generated/dataModel";
import { Hacker, Rain } from "./Hacker";
import { CallCard, CopyButton, clock, fail, token, useCalls } from "./shared";
import { unlockSound } from "./sound";

// Set by the button on the main page, so one tap is enough. A shared link shows a start button first.
let armed = false;
export function playNow() { unlockSound(); armed = true; location.hash = "now"; }

export default function Quick() {
  const start = useMutation(api.quick.start);
  const [run, setRun] = useState<{ id: Id<"sprints">; skew: number } | null>(null);
  const [waiting, setWaiting] = useState(armed);
  const begin = () => {
    unlockSound(); setWaiting(true); scrollTo(0, 0);
    start({ token }).then((r) => setRun({ id: r.id, skew: Date.now() - r.now })).catch((e) => { setWaiting(false); fail(e); });
  };
  useEffect(() => { if (armed) { armed = false; begin(); } }, []);

  if (run) return <Sprint key={run.id} {...run} again={begin} />;
  if (waiting) return <div className="quick"><main><p>Letting him in…</p></main></div>;
  return (
    <header className="hero">
      <Rain />
      <div>
        <p className="name">Breach Room</p>
        <h1>Catch him in ninety seconds.</h1>
        <p className="lead">A hacker is inside a shop's network, copying its customers. Spot him, see what he is taking, and throw him out.</p>
        <p className="go"><button onClick={begin}>Play now</button><a href="#">See all the rooms</a></p>
      </div>
      <Hacker />
    </header>
  );
}

function Sprint({ id, skew, again }: { id: Id<"sprints">; skew: number; again: () => void }) {
  const view = useQuery(api.quick.view, { id, token });
  const choose = useMutation(api.quick.choose);
  const [now, setNow] = useState(Date.now());
  const heading = useRef<HTMLHeadingElement>(null);
  const { talking, sound, toggle, replay } = useCalls(view?.calls ?? []);
  const over = !!view?.report;
  useEffect(() => {
    if (over) return;
    const t = setInterval(() => setNow(Date.now()), 100);
    return () => clearInterval(t);
  }, [over]);
  const step = view?.step;
  useEffect(() => { if (step || over) heading.current?.focus({ preventScroll: true }); }, [step, over]);
  if (!view) return <div className="quick"><main><p>Letting him in…</p></main></div>;
  if (view.report) return <End view={{ ...view, report: view.report }} again={again} heading={heading} card={<CallCard call={view.calls[0]} talking={talking === view.calls[0].id} onReplay={() => replay(view.calls[0].id)} />} />;

  const spent = Math.max(0, now - skew - view.startedAt) + view.misses * view.missMs;
  const left = Math.max(0, Math.ceil((view.total - spent) / 1000));
  const gone = Math.min(1, spent / view.total);
  const q = view.now!;
  return (
    <div className={left <= 20 ? "quick urgent" : "quick"}>
      <main>
        <p className="sev"><b>Severity 1</b> Intruder on the shop network. You are on call.</p>
        <header>
          <strong className="time" role="timer" aria-label={`${left} seconds left`}>{clock(left)}</strong>
          <div className="loot">
            <p><b>{Math.round(gone * view.records).toLocaleString("en-US")}</b> of {view.records.toLocaleString("en-US")} customers stolen</p>
            <span aria-hidden="true"><i style={{ width: `${gone * 100}%` }} /></span>
          </div>
          <button className="quiet" aria-pressed={sound} onClick={toggle}>Sound {sound ? "on" : "off"}</button>
        </header>
        <div className="spot">
          <section>
            <p className="count">Step {view.step + 1} of 3</p>
            <h1 ref={heading} tabIndex={-1}>{q.ask}</h1>
            <p className="hint">{q.hint}</p>
            <div className="console">
            <p className="tab"><span>Security console</span><span className="rec">Live</span></p>
            <ul>
              {q.options.map((o) => (
                <li key={`${view.step}${o.id}`}>
                  <button disabled={!!o.why} onClick={() => choose({ id, token, step: view.step, option: o.id }).catch(fail)}>{o.text}</button>
                  {o.why && <p role="status"><b>10 seconds lost.</b> {o.why}</p>}
                </li>
              ))}
            </ul>
            <Feed />
            </div>
          </section>
          <aside>
            <CallCard call={view.calls[0]} talking={talking === view.calls[0].id} onReplay={() => replay(view.calls[0].id)} />
          </aside>
        </div>
      </main>
    </div>
  );
}

// Everything else the network is doing while you look. Ordinary noise, none of it a clue.
const noise = ["fw     allow 10.20.4.18 -> shop-web:443", "print  queue 'labels' 1 job done", "backup chunk 214/900 verified", "dns    ok updates.marula.example", "till-2 card terminal heartbeat", "wifi   staff phone joined", "cron   stock sync finished", "av     signatures updated"];
function Feed() {
  const [rows, setRows] = useState<{ id: number; text: string }[]>([]);
  useEffect(() => {
    let id = 0;
    const add = () => setRows((r) => [...r.slice(-2), { id: ++id, text: `${new Date().toLocaleTimeString("en-GB")}  ${noise[Math.floor(Math.random() * noise.length)]}` }]);
    add();
    const t = setInterval(add, 900);
    return () => clearInterval(t);
  }, []);
  return <pre className="feed" aria-hidden="true">{rows.map((r) => <span key={r.id}>{r.text + "\n"}</span>)}</pre>;
}

type View = NonNullable<ReturnType<typeof useQuery<typeof api.quick.view>>>;
function End({ view, again, heading, card }: { view: View & { report: NonNullable<View["report"]> }; again: () => void; heading: React.RefObject<HTMLHeadingElement | null>; card: React.ReactNode }) {
  const r = view.report;
  const createRoom = useMutation(api.game.createRoom);
  const secs = `${r.used} ${r.used === 1 ? "second" : "seconds"}`;
  const n = (x: number) => x.toLocaleString("en-US");
  const safe = view.records - r.copied;
  const share = r.won ? `I caught the hacker in ${secs} and saved ${n(safe)} customers. Can you? ${location.origin}/#now` : `The hacker beat me in ninety seconds. Can you catch him? ${location.origin}/#now`;
  return (
    <div className="quick">
      <main>
        <div className="spot">
          <section>
            <h1 ref={heading} tabIndex={-1}>{r.won ? `You saved ${n(safe)} customers.` : "He got every customer."}</h1>
            <p className="hint">
              {r.won ? `You threw him out in ${secs}${view.misses ? ` with ${view.misses} wrong ${view.misses === 1 ? "move" : "moves"}` : " without a wrong move"}. He got away with ${n(r.copied)}.` : "Time ran out. Here is what gave him away, so you catch him next time."}
              {r.played >= 5 && ` ${r.stopped} of the last ${r.played} players stopped him.`}
            </p>
            <p className="go">
              <button onClick={() => { unlockSound(); createRoom({ scenario: "duel", level: "guided" }).then((c) => (location.hash = c)).catch(fail); }}>Now face him for real</button>
              <button className="quiet" onClick={again}>{r.won ? "Beat your time" : "Try again"}</button>
              <a href="#">See all the rooms</a>
            </p>
          </section>
          <aside>{card}</aside>
        </div>
        <section className="clues">
          <h2>What gave him away</h2>
          <ol>{r.clues.map((c) => <li key={c.text}><code>{c.text}</code><p>{c.why}</p></li>)}</ol>
          <CopyButton text={share} label="Challenge a friend" done="Message copied" />
        </section>
      </main>
    </div>
  );
}
