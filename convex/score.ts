// How a decision room is scored. Shared by the live game and the scoreboard.
import type { Doc } from "./_generated/dataModel";
import { boardScore, scenarios, type ScenarioId } from "./scenario";

export const kind = (room: Doc<"rooms">): ScenarioId => room.scenario ?? "leak";
export const levelOf = (room: Doc<"rooms">) => room.level ?? "guided";
// On the harder levels some decisions swap in subtler options.
export const decisionsFor = (room: Doc<"rooms">) => scenarios[kind(room)].decisions.map((d) => ({
  ...d, options: levelOf(room) !== "guided" && d.hard ? d.hard : d.options,
}));

export function storyScore(room: Doc<"rooms">, answers: { decisionId: string; optionId: string }[], over: boolean) {
  const start = scenarios[kind(room)].meters;
  const decisions = decisionsFor(room);
  const picked = (decisionId: string) =>
    decisions.find((d) => d.id === decisionId)?.options.find((o) => o.id === answers.find((a) => a.decisionId === decisionId)?.optionId);
  const board = start
    ? boardScore(start, decisions.map((d) => picked(d.id)?.effects
        ?? (over ? { ops: -10, cash: -10, trust: -10, legal: -10 } : { ops: 0, cash: 0, trust: 0, legal: 0 })))
    : null;
  const score = board?.score ?? Math.round(decisions.reduce((sum, d) => sum + (picked(d.id)?.points ?? 0), 0) * 4 / Math.max(1, decisions.length));
  const bars = board ? [70, 58, 45] : [100, 75, 40];
  return { board, picked, score, bars, grade: bars.filter((b) => score < b).length };
}
