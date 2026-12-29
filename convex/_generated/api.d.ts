/* eslint-disable */
/**
 * Generated `api` utility.
 *
 * THIS CODE IS AUTOMATICALLY GENERATED.
 *
 * To regenerate, run `npx convex dev`.
 * @module
 */

import type * as box from "../box.js";
import type * as callrules from "../callrules.js";
import type * as calls from "../calls.js";
import type * as crons from "../crons.js";
import type * as duel from "../duel.js";
import type * as game from "../game.js";
import type * as lab from "../lab.js";
import type * as owner from "../owner.js";
import type * as quick from "../quick.js";
import type * as results from "../results.js";
import type * as root from "../root.js";
import type * as scenario from "../scenario.js";
import type * as score from "../score.js";
import type * as sessions from "../sessions.js";
import type * as sim from "../sim.js";

import type {
  ApiFromModules,
  FilterApi,
  FunctionReference,
} from "convex/server";

declare const fullApi: ApiFromModules<{
  box: typeof box;
  callrules: typeof callrules;
  calls: typeof calls;
  crons: typeof crons;
  duel: typeof duel;
  game: typeof game;
  lab: typeof lab;
  owner: typeof owner;
  quick: typeof quick;
  results: typeof results;
  root: typeof root;
  scenario: typeof scenario;
  score: typeof score;
  sessions: typeof sessions;
  sim: typeof sim;
}>;

/**
 * A utility for referencing Convex functions in your app's public API.
 *
 * Usage:
 * ```js
 * const myFunctionReference = api.myModule.myFunction;
 * ```
 */
export declare const api: FilterApi<
  typeof fullApi,
  FunctionReference<any, "public">
>;

/**
 * A utility for referencing Convex functions in your app's internal API.
 *
 * Usage:
 * ```js
 * const myFunctionReference = internal.myModule.myFunction;
 * ```
 */
export declare const internal: FilterApi<
  typeof fullApi,
  FunctionReference<any, "internal">
>;

export declare const components: {};
