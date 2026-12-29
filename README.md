# Breach Room

Created by Kaymerc X.

**[Play it now](https://breach-room-five.vercel.app/#now)** (90 seconds, no sign-up) · **[Watch the one-minute demo](https://breach-room-five.vercel.app/demo.mp4)**

![The first step of the 90-second game: four sign-ins to check against tonight's rota](docs/play.png)

Step inside a cyber attack, alone or with up to seven others. Pick a room and a level, and the phone starts ringing.

## Hang Up
A hacker phones you, posing as the IT help desk, and you answer him out loud. He wants the made-up sign-in code on your screen, or for you to press Approve. Friends with the link watch the call live and shout warnings. Give in, and everyone watches him break into a real, throwaway Daytona machine holding made-up files. Afterwards you get the call back with the line where he got you.

- **AssemblyAI Voice Agent** hears you, decides what he says and speaks it. The browser gets a one-time pass from a Convex action, so the key stays on the server.
- **The code decides, not the AI**: `convex/callrules.ts` checks whether the digits were actually said.
- **What it can't do**: the words are reported by the caller's own browser, so a determined player can fake their own game. We keep the words of a call, not the sound. 30 calls a day.

To switch it on, set `ASSEMBLYAI_API_KEY` in Convex, and it appears on the front page. Set `HANGUP_ON=no` to take it off again.

## The rooms
- **Attack and defend**: two sides, one simulated network. Attackers map it, steal passwords, hop between machines, work out a vault code from clues and copy the customer database. Defenders hunt them through the log lines those moves really leave, among ordinary night-shift noise. Both sides have a shared terminal and can write scripts. The computer plays any empty side. Afterwards you see both sides' moves together.
- **Zero to root**: start with nothing. Set up an address, a look-alike domain and a page, choose who to email and why, then climb from a receptionist's account to the most protected machine. Five hidden flags, one shared shell, and rules of engagement that cost points to break.
- **The boss on the line**: a faked voice wants R2.4 million before four.
- **Boardroom crisis**: ransom, wages, regulator, share price. Every choice costs something.
- **The leaked file**: a customer data leak under South Africa's POPIA.

The three story rooms have eight decisions each, and every choice makes the news before the next one arrives. Three levels: guided, hard and expert.

The networks are text and numbers (`convex/sim.ts` and `convex/box.ts`). Apart from the sealed machine described below, no command reaches a real computer. The tools contain no working attack code, and outside addresses come from ranges reserved for documentation. A training game, not legal advice.

## Play now

One button on the main page starts a 90-second game: spot the intruder, see what he is taking, throw him out. No name and no typing. Every sign-in has to be checked against the night's rota. The puzzle changes each time, and its answers and clock stay on the server.

## The real machine

The last machine in Zero to root is a real Linux computer, a [Daytona](https://daytona.io) sandbox. A Convex action starts it when a team becomes root, and what they type runs in its shell. It is sealed: what players type runs as a limited user in a network space of its own with no connection, that seal is checked before anyone may use the machine, commands are limited in time and output, and the machine is destroyed when the game ends. It holds only made-up files. Without a `DAYTONA_API_KEY` in Convex, or if anything fails, the team gets the simulated machine and can still finish.

## The scoreboard

Every finished game saves a result: near misses, best scores, win rates and the decisions people get wrong most. The page also lists every session, including rooms that were opened and never started or left midway, and how far each one got. Only the owner can see it. The server checks a private key, and only the key's hash is in this repository.

## Stack
- **Convex**: live rooms, votes, shared terminals, and a scheduled function that moves each match on every four seconds and plays the computer's side. Each side's query returns only what that side could know.
- **[Daytona](https://daytona.io)**: the real sealed Linux machine at the end of Zero to root, started, checked and destroyed by Convex actions (`convex/lab.ts`)
- **Sentry**: browser error reporting and tracing (`src/main.tsx`)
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

The caller is one of three (IT help desk, bank fraud team or finance director), all made up. A good defence is to hang up and ring the number in the company directory.

The caller on screen is an original 3D character made in VRoid Studio and drawn in the browser with three.js and three-vrm. His mouth follows the loudness of the live voice. The other characters are originals made in VRoid Studio too, shown as still pictures.
