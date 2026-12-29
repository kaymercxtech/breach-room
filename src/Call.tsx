import { Component, lazy, Suspense, useEffect, useRef, useState, type ReactNode } from "react";
import { useAction, useMutation, useQuery } from "convex/react";
import QRCode from "qrcode";
import { api } from "../convex/_generated/api";
import { callers, jobs, shouts, type Shout } from "../convex/callrules";
import { Mask } from "./Hacker";
import { connect, pickUp, putDown, ring } from "./phone";
import { CopyButton, clock, fail, token } from "./shared";

type View = NonNullable<NonNullable<ReturnType<typeof useQuery<typeof api.calls.view>>>>;

// The drawing shows at once; the 3D caller takes its place when he has loaded, if this device can draw him.
const Face3D = lazy(() => import("./Caller3D"));
const Caller = ({ talking, tense, still }: { talking?: boolean; tense?: boolean; still?: boolean }) => {
  const [ready, setReady] = useState(false);
  const plain = still || (navigator as { connection?: { saveData?: boolean } }).connection?.saveData;
  return (
    <div className={ready ? "face3d ready" : "face3d"}>
      <svg className={talking ? "caller talking" : "caller"} viewBox="180 215 720 800" role="img" aria-label="The caller"><Mask /></svg>
      {!plain && <Suspense fallback={null}><Fallback><Face3D tense={tense} onReady={setReady} /></Fallback></Suspense>}
    </div>
  );
};

// If the 3D code or file cannot be fetched, the call carries on with the drawing.
class Fallback extends Component<{ children: ReactNode }, { broken: boolean }> {
  state = { broken: false };
  static getDerivedStateFromError() { return { broken: true }; }
  render() { return this.state.broken ? null : this.props.children; }
}

function Invite({ url }: { url: string }) {
  const [qr, setQr] = useState("");
  useEffect(() => { QRCode.toDataURL(url, { margin: 1, width: 240 }).then(setQr).catch(() => {}); }, [url]);
  return (
    <aside className="invite">
      <h2>Let people watch</h2>
      <p>They see the call live and can shout warnings.</p>
      {qr && <img src={qr} width="160" height="160" alt="QR code that opens this call" />}
      <CopyButton text={url} label="Copy watch link" done="Link copied" />
    </aside>
  );
}

export function TryCall() {
  const create = useMutation(api.calls.create);
  const asked = useRef(false);
  useEffect(() => {
    if (asked.current) return;
    asked.current = true;
    create({ token }).then((c) => location.replace(`#c-${c}`)).catch(fail);
  }, []);
  return <div className="call-page"><main><p>Connecting…</p></main></div>;
}

export default function Call({ code }: { code: string }) {
  const view = useQuery(api.calls.view, { code, token });
  const create = useMutation(api.calls.create);
  const again = () => create({ token }).then((c) => { location.hash = `c-${c}`; }).catch(fail);
  if (view === undefined) return <div className="call-page"><main><p>Connecting…</p></main></div>;
  if (view === null) return <div className="call-page"><main><p>There is no call with that link. <a href="#">Start again</a></p></main></div>;
  return <div className="call-page"><main>{view.host ? <Mine code={code} view={view} again={again} /> : <Watching code={code} view={view} again={again} />}</main></div>;
}

