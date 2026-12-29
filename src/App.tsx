import { useEffect, useRef, useState } from "react";
import { useMutation, useQuery } from "convex/react";
import type { FunctionReturnType } from "convex/server";
import { api } from "../convex/_generated/api";
import Call, { TryCall } from "./Call";
import Duel, { Gauge } from "./Duel";
import { Hacker, Rain } from "./Hacker";
import { ownerKey } from "./owner";
import Root from "./Root";
import Quick, { playNow } from "./Quick";
import Scores from "./Scores";
import Face, { type Who } from "./Face";
import { CallCard, CopyButton, clock, fail, token, useCalls } from "./shared";
import { hush, unlockSound } from "./sound";

type State = NonNullable<FunctionReturnType<typeof api.game.state>>;
type RoomId = State["scenario"];
type Level = State["level"];

const rooms: { id: RoomId; who: Who; name: string; title: string; blurb: string; how: string }[] = [
  { id: "duel", who: "zanele", name: "Zanele", title: "Attack and defend", how: "Terminal, two sides, up to 12 minutes",
    blurb: "Pick a side on a simulated network. One team breaks in and hides. The other hunts them through the traces they really leave." },
  { id: "box", who: "kit", name: "Kit", title: "Zero to root", how: "Terminal, five flags, 20 to 35 minutes",
    blurb: "Start with nothing. Build your own setup, get one person to let you in, then climb from their account to the most protected machine they own. That last one is a real Linux computer, sealed off and run by Daytona." },
  { id: "boss", who: "victor", name: "Victor", title: "The boss on the line", how: "8 decisions, 10 minutes",
    blurb: "Your boss calls and wants R2.4 million paid before four. It sounds exactly like him." },
  { id: "board", who: "johan", name: "Johan", title: "Boardroom crisis", how: "8 trade-offs, 10 minutes",
    blurb: "You run a company held to ransom. Eight decisions, and not one of them is free." },
  { id: "leak", who: "naledi", name: "Naledi", title: "The leaked file", how: "8 decisions, 10 minutes",
    blurb: "18,400 customers' details are out, under South Africa's POPIA. A journalist already has the file." },
];
const levels: { id: Level; name: string; note: string }[] = [
  { id: "guided", name: "Guided", note: "Hints, and a slower opponent." },
  { id: "hard", name: "Hard", note: "Every option sounds reasonable. Clues are quieter." },
  { id: "expert", name: "Expert", note: "No hints, a faster clock and a sharper opponent." },
];

export default function App() {
  const [code, setCode] = useState(location.hash.slice(1).toUpperCase());
  useEffect(() => {
    const onHash = () => { hush(); setCode(location.hash.slice(1).toUpperCase()); scrollTo(0, 0); };
    addEventListener("hashchange", onHash);
    return () => removeEventListener("hashchange", onHash);
  }, []);
  if (code === "NOW") return <Quick />;
  if (code === "SCORES") return <Scores rooms={rooms} />;
  if (code === "TRY") return <TryCall />;
  if (code.startsWith("C-")) return <Call key={code} code={code.slice(2)} />;
  return code ? <Room key={code} code={code} /> : <Home />;
}

