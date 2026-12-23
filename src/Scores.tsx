import { useState } from "react";
import { useMutation, useQuery } from "convex/react";
import type { FunctionReturnType } from "convex/server";
import { api } from "../convex/_generated/api";
import Sessions from "./Sessions";
import { ownerKey } from "./owner";
import { clock, fail } from "./shared";

type Data = NonNullable<FunctionReturnType<typeof api.results.board>>;
type Row = Data["close"][number];
type RoomInfo = { id: Row["scenario"]; title: string };

const team = (r: Row) => {
  if (!r.names.length) return r.side ? (r.side === "red" ? "Unnamed attackers" : "Unnamed defenders") : r.others > 1 ? `Unnamed team of ${r.others}` : "Unnamed player";
  return r.names.join(", ") + (r.others > 0 ? ` and ${r.others} more` : "");
};
const level = (r: Row) => r.level[0].toUpperCase() + r.level.slice(1);
const side = (r: Row) => (r.side ? (r.side === "red" ? "Attack, " : "Defence, ") : "");

export default function Scores({ rooms }: { rooms: RoomInfo[] }) {
  const data = useQuery(api.results.board, { key: ownerKey });
  const test = useMutation(api.lab.test);
  const [picked, setPicked] = useState<RoomInfo["id"] | null>(null);
  if (data === undefined) return <main><p>Loading…</p></main>;
  if (data === null) return <main><p>This page is private. <a href="#">Go to the game</a></p></main>;
  const title = (id: string) => rooms.find((r) => r.id === id)!.title;
  const busiest = [...data.rooms].sort((a, b) => b.games - a.games)[0].id;
  const shown = picked ?? busiest;
  const rows = data.top.find((t) => t.id === shown)!.rows;
  const most = Math.max(1, ...data.rooms.map((r) => r.games));
  const time = data.hours >= 1 ? [data.hours.toFixed(1), "hours under attack"] : [Math.round(data.hours * 60), "minutes under attack"];

  return (
    <>
      <header className="scoretop">
        <div>
          <a href="#">Breach Room</a>
          <h1>Who beat the breach, and who nearly did</h1>
          <dl>
            <div><dd>{data.games}</dd><dt>{data.games === 1 ? "result" : "results"}</dt></div>
            <div><dd>{data.players}</dd><dt>{data.players === 1 ? "player" : "players"}</dt></div>
            <div><dd>{data.won}</dd><dt>{data.won === 1 ? "win" : "wins"}</dt></div>
            <div><dd>{time[0]}</dd><dt>{time[1]}</dt></div>
          </dl>
        </div>
      </header>
      <main className="scores">
        <Sessions title={title} />
        <section>
          <h2>So close</h2>
          {data.close.length ? (
            <ol className="near">
              {data.close.map((r) => (
                <li key={r.id}>
                  <b>{team(r)}</b>
                  <span className="where">{title(r.scenario)}, {r.side && (r.side === "red" ? "attacking, " : "defending, ")}{r.level}</span>
                  <span className="track" aria-hidden="true"><i style={{ width: `${r.near}%` }} /></span>
                  <span className="what">{r.note}</span>
                </li>
              ))}
            </ol>
          ) : <p>Nobody has come within reach and missed. <a href="#">Pick a room</a> and be the first.</p>}
        </section>

        <section>
          <h2>Best scores</h2>
          <div className="tabs" role="group" aria-label="Choose a room">
            {rooms.map((r) => <button key={r.id} aria-pressed={r.id === shown} onClick={() => setPicked(r.id)}>{r.title}</button>)}
          </div>
          {rows.length ? (
            <table>
              <thead><tr><th>Place</th><th>Team</th><th>Result</th><th className="lvl">Level</th><th className="num">Time</th><th className="num">Score</th></tr></thead>
              <tbody>
                {rows.map((r, i) => (
                  <tr key={r.id}>
                    <td className="num">{i + 1}</td>
                    <td><b>{team(r)}</b></td>
                    <td>{r.won && <strong className="won">Won</strong>} {r.note}</td>
                    <td className="lvl">{side(r)}{side(r) ? r.level : level(r)}</td>
                    <td className="num">{clock(r.used)}</td>
                    <td className="num"><b>{r.score}</b></td>
                  </tr>
                ))}
              </tbody>
            </table>
          ) : <p>No one has scored in this room yet. The top spot is yours if you <a href="#">play it</a>.</p>}
          <p className="small">Wins come first, then the higher score, then the faster time. {shown === "duel" && "Attackers score the share of the database they copied. Defenders score their uptime if they win, or how long they held out."}</p>
        </section>

        <section className="pair">
          <div>
            <h2>Which rooms win</h2>
            <ul className="bars">
              {data.rooms.filter((r) => r.games).sort((a, b) => b.games - a.games).map((r) => (
                <li key={r.id} title={`${title(r.id)}: ${r.games} played, ${r.won} beaten, ${r.close} close`}>
                  <b>{title(r.id)}</b><span>{r.won} of {r.games} beat it</span>
                  <i style={{ width: `${(r.games / most) * 100}%` }}><i style={{ width: `${(r.won / r.games) * 100}%` }} /></i>
                </li>
              ))}
            </ul>
            {data.games ? <p className="small">The bar is everyone who finished. The dark part beat the room.</p> : <p>Nothing yet.</p>}
          </div>
          <div>
            <h2>Where people slip</h2>
            {data.hard.length ? (
              <ol className="slips">
                {data.hard.map((h) => <li key={h.scenario + h.title}><b>{h.title}</b><span>{title(h.scenario)}: {h.right} of {h.games} got it right</span></li>)}
              </ol>
            ) : <p>No wrong calls yet in the boss or leaked file rooms.</p>}
          </div>
        </section>
        <section>
          <h2>The real machine in Zero to root</h2>
          <p>{data.lab ? `${new Date(data.lab.at).toLocaleString("en-ZA")}: ${data.lab.state === "off" ? "" : `${data.lab.state}. `}${data.lab.note}` : "Not used yet."}</p>
          <button onClick={() => test({ key: ownerKey }).catch(fail)}>Test it now</button>
        </section>
        <a className="again" href="#">Play a room</a>
      </main>
    </>
  );
}
