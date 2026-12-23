import { cronJobs } from "convex/server";
import { internal } from "./_generated/api";

const crons = cronJobs();
// Saves a result for any finished game that has none, including those from before the scoreboard.
crons.interval("catch up the scoreboard", { hours: 24 }, internal.results.catchUp, {});
export default crons;
