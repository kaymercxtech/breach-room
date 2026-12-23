# Breach Room

Created by Kaymerc X.

Step inside a cyber attack, alone or with up to seven others. Pick a room and a level, and the phone starts ringing.

## The rooms
- **Attack and defend**: two sides, one simulated network. Attackers map it, steal passwords, hop between machines, work out a vault code from clues and copy the customer database. Defenders hunt them through the log lines those moves really leave, among ordinary night-shift noise. Both sides have a shared terminal and can write scripts. The computer plays any empty side. Afterwards you see both sides' moves together.
- **Zero to root**: start with nothing. Set up an address, a look-alike domain and a page, choose who to email and why, then climb from a receptionist's account to the most protected machine. Five hidden flags, one shared shell, and rules of engagement that cost points to break.
- **The boss on the line**: a faked voice wants R2.4 million before four.
- **Boardroom crisis**: ransom, wages, regulator, share price. Every choice costs something.
- **The leaked file**: a customer data leak under South Africa's POPIA.

The three story rooms have eight decisions each, and every choice makes the news before the next one arrives. Three levels: guided, hard and expert.

The networks are text and numbers (`convex/sim.ts` and `convex/box.ts`). No command reaches a real computer, the tools contain no working attack code, and outside addresses come from ranges reserved for documentation. A training game, not legal advice.

## The scoreboard

`/#scores` shows near misses, the best scores in each room, win rates and the decisions people get wrong most. A result is saved when a game ends and appears for everyone at once. Players are told before they join, and can keep their name off it. Games played before the scoreboard existed count without names. To take a rude name off, set `hidden` to true on its row in the `results` table.

## Stack
- **Convex**: live rooms, votes, shared terminals, and a scheduled function that moves each match on every four seconds and plays the computer's side. Each side's query returns only what that side could know.
- **Sentry**: browser error reporting and tracing
- React, TypeScript, Vite; hosted on Vercel
- Voices recorded once with [Kokoro](https://huggingface.co/hexgrad/Kokoro-82M) (Apache 2.0) and shipped as small MP3 files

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
