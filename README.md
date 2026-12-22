# Breach Room

A six-minute multiplayer data-breach drill. A fictional company's customer data is leaking; your team reads the evidence, hears from an angry customer and a journalist, and locks in four decisions against the clock. Based on South Africa's POPIA. A training game, not legal advice.

## Stack
- **Convex**: live rooms, server-side clock and scoring, video file storage
- **Hedra**: character portraits (FLUX), voices (ElevenLabs v3) and talking video (Omnihuman 1.5)
- **Sentry**: browser error reporting

## Run it
1. `npm install`
2. `npm run backend` (sign in to Convex, keep it running)
3. In a second terminal: `npm run dev`

## Add the videos (once)
Costs money from your Hedra API wallet: about $0.16 per second of video, so roughly $4 to $7 for the three clips.

    npx convex env set HEDRA_API_KEY "<key_id>:<secret>"
    npm run clips

Without this the game still plays, with text messages only.

## Sentry
The live build reports to the project DSN in `src/main.tsx`. Set `VITE_SENTRY_DSN` to use your own.

## Put it online
Import the GitHub repo into Vercel and add `CONVEX_DEPLOY_KEY` (from the Convex dashboard). `vercel.json` already sets this build command:

    npx convex deploy --cmd 'npm run build'

Then set `HEDRA_API_KEY` on the production deployment and run `npx convex run --prod hedra:generateClips`.

## Sources for the rules in the game
Information Regulator (South Africa), Fact Sheet on Handling of Security Compromises:
https://inforegulator.org.za/wp-content/uploads/2025/08/Fact-Sheet-on-security-compromises-2.pdf