function Mine({ code, view, again }: { code: string; view: View; again: () => void }) {
  const answer = useAction(api.calls.answer);
  const said = useMutation(api.calls.said);
  const showPrompt = useMutation(api.calls.showPrompt);
  const approve = useMutation(api.calls.approve);
  const hangUp = useMutation(api.calls.hangUp);
  const hangup = useRef<(() => void) | null>(null);
  const [busy, setBusy] = useState(false);
  const [onLine, setOnLine] = useState(false);
  const [talking, setTalking] = useState(false);
  const [hearing, setHearing] = useState("");
  const [problem, setProblem] = useState("");
  const [denied, setDenied] = useState(false);
  const gone = useRef(false);
  const [saying, setSaying] = useState("");
  const [name, setName] = useState("");
  const [job, setJob] = useState("");
  const [sms, setSms] = useState(false);
  const [looking, setLooking] = useState(false);
  const ringBack = useMutation(api.calls.ringBack);
  const them = callers[view.kind];
  // The code lands a few seconds into the call, the way it does when someone is trying your account.
  const live = view.state === "live";
  useEffect(() => { if (live) { const t = setTimeout(() => setSms(true), 4000); return () => clearTimeout(t); } setSms(false); }, [live]);
  const end = () => { hangup.current?.(); hangup.current = null; setOnLine(false); setTalking(false); setHearing(""); setSaying(""); };

  useEffect(() => { gone.current = false; return () => { gone.current = true; hangup.current?.(); }; }, []);
  const ringing = view.state === "ringing" && !busy;
  useEffect(() => (ringing ? ring() : undefined), [ringing]);
  // Once it is over, let him finish for a moment, then cut the line.
  useEffect(() => { if (view.state === "over") { const t = setTimeout(end, 700); return () => clearTimeout(t); } }, [view.state]);

  const take = async () => {
    setBusy(true); setProblem("");
    let line;
    try { line = await pickUp(); }
    catch { setBusy(false); return setProblem("The call needs your microphone. Allow it in your browser, then press Answer again."); }
    try {
      const cfg = await answer({ code, token, name, job });
      if (cfg.error !== null) { putDown(line); setBusy(false); return setProblem(cfg.error); }
      const say = (who: "you" | "him") => (text: string) => { said({ code, token, who, text }).catch(() => {}); };
      const stop = await connect(line, cfg, {
        you: say("you"), him: say("him"), hearing: setHearing, saying: setSaying, speaking: setTalking,
        askPrompt: () => { showPrompt({ code, token }).catch(() => {}); },
        lost: () => { end(); hangUp({ code, token, dropped: true }).catch(() => {}); },
      });
      if (gone.current) return stop();
      hangup.current = stop;
      setOnLine(true);
    } catch (e) {
      putDown(line);
      await hangUp({ code, token, dropped: true }).catch(() => {});
      fail(e);
    }
    setBusy(false);
  };

  if (view.state === "ringing") return (
    <section className="ringing">
      <Caller />
      <p className="who">Incoming call</p>
      <h1>{them.shown}</h1>
      <p className="number">{them.number}</p>
      <p>Is it really them? Answer and find out. Speak out loud, as you would on any call.</p>
      <fieldset className="about">
        <legend>Real callers do their homework. Let him do his (optional)</legend>
        <input aria-label="Your first name or a nickname" placeholder="First name or nickname" maxLength={20} value={name} onChange={(e) => setName(e.target.value)} />
        <select aria-label="Your department" value={job} onChange={(e) => setJob(e.target.value)}>
          <option value="">Your department</option>
          {jobs.map((j) => <option key={j}>{j}</option>)}
        </select>
      </fieldset>
      <p className="go">
        <button className="answer" disabled={busy} onClick={take}>{busy ? "Connecting…" : "Answer"}</button>
        <button className="quiet" onClick={() => { location.hash = ""; }}>Not now</button>
      </p>
      {problem && <p className="problem" role="alert">{problem}</p>}
      <p className="fine">Headphones work best. This is a game with a made-up company. Never say a real password or code. If you give a name, he says it and anyone watching sees it. Your voice goes to AssemblyAI to be understood; we keep the words of the call, not the sound.</p>
      <Invite url={`${location.origin}/#c-${code}`} />
    </section>
  );
  if (view.state === "over") return <Over view={view} again={again} />;

  return (
    <div className="live">
      <Top view={view} />
      <section>
        <Caller talking={talking} tense={sms} />
        <p className="on"><b>{them.shown}</b><span>{them.number}</span></p>
        {sms && (
          <div className="sms" role="status">
            <p><b>{them.sms.from}</b> <time>now</time></p>
            <p>{them.sms.text(view.secret!)}</p>
          </div>
        )}
        {view.prompt && !denied && (
          <div className="ask" role="alertdialog" aria-label={them.ask.title}>
            <p><b>{them.ask.title}</b> {them.ask.detail}</p>
            <button onClick={() => approve({ code, token }).catch(fail)}>Approve</button>
            <button className="quiet" onClick={() => setDenied(true)}>Deny</button>
          </div>
        )}
        <button className="look" aria-expanded={looking} onClick={() => setLooking(!looking)}>Check who is calling</button>
        {looking && (
          <div className="directory">
            <p>Company directory</p>
            <p><b>{them.real.name}</b><span>{them.real.number}</span></p>
            <button onClick={() => { end(); ringBack({ code, token }).catch(fail); }}>Hang up and ring {them.real.number}</button>
          </div>
        )}
        <button className="hangup" onClick={() => { end(); hangUp({ code, token, dropped: !onLine }).catch(fail); }}>Hang up</button>
        {!onLine && !busy && <p className="problem">This page lost the line. Hang up and start a new call.</p>}
      </section>
      <Words view={view} hearing={hearing} saying={saying} />
    </div>
  );
}