function Home() {
  const createRoom = useMutation(api.game.createRoom);
  const [join, setJoin] = useState("");
  const [level, setLevel] = useState<Level>("hard");
  const calls = useQuery(api.calls.ready);
  const newCall = useMutation(api.calls.create);
  const takeCall = () => newCall({ token }).then((c) => { location.hash = `c-${c}`; }).catch(fail);
  const open = (scenario: RoomId) => {
    unlockSound();
    createRoom({ scenario, level }).then((c) => (location.hash = c)).catch(fail);
  };
  return (
    <>
    <header className="hero">
      <Rain />
      <div>
        <p className="name">Breach Room</p>
        {calls ? (
          <>
            <h1>He is about to phone you. Don't give him the code.</h1>
            <p className="lead">Talk to a hacker out loud. He changes tactics as you answer. Give in, and you watch him break into a real computer.</p>
            <p className="go"><button onClick={takeCall}>Take the call</button><span>Two minutes. No sign-up. Uses your microphone.</span></p>
            <p className="go"><button className="quiet" onClick={playNow}>No microphone? Play 90 seconds</button></p>
          </>
        ) : (
          <>
            <h1>Pick the breach you think you could handle.</h1>
            <p className="lead">Breach Room puts you inside a cyber attack, alone or with up to seven others. The phone rings, the clock runs, and at the end you see exactly what you did.</p>
            <p className="go"><button onClick={playNow}>Play now</button><span>90 seconds. No sign-up, no typing.</span></p>
          </>
        )}
      </div>
      <Hacker />
    </header>
    <main className="home">

      <fieldset className="levels">
        <legend>How hard?</legend>
        {levels.map((l) => (
          <label key={l.id}><input type="radio" name="level" checked={level === l.id} onChange={() => setLevel(l.id)} />{l.name}</label>
        ))}
        <p>{levels.find((l) => l.id === level)!.note}</p>
      </fieldset>

      <div className="rooms">
        {rooms.map((r) => (
          <article key={r.id} className={`door ${r.id}`}>
            <Face who={r.who} name={r.name} talking={false} />
            <div>
              <h2>{r.title}</h2>
              <p>{r.blurb}</p>
              <p className="how">{r.how}</p>
              <button onClick={() => open(r.id)}>Open this room<span className="hide">: {r.title}</span></button>
            </div>
          </article>
        ))}
      </div>

      <form className="joinbar" onSubmit={(e) => { e.preventDefault(); if (join.trim()) { unlockSound(); location.hash = join.trim(); } }}>
        <input aria-label="Room code" placeholder="Room code" value={join} onChange={(e) => setJoin(e.target.value.toUpperCase())} maxLength={5} />
        <button className="quiet">Join a team</button>
        {ownerKey && <a className="toscores" href="#scores">Your scoreboard</a>}
      </form>
      <p className="small">The companies and people are made up, and their voices are computer-made. The networks are simulated. The one real computer, at the end of Zero to root, is sealed off from the internet, holds only made-up files and is thrown away after each game. Training, not legal advice.</p>
      <p className="credit">Created by Kaymerc X</p>
    </main>
    </>
  );
}

function Room({ code }: { code: string }) {
  const [now, setNow] = useState(Date.now());
  const [tick, setTick] = useState(0);
  const [name, setName] = useState("");
  const fresh = useQuery(api.game.state, { code, tick, token });
  // Each tick is a new subscription, so keep the last answer while the next one loads.
  const last = useRef(fresh);
  if (fresh !== undefined) last.current = fresh;
  const data = last.current;
  const join = useMutation(api.game.join);
  const start = useMutation(api.game.start);
  const pickSide = useMutation(api.game.pickSide);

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
  const duel = data.scenario === "duel";
  const level = levels.find((l) => l.id === data.level)!.name;

  if (!data.you) return (
    <main className="lobby">
      <h1>{data.title}</h1>
      <p className="lead">Room {code}, {level.toLowerCase()}.</p>
      <form className="joinbar" onSubmit={(e) => { e.preventDefault(); unlockSound(); join({ code, name, token }).catch(fail); }}>
        <input aria-label="Your name" value={name} onChange={(e) => setName(e.target.value)} placeholder="Your name" maxLength={20} autoFocus />
        <button disabled={!name.trim()}>Join</button>
      </form>
      <p>Your name, your score and how far you get are saved for Kaymerc X, who made this game. Other players only see them in this room. A nickname is fine.</p>
    </main>
  );

  if (!startedAt) return (
    <main className="lobby">
      <h1>{data.title}</h1>
      <p className="lead">Room {code}, {level.toLowerCase()}. {duel ? "Any side without a player is run by the computer." : "Up to eight can play, or go alone."}</p>
      <p><CopyButton text={location.href} label="Copy invite link" done="Invite link copied" /></p>
      {duel ? (
        <div className="sides">
          {(["red", "blue"] as const).map((side) => (
            <button key={side} className={`side ${side}`} aria-pressed={data.side === side} onClick={() => pickSide({ code, token, side }).catch(fail)}>
              <b>{side === "red" ? "Attack" : "Defend"}</b>
              <span>{side === "red" ? "You were hired to break in. Get the customer database out before anyone notices." : "Something is wrong tonight. Read the logs, find the intruder, keep the shop open."}</span>
              <span className="members">{data.players.filter((p) => p.side === side).map((p) => p.name).join(", ") || "The computer"}</span>
            </button>
          ))}
        </div>
      ) : (
        <ul className="team">{data.players.map((p) => <li key={p.name}>{p.name}{p.name === data.you && " (you)"}</li>)}</ul>
      )}
      {duel && data.players.some((p) => !p.side) && <p className="small">Still choosing: {data.players.filter((p) => !p.side).map((p) => p.name).join(", ")}</p>}
      <button disabled={duel && data.players.some((p) => !p.side)} onClick={() => { unlockSound(); start({ code, token }).catch(fail); }}>
        {duel ? "Start the match" : data.scenario === "box" ? "Start the job" : "Raise the alarm"}
      </button>
    </main>
  );

  const left = Math.max(0, Math.min(data.durationMs / 1000, Math.ceil((data.durationMs - (now - startedAt)) / 1000)));
  if (duel) return <Duel code={code} left={left} players={data.players} />;
  if (data.scenario === "box") return <Root code={code} left={left} players={data.players} />;
  if (data.report) return <Report code={code} data={data} report={data.report} />;
  return <Drill code={code} data={data} left={left} />;
}

