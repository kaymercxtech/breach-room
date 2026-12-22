import { useEffect, useRef, useState } from "react";
import { useMutation, useQuery } from "convex/react";
import type { FunctionReturnType } from "convex/server";
import * as Sentry from "@sentry/react";
import { api } from "../convex/_generated/api";
import Face from "./Face";
import { hush, ping, say, unlockSound } from "./sound";

function getToken() {
  let t = sessionStorage.getItem("token");
  if (!t) { t = crypto.randomUUID(); sessionStorage.setItem("token", t); }
  return t;
}
const token = getToken();
const fail = (e: unknown) => { Sentry.captureException(e); alert("That did not work. Please try again."); };
const clock = (s: number) => `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`;

type State = NonNullable<FunctionReturnType<typeof api.game.state>>;

export default function App() {
  const [code, setCode] = useState(location.hash.slice(1).toUpperCase());
  useEffect(() => {
    const onHash = () => { hush(); setCode(location.hash.slice(1).toUpperCase()); };
    addEventListener("hashchange", onHash);
    return () => removeEventListener("hashchange", onHash);
  }, []);
  return code ? <Room key={code} code={code} /> : <Home />;
}

function Home() {
  const createRoom = useMutation(api.game.createRoom);
  const [join, setJoin] = useState("");
  return (
    <main className="home">
      <div>
        <p className="time">02:14</p>
        <h1>Someone is downloading your customers.</h1>
        <p className="lead">Breach Room is a data-breach drill for you and your team. Six minutes, four decisions, and a front page that says how you did.</p>
        <button onClick={() => { unlockSound(); createRoom().then((c) => (location.hash = c)).catch(fail); }}>Start a drill</button>
        <form className="joinbar" onSubmit={(e) => { e.preventDefault(); if (join.trim()) location.hash = join.trim(); }}>
          <input aria-label="Room code" placeholder="Room code" value={join} onChange={(e) => setJoin(e.target.value.toUpperCase())} maxLength={5} />
          <button className="quiet">Join a team</button>
        </form>
        <p className="small">The company and people are made up. A training game based on South Africa's POPIA, not legal advice.</p>
      </div>
      <figure className="calling">
        <Face who="customer" talking={false} />
        <figcaption><strong>Naledi is calling</strong>"It was not from you. What is going on?"</figcaption>
      </figure>
    </main>
  );
}

function Room({ code }: { code: string }) {
  const [now, setNow] = useState(Date.now());
  const [tick, setTick] = useState(0);
  const [name, setName] = useState("");
  const [copied, setCopied] = useState(false);
  const fresh = useQuery(api.game.state, { code, tick, token });
  // Each tick is a new subscription, so keep the last answer while the next one loads.
  const last = useRef(fresh);
  if (fresh !== undefined) last.current = fresh;
  const data = last.current;
  const join = useMutation(api.game.join);
  const start = useMutation(api.game.start);

  const startedAt = data?.startedAt ?? null;
  useEffect(() => {
    const id = setInterval(() => {
      setNow(Date.now());
      if (startedAt) setTick(Math.max(0, Math.floor((Date.now() - startedAt) / 1000) * 1000));
    }, 500);
    return () => clearInterval(id);
  }, [startedAt]);

  if (data === undefined) return <main><p>Loading…</p></main>;
  if (data === null) return <main><p>No room has the code {code}. <a href="#">Start again</a></p></main>;

  if (!data.you) return (
    <main className="lobby">
      <h1>Join room {code}</h1>
      <form className="joinbar" onSubmit={(e) => { e.preventDefault(); unlockSound(); join({ code, name, token }).catch(fail); }}>
        <input aria-label="Your name" value={name} onChange={(e) => setName(e.target.value)} placeholder="Your name" maxLength={20} autoFocus />
        <button disabled={!name.trim()}>Join</button>
      </form>
    </main>
  );

  if (!startedAt) return (
    <main className="lobby">
      <h1>Room {code}</h1>
      <p className="lead">Bring your team in before you raise the alarm. Up to eight can play, or go alone.</p>
      <button className="quiet" onClick={() => navigator.clipboard.writeText(location.href).then(() => setCopied(true)).catch(fail)}>
        {copied ? "Invite link copied" : "Copy invite link"}
      </button>
      <ul className="team">{data.players.map((p) => <li key={p}>{p}{p === data.you && " (you)"}</li>)}</ul>
      <button onClick={() => { unlockSound(); start({ code, token }).catch(fail); }}>Raise the alarm</button>
    </main>
  );

  if (data.over) return <Report code={code} data={data} />;
  return <Drill code={code} data={data} left={Math.min(data.durationMs / 1000, Math.max(0, Math.ceil((data.durationMs - (now - startedAt)) / 1000)))} />;
}