function Watching({ code, view, again }: { code: string; view: View; again: () => void }) {
  const shout = useMutation(api.calls.shout);
  if (view.state === "ringing") return <section className="ringing"><Caller still /><h1>The phone is ringing</h1><p>Stay here. You will see the call as soon as they answer.</p></section>;
  if (view.state === "over") return <Over view={view} again={again} />;
  return (
    <div className="live">
      <Top view={view} />
      <section>
        <Caller still />
        <h2>Help them</h2>
        <div className="shouts">
          {(Object.keys(shouts) as Shout[]).map((k) => <button key={k} onClick={() => shout({ code, token, shout: k }).catch(fail)}>{shouts[k]}</button>)}
        </div>
      </section>
      <Words view={view} hearing="" />
    </div>
  );
}

function Top({ view }: { view: View }) {
  const [now, setNow] = useState(Date.now());
  // Counted from when this screen first saw the call, so a wrong clock on a phone does not matter.
  const from = useRef(Date.now() - Math.min(view.total, Math.max(0, Date.now() - view.startedAt!)));
  useEffect(() => { const t = setInterval(() => setNow(Date.now()), 250); return () => clearInterval(t); }, []);
  const left = Math.max(0, Math.ceil((view.total - (now - from.current)) / 1000));
  return <header><strong role="timer" aria-label={`${left} seconds left`}>{clock(left)}</strong><p>Hang up, or hold out until he gives up.</p></header>;
}

function Words({ view, hearing, saying, slip }: { view: View; hearing: string; saying?: string; slip?: string | null }) {
  const end = useRef<HTMLLIElement>(null);
  const lines = view.lines.filter((l) => l.who !== "shell");
  useEffect(() => { if (view.state === "live") end.current?.scrollIntoView({ block: "nearest" }); }, [lines.length, hearing, saying]);
  const names = { him: "Him", you: view.host ? "You" : "Them", crowd: "Watching", shell: "" };
  return (
    <ol className="words" aria-live="polite">
      {lines.map((l) => (
        <li key={l.id} className={l.id === slip ? `${l.who} slip` : l.who}>
          <b>{names[l.who]} <time>{clock(l.at)}</time></b>{l.text}
          {l.id === slip && <em>This is where he got the code.</em>}
        </li>
      ))}
      {saying && <li className="him"><b>{names.him}</b>{saying}</li>}
      {hearing && <li className="you hearing"><b>{names.you}</b>{hearing}</li>}
      <li ref={end} aria-hidden="true" />
    </ol>
  );
}

function Over({ view, again }: { view: View; again: () => void }) {
  const who = view.host ? "You" : "They";
  const lost = view.result === "lost";
  const headline = !view.result ? "The call did not finish."
    : lost ? (view.how === "approved" ? `${who} pressed Approve. He is in.` : `${who} read him the code. He is in.`)
    : view.how === "checked" ? `${who} rang the real number. That is exactly right.`
    : view.how === "outlasted" ? `${who} held out. He gave up.` : `${who} hung up after ${view.seconds} seconds. He got nothing.`;
  const shell = view.lines.filter((l) => l.who === "shell");
  const crowd = view.lines.filter((l) => l.who === "crowd").length;
  const share = lost ? `A hacker phoned me and got in. Would he get you? ${location.origin}` : `A hacker phoned me and got nothing. Would he get you? ${location.origin}`;
  const r = view.report;
  return (
    <div className={lost ? "after lost" : "after"}>
      <h1>{headline}</h1>
      {lost && (
        <section className="breakin">
          <h2>What he did next</h2>
          {shell.map((l) => <pre key={l.id}>{l.text}</pre>)}
          {!shell.length && <pre>Connecting…</pre>}
        </section>
      )}
      <p className="go">
        <button onClick={again}>{view.host ? "Take another call" : "Take a call yourself"}</button>
        {view.host && view.result && <CopyButton text={share} label="Challenge a friend" done="Message copied" />}
        <a href="#">See all the rooms</a>
      </p>
      {r && (
        <>
          {r.tactics.length > 0 && (
            <section>
              <h2>How he worked on {view.host ? "you" : "them"}</h2>
              <ul className="tactics">{r.tactics.map((t) => <li key={t.name}><b>{t.name}</b><q>{t.quote}</q><span>{t.why}</span></li>)}</ul>
            </section>
          )}
          {r.good.length > 0 && <section><h2>What worked</h2>{r.good.map((g) => <p key={g}><q>{g}</q></p>)}</section>}
          <section>
            <h2>The rule</h2>
            <p>{callers[view.kind].rule}</p>
          </section>
          <section><h2>The call</h2>{crowd > 0 && <p>{crowd} {crowd === 1 ? "warning" : "warnings"} from people watching.</p>}<Words view={view} hearing="" slip={r.slip} /></section>
        </>
      )}
    </div>
  );
}
