import { useEffect, useState } from "react";
import { useMutation, useQuery } from "convex/react";
import * as Sentry from "@sentry/react";
import { api } from "../convex/_generated/api";

function getToken() {
  let t = sessionStorage.getItem("token");
  if (!t) { t = crypto.randomUUID(); sessionStorage.setItem("token", t); }
  return t;
}
const token = getToken();
const fail = (e: unknown) => { Sentry.captureException(e); alert("That did not work. Please try again."); };

export default function App() {
  const [code, setCode] = useState(location.hash.slice(1).toUpperCase());
  useEffect(() => {
    const onHash = () => setCode(location.hash.slice(1).toUpperCase());
    addEventListener("hashchange", onHash);
    return () => removeEventListener("hashchange", onHash);
  }, []);
  return code ? <Room code={code} /> : <Home />;
}

function Home() {
  const createRoom = useMutation(api.game.createRoom);
  return (
    <main className="home">
      <h1>Breach Room</h1>
      <p>Your customer data is leaking. You have six minutes. Play alone or with your team.</p>
      <button onClick={() => createRoom().then((c) => (location.hash = c)).catch(fail)}>Start a drill</button>
      <p className="small">Fictional company. A training game based on South Africa's POPIA, not legal advice.</p>
    </main>
  );
}

function Room({ code }: { code: string }) {
  const [now, setNow] = useState(Date.now());
  const [tick, setTick] = useState(0);
  const [name, setName] = useState("");
  const [joined, setJoined] = useState(false);
  const data = useQuery(api.game.state, { code, tick });
  const join = useMutation(api.game.join);
  const start = useMutation(api.game.start);
  const answer = useMutation(api.game.answer);

  const startedAt = data?.startedAt ?? null;
  useEffect(() => {
    const id = setInterval(() => {
      setNow(Date.now());
      if (startedAt) setTick(Math.floor((Date.now() - startedAt) / 1000) * 1000);
    }, 500);
    return () => clearInterval(id);
  }, [startedAt]);

  if (data === undefined) return <main><p>Loading…</p></main>;
  if (data === null) return <main><p>No such room. <a href="#">Start again</a></p></main>;

  if (!joined) return (
    <main className="home">
      <h1>Room {code}</h1>
      <form onSubmit={(e) => { e.preventDefault(); join({ code, name, token }).then(() => setJoined(true)).catch(fail); }}>
        <input value={name} onChange={(e) => setName(e.target.value)} placeholder="Your name" maxLength={24} />
        <button disabled={!name.trim()}>Join</button>
      </form>
    </main>
  );

  if (!startedAt) return (
    <main className="home">
      <h1>Room {code}</h1>
      <p>Send this page's link to your team.</p>
      <ul>{data.players.map((p, i) => <li key={i}>{p}</li>)}</ul>
      <button onClick={() => start({ code, token }).catch(fail)}>Raise the alarm</button>
    </main>
  );

  const left = Math.min(data.durationMs / 1000, Math.max(0, Math.ceil((data.durationMs - (now - startedAt)) / 1000)));
  return (
    <main>
      <header>
        <strong>{data.over ? `Score ${data.score}/100` : `${Math.floor(left / 60)}:${String(left % 60).padStart(2, "0")}`}</strong>
        <span>{data.players.join(", ")}</span>
      </header>
      {data.over && (
        <section className="card">
          <h2>{data.score! >= 80 ? "Contained" : data.score! >= 50 ? "Damaged but standing" : "Front-page news"}</h2>
          <p>Review each decision below.</p>
          <a href="#">Run another drill</a>
        </section>
      )}
      <div className="columns">
        <section>
          <h2>Inbox</h2>
          {[...data.messages].reverse().map((m) => (
            <article className="card" key={m.id}>
              <h3>{m.name}</h3>
              {m.video && <video src={m.video} controls playsInline />}
              <p>{m.text}</p>
            </article>
          ))}
          <h2>Evidence</h2>
          {[...data.evidence].reverse().map((e) => (
            <article className="card" key={e.id}><h3>{e.title}</h3><p>{e.body}</p></article>
          ))}
        </section>
        <section>
          <h2>Decisions</h2>
          {data.decisions.map((d) => (
            <article className="card" key={d.id}>
              <h3>{d.title}</h3>
              {d.options.map((o) => {
                const picked = d.chosen?.optionId === o.id;
                return (
                  <div key={o.id}>
                    <button className={picked ? "picked" : "option"} disabled={!!d.chosen || data.over}
                      onClick={() => answer({ code, token, decisionId: d.id, optionId: o.id }).catch(fail)}>
                      {o.label}
                    </button>
                    {o.result && <p className="small">{o.result.points} points. {o.result.why}</p>}
                  </div>
                );
              })}
              {d.chosen && <p className="small">Locked in by {d.chosen.by}</p>}
            </article>
          ))}
        </section>
      </div>
    </main>
  );
}
