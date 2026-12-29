import { useEffect, useRef, useState } from "react";
import * as Sentry from "@sentry/react";
import Face, { type Who } from "./Face";
import { hush, ping, say, unlockSound } from "./sound";

function getToken() {
  let t = sessionStorage.getItem("token");
  if (!t) { t = crypto.randomUUID(); sessionStorage.setItem("token", t); }
  return t;
}
export const token = getToken();
export const fail = (e: unknown) => { Sentry.captureException(e); alert("That did not work. Please try again."); };
export const clock = (s: number) => `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`;

export type Call = { id: string; who: Who; name: string; role: string; text: string };

// Plays new callers as they arrive and pings for anything else that is new.
export function useCalls(calls: Call[], others: string[] = []) {
  const [sound, setSound] = useState(true);
  const [talking, setTalking] = useState<string | null>(null);
  const heard = useRef<Set<string> | null>(null);
  const [incoming, setIncoming] = useState<Call | null>(null);
  const speak = (id: string, ring = false) => say(id, (on) => setTalking((t) => (on ? id : t === id ? null : t)), ring);
  useEffect(() => {
    if (!incoming) return;
    const t = setTimeout(() => setIncoming(null), 6000);
    return () => clearTimeout(t);
  }, [incoming]);

  const ids = [...calls.map((c) => c.id), ...others].join();
  useEffect(() => {
    const first = !heard.current;
    heard.current ??= new Set();
    const added = ids.split(",").filter((id) => id && !heard.current!.has(id));
    added.forEach((id) => heard.current!.add(id));
    if (!added.length) return;
    const caller = calls.filter((c) => added.includes(c.id)).at(-1);
    if (caller) { setIncoming(caller); navigator.vibrate?.([250, 120, 250]); }
    if (!sound) return;
    if (caller) speak(caller.id, true);
    else if (!first) ping();
  }, [ids]);
  useEffect(() => hush, []);

  return {
    sound, talking,
    banner: incoming && (
      <button className="incoming" onClick={() => setIncoming(null)}>
        <Face who={incoming.who} name={incoming.name} talking={talking === incoming.id} />
        <span><b>{incoming.name} is calling</b>{incoming.role}. Tap to hide.</span>
      </button>
    ),
    toggle: () => { if (sound) hush(); else unlockSound(); setSound(!sound); },
    replay: (id: string) => { unlockSound(); speak(id); },
  };
}

export function CallCard({ call, talking, onReplay }: { call: Call; talking: boolean; onReplay: () => void }) {
  return (
    <article className="call">
      <Face who={call.who} name={call.name} talking={talking} />
      <div>
        <h3>{call.name}, {call.role}</h3>
        <p>{call.text}</p>
        <button className="link" onClick={onReplay}>Hear it again</button>
      </div>
    </article>
  );
}

export function CopyButton({ text, label, done }: { text: string; label: string; done: string }) {
  const [copied, setCopied] = useState(false);
  return <button onClick={() => navigator.clipboard.writeText(text).then(() => setCopied(true)).catch(fail)}>{copied ? done : label}</button>;
}