function Drill({ code, data, left }: { code: string; data: State; left: number }) {
  const vote = useMutation(api.game.vote);
  const lock = useMutation(api.game.lock);
  const { sound, talking, banner, toggle, replay } = useCalls(data.messages, [...data.evidence, ...data.decisions].map((x) => `${x.id}${x.title}`.replaceAll(",", "")));

  const open = data.decisions.filter((d) => !d.chosen);
  const locked = data.decisions.filter((d) => d.chosen);
  const solo = data.players.length === 1;

  return (
    <main className="drill">
      {banner}
      <header className={left <= 60 ? "bar urgent" : "bar"}>
        <strong aria-label={`${left} seconds left`}>{clock(left)}</strong>
        <span>{locked.length} of {data.steps} decided. {data.players.map((p) => p.name).join(", ")}</span>
        <button className="quiet" aria-pressed={sound} onClick={toggle}>Sound {sound ? "on" : "off"}</button>
      </header>

      <section className="calls">
        <h2>Calls</h2>
        {data.messages.length === 0 && <p className="small">The phones are quiet. For now.</p>}
        {[...data.messages].reverse().map((m) => <CallCard key={m.id} call={m} talking={talking === m.id} onReplay={() => replay(m.id)} />)}
      </section>

      <section className="choices">
        {data.meters && <div className="meters">{data.meters.map((m) => <Gauge key={m.name} {...m} />)}</div>}
        <h2>Your call</h2>
        {open.length === 0 && <p className="small">{locked.length ? "Your decision is out there now. Read what comes in, the next one is seconds away." : "Nothing to decide yet. Read the evidence."}</p>}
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
          <p className="locked" key={d.id}><strong>{d.title}</strong> {d.options.find((o) => o.id === d.chosen)!.label}{d.news && <em>In the news: {d.news}</em>}</p>
        ))}
      </section>

      <section className="evidence">
        <h2>Inbox</h2>
        {[...data.evidence].reverse().map((e) => (
          <article key={e.id} className={`item ${e.via}`}>
            <p className="from"><b>{e.from}</b><span>{{ alert: "Alert", email: "Email", chat: "Message", file: "File", web: "Web page" }[e.via]}</span></p>
            <h3>{e.title}</h3><p>{e.body}</p>
          </article>
        ))}
      </section>
    </main>
  );
}

function Report({ code, data, report }: { code: string; data: State; report: NonNullable<State["report"]> }) {
  const share = `Breach Room, ${data.title} (${data.level}): we scored ${report.score}/100. ${report.verdict}. Can your team do better? ${location.origin}`;
  return (
    <main className="report">
      <article className="paper">
        <p className="masthead">The Daily Ledger</p>
        <h1>{report.headline}</h1>
        {report.story.map((line) => <p key={line}>{line}</p>)}
      </article>

      <section className="score">
        <h2><strong>{report.score}/100</strong> {report.verdict}</h2>
        <p className="small">Room {code}. {data.players.map((p) => p.name).join(", ")}. Time used {clock(Math.round(data.usedMs / 1000))}.</p>
        {data.meters && <div className="meters">{data.meters.map((m) => <Gauge key={m.name} {...m} />)}</div>}
        {data.meters && <p className="small">Half your score is your weakest meter. The other half is the average.</p>}
        <CopyButton text={share} label="Copy result" done="Result copied" />
        <a className="again" href="#">Try another room</a>
      </section>

      {report.twist && <p className="twist">{report.twist}</p>}

      <section>
        <h2>{report.lesson}</h2>
        {report.review.map((r) => (
          <article className={r.good ? "review good" : "review"} key={r.id}>
            <h3>{r.title} {r.mark && <span>{r.mark}</span>}</h3>
            <p><strong>{r.yours}</strong></p>
            {r.why && <p>{r.why}</p>}
            {r.better && <p>{r.better}</p>}
          </article>
        ))}
      </section>
    </main>
  );
}
