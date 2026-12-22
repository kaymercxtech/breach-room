import type { ReactNode } from "react";
import { Mask } from "./Hacker";

// Original drawn characters. The mouth moves while their line plays.
export type Who = "naledi" | "sam" | "zanele" | "intruder" | "victor" | "lerato" | "kit" | "johan" | "ayanda";

const bun = "M31 52c-2-26 14-33 29-33s31 7 29 33c-7-14-16-19-29-19s-22 5-29 19z";
const short = "M31 46c0-20 13-28 30-28 18 0 30 10 28 30-6-12-8-15-12-17-10 6-28 8-41 6-2 2-4 5-5 9z";
const long = "M27 92c-4-50 6-74 33-74s37 24 33 74l-12-4c6-26 4-42-3-50-12 6-26 6-37 0-6 8-8 24-3 50z";
const glasses = <g stroke="#1f2933" strokeWidth="2.2" fill="none"><circle cx="49" cy="54" r="9" /><circle cx="71" cy="54" r="9" /><path d="M58 54h4" /></g>;
const earrings = <g fill="#e8603c"><circle cx="31" cy="66" r="4" /><circle cx="89" cy="66" r="4" /></g>;

const looks: Record<Exclude<Who, "intruder">, { bg: string; top: string; skin: string; hair: string; shape: string; extra?: ReactNode; behind?: ReactNode }> = {
  naledi: { bg: "#f2c94c", top: "#2f6f5e", skin: "#8a5a3c", hair: "#1d1512", shape: bun, extra: earrings, behind: <circle cx="60" cy="22" r="17" fill="#1d1512" /> },
  sam: { bg: "#9fc3d9", top: "#37414d", skin: "#c98e68", hair: "#4a3628", shape: short, extra: glasses },
  zanele: { bg: "#e58a6b", top: "#23324a", skin: "#6f4630", hair: "#15100e", shape: bun, extra: <path d="M88 50a29 29 0 0 0-56 0M88 50v14q0 8-12 9" stroke="#16232e" strokeWidth="4" fill="none" /> },
  victor: { bg: "#c9c3b4", top: "#1b2433", skin: "#a8714c", hair: "#8d8f92", shape: short, extra: <path d="M54 92l6 8 6-8-6 28z" fill="#b3122b" /> },
  lerato: { bg: "#b9d6b0", top: "#7a3b69", skin: "#7c4f35", hair: "#231814", shape: short, extra: earrings },
  kit: { bg: "#d8d2f0", top: "#2b2440", skin: "#e0ab86", hair: "#b5482a", shape: short },
  johan: { bg: "#d9b98a", top: "#2d3b33", skin: "#dca384", hair: "#d8dadb", shape: short, extra: glasses },
  ayanda: { bg: "#a8cfd0", top: "#8c2f39", skin: "#8f5d40", hair: "#1c1411", shape: long },
};

export default function Face({ who, name, talking }: { who: Who; name: string; talking: boolean }) {
  const className = talking ? "face talking" : "face";
  if (who === "intruder") return (
    <svg className={className} viewBox="0 0 120 120" role="img" aria-label={`Drawing of ${name}`}>
      <rect width="120" height="120" fill="#0c3b2a" />
      <g transform="scale(.172) translate(-191 -222)"><Mask /></g>
    </svg>
  );
  const l = looks[who];
  return (
    <svg className={className} viewBox="0 0 120 120" role="img" aria-label={`Drawing of ${name}`}>
      <rect width="120" height="120" fill={l.bg} />
      <path d="M18 120c4-24 22-33 42-33s38 9 42 33z" fill={l.top} />
      {l.behind}
      <rect x="50" y="72" width="20" height="20" rx="8" fill={l.skin} />
      <ellipse cx="60" cy="54" rx="29" ry="33" fill={l.skin} />
      <path fill={l.hair} d={l.shape} />
      <g className="eyes" fill="#17100c">
        <ellipse cx="49" cy="54" rx="3.4" ry="4" />
        <ellipse cx="71" cy="54" rx="3.4" ry="4" />
      </g>
      <path d="M42 46q7-4 13 0M65 46q6-4 13 0" stroke="#17100c" strokeWidth="2.4" fill="none" strokeLinecap="round" />
      {l.extra}
      <ellipse className="mouth" cx="60" cy="71" rx="9" ry="2.6" fill="#4a1f1a" />
    </svg>
  );
}