function Drill({ code, data, left }: { code: string; data: State; left: number }) {
  const vote = useMutation(api.game.vote);
  const lock = useMutation(api.game.lock);
  const [sound, setSound] = useState(true);
  const [talking, setTalking] = useState<string | null>(null);
  const heard = useRef<Set<string> | null>(null);

  const speak = (m: State["messages"][number]) =>
    say(m.text, m.who, (on) => setTalking((t) => (on ? m.id : t === m.id ? null : t)));

  // Ping for anything new, and read new callers aloud.
  const ids = [...data.messages, ...data.evidence, ...data.decisions].map((x) => x.id).join();
  useEffect(() => {
    const first = !heard.current;
    heard.current ??= new Set();
    const added = ids.split(",").filter((id) => !heard.current!.has(id));
    added.forEach((id) => heard.current!.add(id));
    if (!sound || !added.length) return;
    if (!first) ping();
    data.messages.filter((m) => added.includes(m.id)).forEach(speak);
  }, [ids]);
  useEffect(() => () => void hush(), []);

  const open = data.decisions.filter((d) => !d.chosen);
  const locked = data.decisions.filter((d) => d.chosen);
  const solo = data.players.length === 1;

  return (
    <main className="drill">
      <header className={left <= 60 ? "bar urgent" : "bar"}>
        <strong aria-label={`${left} seconds left`}>{clock(left)}</strong>
        <span>{locked.length} of 4 decided. {data.players.join(", ")}</span>
        <button className="quiet" aria-pressed={sound} onClick={() => { if (sound) { hush(); setTalking(null); } else unlockSound(); setSound(!sound); }}>
          Sound {sound ? "on" : "off"}
        </button>
      </header>

      <section className="calls">
        <h2>Calls</h2>
        {data.messages.length === 0 && <p className="small">The phones are quiet. For now.</p>}
        {[...data.messages].reverse().map((m) => (
          <article className="call" key={m.id}>
            <Face who={m.who} talking={talking === m.id} />
            <div>
              <h3>{m.name}, {m.role}</h3>
              <p>{m.text}</p>
              <button className="link" onClick={() => { unlockSound(); hush(); speak(m); }}>Play again</button>
            </div>
          </article>
        ))}
      </section>

      <section className="choices">
        <h2>Your call</h2>
        {open.length === 0 && <p className="small">Nothing to decide yet. Read the evidence.</p>}
        {open.map((d) => (
          <article className="decision" key={d.id}>
            <h3>{d.title}</h3>
            {d.options.map((o) => (
              <button key={o.id} className={d.yourVote === o.id ? "option mine" : "option"} aria-pressed={d.yourVote === o.id}
                onClick={() => vote({ code, token, decisionId: d.id, optionId: o.id }).catch(fail)}>
                {o.label}
                {!solo && o.voters.length > 0 && <span className="voters">{o.voters.join(", ")}</span>}
              </button>
            ))}
            {!solo && (d.yourVote
              ? <button onClick={() => lock({ code, token, decisionId: d.id }).catch(fail)}>Lock it in now</button>
              : <p className="small">It locks when everyone has voted.</p>)}
          </article>
        ))}
        {[...locked].reverse().map((d) => (
          <p className="locked" key={d.id}><strong>{d.title}</strong> {d.options.find((o) => o.id === d.chosen!.optionId)!.label}</p>
        ))}
      </section>

      <section className="evidence">
        <h2>Evidence</h2>
        {[...data.evidence].reverse().map((e) => (
          <article key={e.id}><h3>{e.title}</h3><p>{e.body}</p></article>
        ))}
      </section>
    </main>
  );
}

function Report({ code, data }: { code: string; data: State }) {
  const { score, story } = data.report!;
  const headline = score === 100 ? "Shop contains data leak and tells customers fast"
    : score >= 75 ? "Shop moves quickly on data leak, with gaps"
    : score >= 40 ? "Questions mount over shop's handling of data leak"
    : "18,400 exposed, and the shop kept quiet";
  const verdict = score === 100 ? "Textbook response" : score >= 75 ? "Contained" : score >= 40 ? "Damaged but standing" : "Front-page scandal";
  const [copied, setCopied] = useState(false);
  const share = `Breach Room: we scored ${score}/100 (${verdict}). Can your team do better? ${location.origin}`;

  return (
    <main className="report">
      <article className="paper">
        <p className="masthead">The Daily Ledger</p>
        <h1>{headline}</h1>
        {story.map((line) => <p key={line}>{line}</p>)}
      </article>

      <section className="score">
        <h2><strong>{score}/100</strong> {verdict}</h2>
        <p className="small">Room {code}. {data.players.join(", ")}. Time used {clock(Math.round(data.usedMs / 1000))}.</p>
        <button onClick={() => navigator.clipboard.writeText(share).then(() => setCopied(true)).catch(fail)}>{copied ? "Result copied" : "Copy result"}</button>
        <a className="again" href="#">Run another drill</a>
      </section>

      <section>
        <h2>What POPIA asks of you</h2>
        {data.decisions.map((d) => {
          const best = d.options.find((o) => o.result!.points === 25)!;
          const mine = d.options.find((o) => o.id === d.chosen?.optionId);
          return (
            <article className={mine === best ? "review good" : "review"} key={d.id}>
              <h3>{d.title} <span>{mine?.result!.points ?? 0} of 25</span></h3>
              <p>{mine ? `You chose: ${mine.label}. ${mine.result!.why}` : "Not locked in before time ran out."}</p>
              {mine !== best && <p>Better: {best.label}. {best.result!.why}</p>}
            </article>
          );
        })}
      </section>
    </main>
  );
}
