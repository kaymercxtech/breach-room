import { useMutation, useQuery } from "convex/react";
import { api } from "../convex/_generated/api";
import { Desktop } from "./Duel";
import { CopyButton, clock, token } from "./shared";

const words = ["brief", "relay", "domain", "page", "listen", "site", "dns", "staff", "posts", "lure", "whoami", "hosts", "ls", "cat", "cd", "su", "ssh", "sudo", "echo", "flags", "clean", "report",
  "zinhle", "thabo", "anita", "pieter", "from", "about"];

export default function Root({ code, left, players }: { code: string; left: number; players: { name: string }[] }) {
  const view = useQuery(api.root.view, { code, token });
  const send = useMutation(api.root.command);
  if (!view) return <main><p>Connecting…</p></main>;
  const { report } = view;

  if (!report) return <Desktop left={left} view={view} send={(line) => send({ code, token, line })} setup={{
    mates: players.map((p) => p.name), prompt: view.prompt, words, against: "", panel: "Your setup",
    goal: "Zero to root: find five flags, then report",
    intro: "You have been hired to break into Marula Freight, with permission. You start with nothing.\nType brief first, then help.",
    quick: view.machines.length ? ["ls -a", "whoami", "hosts", "flags"] : ["brief", "site", "staff", "flags"],
    empty: "You are not inside yet.",
  }} />;

  const got = report.flags.filter((f) => f.got).length;
  const share = `Breach Room, Zero to root (${view.level}): ${got} of 5 flags and ${report.score}/100 in ${clock(report.used)}. Can you get to root? ${location.origin}`;
  return (
    <main className="report wide">
      <h1>{got === 5 ? "Root, crown and report. Job done." : `Time is up. You found ${got} of 5 flags.`}</h1>
      <p className="lead">{report.score} out of 100 in {clock(report.used)}. {report.lost ? `You lost ${report.lost} points to mistakes, hints or loose ends.` : "You did not lose a single point."}</p>
      <p><CopyButton text={share} label="Copy result" done="Result copied" /><a className="again" href="#scores">See the scoreboard</a><a className="again" href="#">Play another room</a></p>
      <h2>How they could have stopped you</h2>
      {report.flags.map((f) => (
        <article className={f.got ? "review good" : "review"} key={f.id}>
          <h3>{f.title} <span>{f.got ? `found by ${f.by}` : "not found"}</span></h3>
          <p>{f.stop}</p>
        </article>
      ))}
      <h2>Your break-in, step by step</h2>
      <div className="replay one">{report.log.map((l, i) => <p key={i} className="red"><time>{clock(l.at)}</time> {l.text}</p>)}</div>
    </main>
  );
}
