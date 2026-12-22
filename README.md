# Breach Room

A six-minute data-breach drill for one to eight people. Someone is downloading your customers. A customer and a journalist call in, your team votes on four decisions, and the drill ends on a newspaper front page about how you handled it. Based on South Africa's POPIA. A training game, not legal advice.

## How it plays
- Start a drill and send the room link to your team.
- Everyone sees each other's votes live. A decision locks when all have voted, or when someone calls it.
- Decide quickly and the story moves on; the six-minute clock keeps running.
- Callers speak with your browser's built-in voices, so there is nothing to pay for.

## Stack
- **Convex**: live rooms and votes, server-held scenario, clock and scoring
- **Sentry**: browser error reporting and tracing
- React, TypeScript, Vite; hosted on Vercel

## Run it
1. `npm install`
2. `npm run backend` (keep it running)
3. In a second terminal: `npm run dev`

## Sentry
The live build reports to the project DSN in `src/main.tsx`. Set `VITE_SENTRY_DSN` to use your own.

## Put it online
Import the GitHub repo into Vercel and add `CONVEX_DEPLOY_KEY` (from the Convex dashboard). `vercel.json` already sets the build command.

## Sources for the rules in the game
Information Regulator (South Africa), Fact Sheet on Handling of Security Compromises:
https://inforegulator.org.za/wp-content/uploads/2025/08/Fact-Sheet-on-security-compromises-2.pdf
