# Build Break log: Breach Room

## 22 December 2026
- New project for Build Break. Created by Kaymerc X.
- Convex: rooms, players, answers, server-held scenario and scoring.
- Hedra: wrote an action to generate character videos. Removed before it was ever run (see below).
- Sentry: browser SDK, on when a DSN is set.
- Tested on a local Convex backend: a full drill scores 100/100 and later events stay hidden until their time.
- Deployed to Vercel with a Convex production backend. A full drill on the live site scored 100/100.
- Sentry is on in the live build; a test error arrived in the project.
- Second pass: drawn talking characters using free browser voices (Hedra dropped), live team voting, story that speeds up as you decide, newspaper-style result, new opening screen, Sentry tracing. Two-player drill tested on a local backend: 100/100, no page errors.
- Third pass: four rooms and three levels. New attack-and-defend room on a simulated network, driven by Convex scheduled functions, with a computer opponent for either side and a replay of both sides at the end. Browser voices replaced by recorded Kokoro voices.
- Checked the match balance by running hundreds of computer-against-computer games. Played every room on a local backend, including running out of time.
- Fourth pass: longer and deeper. Eight decisions in each story room, with consequences shown as they happen. A vault-code puzzle in attack and defend, a counter-move for defenders, and matches of up to 12 minutes.
- New room, Zero to root: a simulated company to break into from an empty setup, with five flags, a shared shell and a report on how each step could have been stopped. Played start to finish by two players on a local backend.
- Scoreboard with near misses, best scores, win rates and the decisions people get wrong most, updated live by Convex. First public, then made private to the owner: the server checks a key.
- Play now: a 90-second game from one button on the main page, with no name and no typing. Convex holds the answers and the clock, and a scheduled function ends each run.
- Daytona: the last machine in Zero to root now runs in a sealed Daytona sandbox, driven by Convex actions, with the simulated machine as a fallback. Tested against a local stand-in for the Daytona API (normal play, a refused start, a machine lost mid-game), then on the live site, where a machine was sealed and ready in 2.0 seconds and a whole game was played to 100/100 on it. The first live test found that the machine could still reach the internet, so commands now run in a network space of their own, and the game refuses any machine that fails the check.
- The private page lists every session, including the ones people leave midway, with how far they got. It reads the moves Convex already stores, so older sessions show as well.

## 27 December 2026
- Play now is harder: the first step is now a night rota to cross-check, with no line that looks wrong on its own. Older runs keep working (`hint` is optional in the schema).
- Added a one-minute demo video (`public/demo.mp4`), filmed from the game on a local Convex backend, narrated with Kokoro.
- Added a link preview (description and picture) and put the live link, demo and tools used at the top of the README.

## 29 December 2026
- Hang Up: a spoken phone call with a hacker (AssemblyAI Voice Agent), watched live by others through Convex, ending in a break-in on a throwaway Daytona machine and a quote-by-quote receipt. Tested with two browsers against a local stand-in for the voice service; the first real call was made the same day.

Live URL: https://breach-room-five.vercel.app


**Later on 29 December: more like the real thing.** Hang Up now has three callers (help desk, bank, director), a code that arrives by text message, a phone-line sound, your first name and department if you give them, and a directory so you can ring the real number back. The other rooms ring before a caller speaks, deliver evidence as emails, alerts and messages, and print terminal output as a machine does. Tested against a stand-in for AssemblyAI; the three callers have not yet been heard with the real service.
