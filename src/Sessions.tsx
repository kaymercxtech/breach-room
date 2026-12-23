import { useEffect, useState } from "react";
import { useQuery } from "convex/react";
import type { FunctionReturnType } from "convex/server";
import { api } from "../convex/_generated/api";
import { ownerKey } from "./owner";
import { clock } from "./shared";

type Data = NonNullable<FunctionReturnType<typeof api.sessions.list>>;
type Session = Data["sessions"][number];
type Kind = "left" | "finished" | "never" | "live";

const QUIET_MS = 2 * 60_000; // no move for this long before the end counts as having left
const LOBBY_MS = 30 * 60_000;
const label: Record<Kind, string> = { left: "Left midway", finished: "Played to the end", never: "Never started", live: "Open now" };

function judge(s: Session, now: number): { kind: Kind; what: string; spent: number | null } {
  if (!s.startedAt || !s.endsAt) {
    return now - s.openedAt < LOBBY_MS ? { kind: "live", what: "Waiting to start", spent: null } : { kind: "never", what: "Never started", spent: null };
  }
  const last = Math.max(s.lastAt, s.startedAt);
  const at = (t: number) => Math.round((t - s.startedAt!) / 1000);
  if (s.done) return { kind: "finished", what: "Finished", spent: at(s.endsAt) };
  if (now < s.endsAt) {
    return now - last < QUIET_MS ? { kind: "live", what: "Playing now", spent: at(now) } : { kind: "live", what: `Quiet for ${Math.floor((now - last) / 60_000)} min`, spent: at(last) };
  }
  if (!s.lastAt) return { kind: "left", what: "Left without a move", spent: 0 };
  if (s.endsAt - last <= QUIET_MS) return { kind: "finished", what: s.scenario === "duel" ? "Finished" : "Ran out of time", spent: at(s.endsAt) };
  return { kind: "left", what: `Left after ${clock(at(last))}`, spent: at(last) };
}

export default function Sessions({ title }: { title: (id: string) => string }) {
  const [rooms, setRooms] = useState(40);
  const [only, setOnly] = useState<Kind | "all">("all");
  const [now, setNow] = useState(Date.now());
  const fresh = useQuery(api.sessions.list, { key: ownerKey, rooms });
  const quick = useQuery(api.sessions.quick, { key: ownerKey });
  // Keep the old list on screen while a longer one loads.
  const [data, setData] = useState<Data | null>(null);
  useEffect(() => { if (fresh) setData(fresh); }, [fresh]);
  useEffect(() => { const t = setInterval(() => setNow(Date.now()), 15_000); return () => clearInterval(t); }, []);
  if (!data) return <section><h2>Every session</h2><p>Loading…</p></section>;

  const all = data.sessions.map((s) => ({ s, j: judge(s, now) }));
  const count = (k: Kind) => all.filter((x) => x.j.kind === k).length;
  const rows = all.filter((x) => only === "all" || x.j.kind === only);
  const people = (s: Session) => (s.names.length ? s.names.join(", ") + (s.others ? ` and ${s.others} more` : "") : s.others > 1 ? `Unnamed team of ${s.others}` : "Unnamed player");
  const score = (s: Session) => s.results.map((r) => `${s.results.length > 1 ? (r.side === "red" ? "Attack: " : "Defence: ") : ""}${r.won ? "won, " : ""}${r.score}`).join("; ");

  return (
    <section>
      <h2>Every session</h2>
      <div className="tabs" role="group" aria-label="Choose which sessions to show">
        <button aria-pressed={only === "all"} onClick={() => setOnly("all")}>All {all.length}</button>
        {(["left", "never", "finished", "live"] as const).map((k) => <button key={k} aria-pressed={only === k} onClick={() => setOnly(k)}>{label[k]} {count(k)}</button>)}
      </div>
      {rows.length ? (
        <table className="sessions">
          <thead><tr><th>When</th><th>Who</th><th>Room</th><th>What happened</th><th>How far</th><th className="num">Score</th></tr></thead>
          <tbody>
            {rows.map(({ s, j }) => (
              <tr key={s.id}>
                <td className="num">{new Date(s.openedAt).toLocaleString("en-ZA", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" })}</td>
                <td><b>{people(s)}</b></td>
                <td>{title(s.scenario)}, {s.level}</td>
                <td><span className={`state ${j.kind}`}>{j.what}</span></td>
                <td>{s.startedAt ? s.reached : "In the lobby"}{j.kind === "finished" && j.spent !== null && ` in ${clock(j.spent)}`}</td>
                <td className="num">{score(s)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      ) : <p>None in the last {all.length} sessions.</p>}
      <p className="small">
        Left midway means no move in the last two minutes of the game.
        {data.nameless > 0 && ` ${data.nameless} more ${data.nameless === 1 ? "room was" : "rooms were"} opened by someone who left before typing a name.`}
      </p>
      {data.more && <button className="quiet" onClick={() => setRooms(rooms + 40)}>Show older sessions</button>}

      {!!quick?.started && (
        <>
          <h3>Play now</h3>
          <p>
            {quick.started} started, {quick.caught} caught him.{" "}
            {quick.untouched} never clicked a line.{" "}
            {quick.stuck.some(Boolean) && `The rest got stuck: ${quick.stuck.map((n, i) => (n ? `${n} at step ${i + 1}` : "")).filter(Boolean).join(", ")}.`}
          </p>
          <p className="small">Play now asks for no names, so these are only counts.</p>
        </>
      )}
    </section>
  );
}
