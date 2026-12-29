// Every room lives on the server, so answers never reach the browser early.
// Companies, people and data are fictional.
import { BOX_MS } from "./box";
import { DUEL_S, type Level } from "./sim";

export const DURATION_MS = 10 * 60 * 1000;
// Expert runs the same story on a faster clock.
export const paceOf = (level: Level) => (level === "expert" ? 1.6 : 1);
export const durationOf = (id: ScenarioId, level: Level) => (id === "duel" ? DUEL_S * 1000 : id === "box" ? BOX_MS[level] : DURATION_MS / paceOf(level));

export const characters = {
  naledi: { name: "Naledi", role: "your customer" },
  sam: { name: "Sam", role: "a journalist" },
  zanele: { name: "Zanele", role: "head of IT" },
  intruder: { name: "Unknown caller", role: "inside your network" },
  victor: { name: "Victor", role: "your boss" },
  lerato: { name: "Lerato", role: "in accounts" },
  kit: { name: "Kit", role: "your team lead" },
  johan: { name: "Johan", role: "chairman of the board" },
  ayanda: { name: "Ayanda", role: "company lawyer" },
} as const;

export type CharacterId = keyof typeof characters;

// `at` is seconds into the story.
type Message = { id: string; at: number; who: CharacterId; text: string };
type Evidence = { id: string; at: number; title: string; body: string; from: string; via: "alert" | "email" | "chat" | "file" | "web" };
export const meterNames = { ops: "Operations", cash: "Cash", trust: "Trust", legal: "Legal" } as const;
export type Meters = Record<keyof typeof meterNames, number>;
type Option = { id: string; label: string; points: number; why: string; news: string; effects?: Meters };
// `hard` replaces the options on the two harder levels, where every choice sounds reasonable.
type Decision = { id: string; at: number; title: string; missed: string; options: Option[]; hard?: Option[] };
export type Scenario = {
  title: string;
  lesson: string;
  twist?: string;
  headlines: [perfect: string, good: string, poor: string, awful: string];
  messages: Message[];
  evidence: Evidence[];
  decisions: Decision[];
  meters?: Meters; // boardroom only: choices are trade-offs, not right or wrong
};

const leak: Scenario = {
  title: "The leaked file",
  lesson: "What POPIA asks of you",
  headlines: [
    "Shop contains data leak and tells customers fast",
    "Shop moves quickly on data leak, with gaps",
    "Questions mount over shop's handling of data leak",
    "18,400 exposed, and the shop got it wrong",
  ],
  messages: [
    { id: "m4", at: 302, who: "sam", text: "It's Sam again. We publish at four. What would you like your customers to read?" },
    { id: "m5", at: 452, who: "naledi", text: "Now I have an email offering me a refund. It wants my card number. Is this one really from you?" },
    { id: "m1", at: 8, who: "naledi", text: "I just got an email quoting my home address and my last order. It was not from you. What is going on?" },
    { id: "m2", at: 227, who: "sam", text: "I have a sample of your customer file. I publish this afternoon. Did you know, and have you told anyone?" },
    { id: "m3", at: 377, who: "naledi", text: "People online are saying our details are out. Why have I not heard it from you?" },
  ],
  evidence: [
    { id: "e5", at: 150, from: "Your data team", via: "file", title: "The export, row by row", body: "18,400 rows. 2,100 of them belong to people who asked you to delete their details last year. You did. The courier never got the message." },
    { id: "e6", at: 450, from: "Forwarded by a customer", via: "email", title: "The refund email", body: "It uses your logo, the customer's real name and their last order. The link goes to a website registered this morning." },
    { id: "e7", at: 525, from: "Courier company", via: "file", title: "The courier's report", body: "The unknown account belonged to a contractor who left in March. Nobody switched it off." },
    { id: "e1", at: 0, from: "Courier security monitor", via: "alert", title: "Alert: large export", body: "02:14. The courier company that handles your deliveries (your operator) logged an export of 18,400 customer records from an account nobody recognises." },
    { id: "e2", at: 75, from: "Courier company", via: "email", title: "Courier's email", body: "The courier writes: 'We think it may be nothing. We will confirm after our investigation in two or three weeks.'" },
    { id: "e3", at: 225, from: "Your data team", via: "file", title: "What was in the file", body: "Names, email addresses, phone numbers, home addresses and order history. No payment card numbers." },
    { id: "e4", at: 300, from: "IT on call", via: "chat", title: "IT update", body: "A second unknown account has just tried to sign in. Server logs are set to overwrite in 24 hours." },
  ],
  decisions: [
    { id: "d1", at: 0, missed: "Nobody acted on the open account.", title: "First move", options: [
      { id: "a", label: "Disable the account and save copies of the logs", points: 25, why: "Contains the leak and keeps the evidence.", news: "Staff shut the intruder's account within minutes and kept the logs." },
      { id: "b", label: "Wipe and rebuild the server now", points: 0, why: "Destroys the evidence needed to work out who was affected.", news: "The server was wiped, and with it the record of whose details were taken." },
      { id: "c", label: "Watch quietly to identify the intruder", points: 5, why: "The data keeps flowing while you watch.", news: "The intruder's account was left open while the company watched." },
    ], hard: [
      { id: "a", label: "Ask the courier to disable the account and send you the logs by morning", points: 10, why: "Right target, wrong clock. Logs can be overwritten overnight.", news: "The company asked its courier to act, and waited until morning." },
      { id: "b", label: "Suspend the account, then take a copy of the logs before anyone restarts anything", points: 25, why: "Stops the leak first and protects the evidence straight after.", news: "Staff shut the account at once and saved the logs." },
      { id: "c", label: "Cut the courier's whole connection and rebuild it clean tonight", points: 5, why: "It stops the leak, but a rebuild destroys the proof of whose data went.", news: "The connection was rebuilt overnight, erasing the trail." },
    ]},
    { id: "d2", at: 75, missed: "The courier was never pressed for facts.", title: "The courier wants weeks", options: [
      { id: "a", label: "Wait for their final report", points: 0, why: "Under POPIA you do not wait for a finished investigation.", news: "The company waited weeks for its courier to finish investigating." },
      { id: "b", label: "Require everything they know now, in writing", points: 25, why: "An operator must tell the responsible party immediately.", news: "It demanded written facts from its courier the same day." },
      { id: "c", label: "Treat it as the courier's problem", points: 0, why: "You remain the responsible party for your customers' data.", news: "It said the matter was the courier's problem." },
    ], hard: [
      { id: "a", label: "Accept two weeks, but ask for a daily written update", points: 5, why: "It feels firm, yet you still lack the facts you need to notify people.", news: "The company settled for daily updates while customers knew nothing." },
      { id: "b", label: "Send your own investigators in and hold all contact until they report", points: 0, why: "Your own delay is still a delay. You already have reasonable grounds.", news: "The company went silent while its own investigators worked." },
      { id: "c", label: "Demand the facts they hold today, in writing, and treat it as a breach already", points: 25, why: "An operator must tell you immediately, and you act on reasonable grounds, not certainty.", news: "It demanded written facts from its courier the same day." },
    ]},
    { id: "d5", at: 150, title: "2,100 people in the file had asked you to delete them", missed: "Nobody dealt with the customers who should have been deleted.", options: [
      { id: "a", label: "Quietly delete them now, before anyone counts", points: 0, why: "It hides a second failing and destroys evidence of the first.", news: "The company quietly deleted records that it should never have kept." },
      { id: "b", label: "Count them as affected, tell them too, and fix how deletions reach the courier", points: 25, why: "They were harmed as well, and the broken process would do it again.", news: "People who had asked to be deleted were told that their data was still there." },
      { id: "c", label: "Leave them for legal to look at once this is over", points: 5, why: "They are at risk today, not once this is over.", news: "2,100 people who had asked to be forgotten were set aside for later." },
    ]},
    { id: "d3", at: 225, missed: "No decision was made about telling the Regulator.", title: "Tell the Information Regulator?", options: [
      { id: "a", label: "No, there are no card numbers", points: 0, why: "Reporting is mandatory whatever the level of risk.", news: "No report went to the Information Regulator." },
      { id: "b", label: "Yes, after the investigation ends", points: 5, why: "Report as soon as you are reasonably sure, then update.", news: "The Information Regulator heard only after the investigation closed." },
      { id: "c", label: "Yes, now, on the eServices Portal, and update later", points: 25, why: "Prompt report through the official portal, with updates to follow.", news: "A report reached the Information Regulator the same day." },
    ], hard: [
      { id: "a", label: "Report today with what you know, marked as preliminary, and update it", points: 25, why: "You report as soon as reasonably possible. Updates can follow.", news: "A preliminary report reached the Information Regulator the same day." },
      { id: "b", label: "Report once legal confirms that the leak is likely to cause harm", points: 0, why: "POPIA has no harm test. Reporting does not depend on the level of risk.", news: "The Regulator heard nothing while lawyers argued about harm." },
      { id: "c", label: "Let the courier report it, since the leak happened on their side", points: 0, why: "You are the responsible party, so reporting falls to you.", news: "The company left the reporting to its courier." },
    ]},
    { id: "d6", at: 300, title: "Sam publishes at four", missed: "The newspaper's questions went unanswered.", options: [
      { id: "a", label: "Offer him an exclusive if he holds the story until Monday", points: 5, why: "It reads as a cover-up, and your customers lose a weekend.", news: "The company tried to trade a delay for an exclusive." },
      { id: "b", label: "Say nothing until every fact is in", points: 5, why: "The story runs anyway, without your side or your advice to customers.", news: "The company did not comment." },
      { id: "c", label: "Confirm it happened, say what you are doing, and when you will say more", points: 25, why: "It is true, it is useful, and it leaves no gap for guesses.", news: "The company confirmed the leak and set out what it was doing." },
    ]},
    { id: "d4", at: 375, missed: "No decision was made about telling customers.", title: "Tell your customers?", options: [
      { id: "a", label: "Write to them: what happened, what you are doing, what they should do", points: 25, why: "Covers what people need to protect themselves.", news: "Customers were told what was taken and how to protect themselves." },
      { id: "b", label: "Post a short note saying security is important to you", points: 5, why: "Gives nobody anything they can act on.", news: "Customers got a short note saying security was important to the company." },
      { id: "c", label: "Stay silent unless someone complains", points: 0, why: "Affected people must be notified.", news: "Customers were not told at all." },
    ], hard: [
      { id: "a", label: "Write to all 18,400 today: what was taken, what you are doing, how to spot fake emails", points: 25, why: "It is specific, and it gives people something they can do.", news: "Customers were told what was taken and how to protect themselves." },
      { id: "b", label: "Write today only to customers who have already complained", points: 5, why: "Everyone affected must be told, not only the loudest.", news: "Only customers who complained were told." },
      { id: "c", label: "Post a full statement on the website and link to it from social media", points: 10, why: "Most of those affected will never see it. You have their contact details.", news: "Customers had to find the news on the company website." },
    ]},
    { id: "d7", at: 450, title: "A fake refund email is reaching your customers", missed: "Nobody warned customers about the fake refunds.", options: [
      { id: "a", label: "Send every customer a warning today that shows the fake email", points: 25, why: "People spot what they have been shown.", news: "Customers were shown the fake refund email and told to ignore it." },
      { id: "b", label: "Report the fake website and wait for it to be taken down", points: 10, why: "Worth doing, but a new one can be up within hours.", news: "The company reported the fake website, and another took its place." },
      { id: "c", label: "Help the people who write in to complain", points: 0, why: "By then they have already typed in their card number.", news: "Only customers who had already lost money got help." },
    ]},
    { id: "d8", at: 525, title: "The courier wants to carry on as before", missed: "The courier carried on with nothing changed.", options: [
      { id: "a", label: "Accept their apology and their promise to do better", points: 0, why: "Nothing has changed except the wording.", news: "The company accepted an apology and carried on." },
      { id: "b", label: "End the contract tonight", points: 5, why: "Parcels stop tomorrow, and they still hold your customers' data.", news: "The company fired its courier overnight, and deliveries stopped." },
      { id: "c", label: "Reconnect them only after you have checked the fix, with new terms on access and reporting", points: 25, why: "You verify it, you limit what they can see, and next time they must tell you at once.", news: "The courier was let back in only after checks, on stricter terms." },
    ]},
  ],
};

const boss: Scenario = {
  title: "The boss on the line",
  lesson: "How to beat a faked voice",
  twist: "All of Victor's calls, the fake ones and the real one, used the same computer-made voice. Victor does not exist, and a free program spoke his lines. That is why a familiar voice is no longer proof.",
  headlines: [
    "Firm hangs up on fake boss and warns its staff",
    "Quick thinking limits loss in fake boss scam",
    "Firm counts the cost of a phone call",
    "Millions gone: firm fooled by a copied voice",
  ],
  messages: [
    { id: "b5", at: 152, who: "victor", text: "You put the phone down on me? I am standing outside the meeting right now. Make the payment, or you can explain yourself to the board." },
    { id: "b6", at: 377, who: "lerato", text: "The real supplier just phoned. They say we still owe them for two invoices, and they never changed their bank." },
    { id: "b1", at: 2, who: "victor", text: "It's Victor. I'm walking into a meeting, so listen. I need two point four million rand paid to a new supplier before four o'clock. Keep it between us. I'll explain tonight." },
    { id: "b2", at: 77, who: "lerato", text: "It's Lerato in accounts. He emailed me the new bank details himself, and he is getting impatient. Do I press pay?" },
    { id: "b3", at: 227, who: "lerato", text: "I am so sorry. He phoned me earlier too. I already paid three hundred and eighty thousand." },
    { id: "b4", at: 452, who: "victor", text: "Hi, it's Victor. I've just landed, and I have eleven missed calls. What payment?" },
  ],
  evidence: [
    { id: "e5", at: 150, from: "Phone system", via: "alert", title: "The number he used", body: "Both calls came from the same number. It is not in the company directory, and it cannot be called back." },
    { id: "e6", at: 300, from: "Mail server", via: "alert", title: "A rule in the mailbox", body: "Nine days ago, somebody set Lerato's mailbox to forward every email containing the word invoice to an outside address." },
    { id: "e7", at: 375, from: "Accounts system", via: "file", title: "Accounts", body: "Two invoices are open, R210,000 together. The supplier's bank details on file have not changed in six years." },
    { id: "e1", at: 0, from: "Shared calendar", via: "file", title: "Victor's calendar", body: "Today: flight to Nairobi. Takes off 10:05, lands 14:20. The call came in at 13:05." },
    { id: "e2", at: 75, from: "Accounts inbox", via: "email", title: "The bank details email", body: "It is signed Victor. The sender's address ends in .co, but every address at your company ends in .co.za." },
    { id: "e3", at: 225, from: "Your bank", via: "alert", title: "Bank statement", body: "R380,000 left the account at 11:40 today, to the same new account number. The bank still shows it as processing." },
    { id: "e4", at: 450, from: "Company website", via: "web", title: "Where they got his voice", body: "A 40-minute interview with Victor is on your company website. A short clip is enough to copy a voice." },
  ],
  decisions: [
    { id: "d1", at: 0, title: "Victor wants R2.4 million", missed: "Nobody checked whether the caller was really the boss.", options: [
      { id: "a", label: "Pay it. That is his voice", points: 0, why: "Voices can be copied. His calendar says he is in the air.", news: "Staff trusted a familiar voice and prepared to pay R2.4 million." },
      { id: "b", label: "Hang up and call Victor on the number you already have", points: 25, why: "Calling back on a known number breaks the trick.", news: "Staff hung up and rang the boss on his real number." },
      { id: "c", label: "Ask him to confirm by email first", points: 5, why: "Whoever copied his voice can send an email too.", news: "Staff asked the caller for an email, and the caller gladly sent one." },
    ], hard: [
      { id: "a", label: "Ask him a question only Victor could answer", points: 10, why: "Better than nothing, but interviews and social media give a lot away.", news: "Staff quizzed the caller, who had done his homework." },
      { id: "b", label: "End the call and ring Victor's saved number, even if it goes to voicemail", points: 25, why: "A channel you choose is the one thing the caller cannot fake.", news: "Staff hung up and rang the boss on his real number." },
      { id: "c", label: "Ask for a video call before you move any money", points: 5, why: "Video can be faked as well, and he still controls the call.", news: "Staff asked for a video call, and got a convincing one." },
    ]},
    { id: "d2", at: 75, title: "The new bank details", missed: "Nobody checked the new bank details.", options: [
      { id: "a", label: "Stop, and have a second person check with the supplier on a known number", points: 25, why: "Two people and a separate channel catch most payment fraud.", news: "A second person checked the bank details and stopped the payment." },
      { id: "b", label: "Send a small amount first to test the account", points: 0, why: "The account works. It just belongs to the scammer.", news: "A test payment went straight to the scammers." },
      { id: "c", label: "Reply to the email and ask if it is genuine", points: 0, why: "Your reply goes to the scammer, who says yes.", news: "The firm asked the scammers if they were genuine. They said yes." },
    ], hard: [
      { id: "a", label: "Phone the supplier on the number printed in the new email", points: 0, why: "That number belongs to whoever wrote the email.", news: "The firm rang a number supplied by the scammers." },
      { id: "b", label: "Pay, but split it and have two managers approve each part", points: 5, why: "Two approvals of the same false details are still wrong.", news: "Two managers approved the same false details." },
      { id: "c", label: "Freeze it, and check the change with a supplier contact you already had on file", points: 25, why: "The check uses details from before the scam began.", news: "The firm checked with a contact it already knew, and froze the payment." },
    ]},
    { id: "d5", at: 150, title: "He rings again, and he is angry", missed: "Nobody dealt with the second call.", options: [
      { id: "a", label: "Pay half to calm him down", points: 0, why: "Half of a scam is still a scam, and it proves that pressure works.", news: "Staff sent half the money to calm the caller down." },
      { id: "b", label: "Stay polite, say that the rule is a call-back, and end the call", points: 25, why: "A rule takes the argument away. A real boss will respect it.", news: "Staff quoted the call-back rule and put the phone down." },
      { id: "c", label: "Keep him talking so that IT can trace him", points: 5, why: "Tracing rarely works like that, and he is learning about you as well.", news: "Staff kept the scammer talking, and he learned plenty." },
    ]},
    { id: "d3", at: 225, title: "R380,000 has already gone", missed: "Nobody called the bank about the first payment.", options: [
      { id: "a", label: "Email the account holder and ask for it back", points: 0, why: "That warns the scammer to move the money.", news: "The firm politely asked the scammers to return R380,000." },
      { id: "b", label: "Wait until the end of the day to be sure", points: 0, why: "The money is usually moved on quickly.", news: "The firm waited all day while its R380,000 moved on." },
      { id: "c", label: "Phone the bank's fraud line now and ask for a recall", points: 25, why: "The faster the bank knows, the better the chance of stopping it.", news: "The bank's fraud team was called at once about the missing R380,000." },
    ], hard: [
      { id: "a", label: "Phone your bank's fraud line now, then send the reference and the proof", points: 25, why: "The bank can try to stop it while the payment is still processing.", news: "The bank's fraud team was called at once about the missing R380,000." },
      { id: "b", label: "Open a police case first, so the bank has a case number to work with", points: 10, why: "You need the case, but the money moves while you queue.", news: "The firm queued at a police station while its money moved." },
      { id: "c", label: "Pull all of today's payments to see how far this goes, then call the bank", points: 5, why: "Good question, wrong order. Minutes decide whether a recall works.", news: "The firm audited its payments before it called the bank." },
    ]},
    { id: "d6", at: 300, title: "Something odd in Lerato's mailbox", missed: "The scammers could still read the company's email.", options: [
      { id: "a", label: "Remove the rule, reset her password and check every other mailbox", points: 25, why: "One mailbox is rarely the only one. This closes the door they came through.", news: "IT found how the scammers were reading email, and shut them out." },
      { id: "b", label: "Remove the rule and carry on", points: 5, why: "They still have her password.", news: "IT removed one rule and left the password alone." },
      { id: "c", label: "Delete the mailbox and give her a new one", points: 0, why: "That destroys the record of what they read.", news: "IT deleted the evidence along with the mailbox." },
    ]},
    { id: "d7", at: 375, title: "The real supplier calls", missed: "The real supplier was left waiting.", options: [
      { id: "a", label: "Tell them that you have already paid", points: 0, why: "You paid somebody else. The debt has not moved.", news: "The firm told its supplier to go and find the money." },
      { id: "b", label: "Pay them today to keep the peace", points: 10, why: "The right people, but you skipped the check again.", news: "The firm rushed out another payment without a check." },
      { id: "c", label: "Check what you owe, pay the account on file, and warn them that they are being imitated", points: 25, why: "It settles the debt and may save their other customers.", news: "The firm paid its real supplier and warned them about the scam." },
    ]},
    { id: "d4", at: 450, title: "What do you tell everyone?", missed: "Staff were never told how the scam worked.", options: [
      { id: "a", label: "Discipline Lerato and keep it quiet", points: 0, why: "Next time people will hide it from you.", news: "The firm blamed one employee and told nobody else." },
      { id: "b", label: "Remind everyone to be careful", points: 5, why: "It does not tell people what to look for.", news: "Staff got a short note telling them to be careful." },
      { id: "c", label: "Report it to the police and show all staff how it worked", points: 25, why: "People who know the trick can stop the next one.", news: "The firm went to the police and showed all its staff how the trick worked." },
    ], hard: [
      { id: "a", label: "Share the story without naming her, and thank her for speaking up", points: 10, why: "Kind and useful, but staff still need the exact trick and a new rule.", news: "Staff heard a story about a scam, short on detail." },
      { id: "b", label: "Play staff the trick step by step, add a call-back rule, and report it", points: 25, why: "The rule makes the next caller fail whoever answers.", news: "The firm showed staff the whole trick and made call-backs a rule." },
      { id: "c", label: "Move all payments above R100,000 to Victor himself", points: 5, why: "He is the person being imitated, so that is where they will aim.", news: "The firm sent every big payment to the very man being imitated." },
    ]},
    { id: "d8", at: 525, title: "Victor asks for one new rule", missed: "No rule was changed, so it can happen again.", options: [
      { id: "a", label: "Every payment needs Victor's voice on the phone", points: 0, why: "That is precisely what was faked.", news: "The firm made the boss's voice its security check." },
      { id: "b", label: "Two people check any new bank details, using a number already on file", points: 25, why: "It works whoever calls, however real they sound.", news: "Two people now check every change of bank details." },
      { id: "c", label: "Agree a secret word with Victor", points: 10, why: "It helps until somebody writes it down or says it out loud.", news: "The firm now relies on a secret word." },
    ]},
  ],
};

const board: Scenario = {
  title: "Boardroom crisis",
  lesson: "What each choice cost you",
  meters: { ops: 85, cash: 85, trust: 85, legal: 85 },
  headlines: [
    "Manufacturer comes through attack with its name intact",
    "Manufacturer takes a beating but holds together",
    "Attack leaves manufacturer limping",
    "Board falls as manufacturer buckles under attack",
  ],
  messages: [
    { id: "c6", at: 152, who: "ayanda", text: "The insurer has finally called. They will pay, but only if their own people run the recovery. I need a yes or a no." },
    { id: "c7", at: 302, who: "johan", text: "Our biggest customer is on the other line. That is a third of our sales. What do I tell them?" },
    { id: "c8", at: 452, who: "ayanda", text: "They have posted five hundred staff files online, as a taste. People are finding their own names." },
    { id: "c1", at: 2, who: "johan", text: "It's Johan. We have two factories down, and there is a ransom note on my screen. Eleven million rand by midnight. You are the chief executive. What do we do first?" },
    { id: "c2", at: 77, who: "intruder", text: "We have read your insurance policy, so please do not insult us with a small number. Midnight. After that, the files go public." },
    { id: "c3", at: 227, who: "ayanda", text: "It's Ayanda from legal. They have the records of six thousand of our own staff. I need a decision on who we tell, and I need it today." },
    { id: "c4", at: 377, who: "sam", text: "It's Sam from the Ledger. Your workers tell me they will not be paid on Friday. Would you like to comment?" },
    { id: "c5", at: 527, who: "johan", text: "The shares are down nine percent since lunch, and the board wants a name. Give me one, or give me a very good reason." },
  ],
  evidence: [
    { id: "e5", at: 150, from: "Insurer", via: "file", title: "The policy", body: "It covers recovery costs up to R15 million, if the insurer approves every supplier." },
    { id: "e6", at: 300, from: "Sales director", via: "chat", title: "Sales", body: "One customer buys a third of everything you make. The contract lets them leave after five days without deliveries." },
    { id: "e7", at: 450, from: "The attackers", via: "web", title: "The website", body: "A countdown clock, a sample of 500 files, and a promise to post 500 more every day." },
    { id: "e1", at: 0, from: "Company profile", via: "file", title: "The company", body: "Six factories, 6,000 staff, listed on the stock exchange. A full stop costs about R4 million a day." },
    { id: "e2", at: 75, from: "Finance director", via: "chat", title: "Finance", body: "R19 million in cash that you can move today. Insurance may cover a ransom, but the insurer has not picked up the phone." },
    { id: "e3", at: 225, from: "IT investigators", via: "file", title: "What was taken", body: "Names, ID numbers, bank details and medical aid records of every employee since 2017." },
    { id: "e4", at: 375, from: "Payroll manager", via: "chat", title: "Payroll", body: "The wage system is encrypted. Last month's bank file survived on a laptop that was at home, charging." },
  ],
  decisions: [
    { id: "d1", at: 0, title: "The first hour", missed: "Nobody took charge in the first hour.", options: [
      { id: "a", label: "Unplug every site. Nothing runs until we know", points: 0, effects: { ops: -18, cash: -8, trust: 8, legal: 8 }, why: "You stopped the spread, and every factory with it.", news: "All six factories were unplugged within the hour." },
      { id: "b", label: "Unplug the two infected sites and keep four running", points: 0, effects: { ops: -4, cash: -2, trust: -4, legal: -8 }, why: "You kept earning, on a bet that you had found all of it.", news: "Four factories kept running while two went dark." },
      { id: "c", label: "Keep everything running until IT is certain", points: 0, effects: { ops: -22, cash: -14, trust: -6, legal: -8 }, why: "By the time IT was certain, it had spread.", news: "The company waited for certainty and lost a third factory." },
    ]},
    { id: "d2", at: 75, title: "The ransom: R11 million by midnight", missed: "The ransom deadline passed without an answer.", options: [
      { id: "a", label: "Pay. Every day down costs more than that", points: 0, effects: { ops: 12, cash: -24, trust: -12, legal: -14 }, why: "You may get your files. You also fund them, may break sanctions rules, and have no guarantee.", news: "The company paid R11 million to criminals." },
      { id: "b", label: "Refuse, and rebuild from backups that are nine days old", points: 0, effects: { ops: -14, cash: -6, trust: 8, legal: 8 }, why: "Clean conscience, slow recovery, and nine days of orders to retype.", news: "The company refused to pay and began a long rebuild." },
      { id: "c", label: "Keep them talking while you test the backups", points: 0, effects: { ops: -6, cash: -4, trust: 0, legal: -4 }, why: "It buys time, but every hour of silence must be explained later.", news: "The company kept the gang talking while it tested its backups." },
    ]},
    { id: "d6", at: 150, title: "The insurer will pay, on one condition", missed: "The insurer never got an answer.", options: [
      { id: "a", label: "Let their people run the recovery", points: 0, effects: { ops: -8, cash: 14, trust: -2, legal: 4 }, why: "The bill shrinks. So does your say over which factory comes back first.", news: "The insurer's team took charge of the recovery." },
      { id: "b", label: "Keep your own team and pay for it yourself", points: 0, effects: { ops: 8, cash: -14, trust: 2, legal: 0 }, why: "Faster, because they know the systems. You are paying for that speed.", news: "The company kept its own team and paid its own way." },
      { id: "c", label: "Share control, and argue about the bill later", points: 0, effects: { ops: 0, cash: 2, trust: -2, legal: -8 }, why: "Everyone is in charge, so nobody is. The lawyers will enjoy it.", news: "Two teams ran one recovery." },
    ]},
    { id: "d3", at: 225, title: "6,000 staff records are in the stolen data", missed: "Staff were never told their records were stolen.", options: [
      { id: "a", label: "Tell staff and the Regulator today, with gaps in the story", points: 0, effects: { ops: -2, cash: -4, trust: 10, legal: 16 }, why: "Messy, honest and on time. You will be correcting details for weeks.", news: "Staff and the Regulator were told the same day." },
      { id: "b", label: "Tell the Regulator today, and staff on Monday with full answers", points: 0, effects: { ops: 0, cash: 0, trust: -10, legal: 6 }, why: "Legally tidier, but staff heard it from the news first.", news: "The Regulator knew before the staff did." },
      { id: "c", label: "Say nothing until the forensic report is done", points: 0, effects: { ops: 4, cash: 2, trust: -20, legal: -24 }, why: "A quiet week, followed by the worst letter of your career.", news: "The company sat on the theft of 6,000 staff records." },
    ]},
    { id: "d7", at: 300, title: "A third of your sales may walk away", missed: "The biggest customer heard nothing, and started calling your rivals.", options: [
      { id: "a", label: "Tell them everything, including what you do not know", points: 0, effects: { ops: 0, cash: -2, trust: 12, legal: -6 }, why: "They respect it. They also have it in writing.", news: "The biggest customer was told the whole truth." },
      { id: "b", label: "Promise them delivery dates that you hope to meet", points: 0, effects: { ops: 2, cash: 8, trust: -12, legal: -6 }, why: "It works until the first missed date.", news: "The company promised dates that it could not guarantee." },
      { id: "c", label: "Offer a discount to keep them", points: 0, effects: { ops: 0, cash: -12, trust: 4, legal: 0 }, why: "They stay, and next year they will ask for it again.", news: "A discount kept the biggest customer from leaving." },
    ]},
    { id: "d4", at: 375, title: "Friday's wages cannot be run", missed: "Nobody solved the wages, and people went home unpaid.", options: [
      { id: "a", label: "Pay everyone last month's amount and fix errors later", points: 0, effects: { ops: 4, cash: -12, trust: 14, legal: -2 }, why: "Some are overpaid and you will not get it all back. Nobody misses rent.", news: "Everyone was paid on Friday, right or not." },
      { id: "b", label: "Retype the wages by hand, and pay on Tuesday", points: 0, effects: { ops: -8, cash: -2, trust: -8, legal: 0 }, why: "Accurate and late. Late is what people remember.", news: "Wages arrived four days late." },
      { id: "c", label: "Pay the factory floor first and ask managers to wait", points: 0, effects: { ops: 2, cash: -6, trust: 2, legal: -4 }, why: "It protects those with the least slack, and annoys those you need tonight.", news: "Managers were asked to wait for their pay." },
    ]},
    { id: "d8", at: 450, title: "500 staff files are posted online", missed: "Staff found their own files online, with no word from the company.", options: [
      { id: "a", label: "Pay for identity protection for all 6,000 staff", points: 0, effects: { ops: 0, cash: -12, trust: 12, legal: 6 }, why: "Expensive, and the first thing today that anyone thanked you for.", news: "All 6,000 staff were given identity protection." },
      { id: "b", label: "Call the 500 first, one by one", points: 0, effects: { ops: -4, cash: -3, trust: 6, legal: 1 }, why: "It is human, and it is slow. The other 5,500 are wondering.", news: "Managers phoned the 500 staff whose files were posted." },
      { id: "c", label: "Get the page taken down, and say nothing until it is gone", points: 0, effects: { ops: 2, cash: -2, trust: -14, legal: -10 }, why: "The page goes. The screenshots do not.", news: "The company chased the website and kept quiet to its staff." },
    ]},
    { id: "d5", at: 525, title: "The board wants a name", missed: "The board was left without an answer.", options: [
      { id: "a", label: "Let the head of IT go tonight", points: 0, effects: { ops: -16, cash: -2, trust: -8, legal: -4 }, why: "The share price likes it. The one person who knows the systems has gone.", news: "The head of IT was dismissed in the middle of the recovery." },
      { id: "b", label: "Take the blame yourself and publish what went wrong", points: 0, effects: { ops: 0, cash: -6, trust: 16, legal: -8 }, why: "Trust climbs. So do the claims from people quoting your own report.", news: "The chief executive took the blame and published the findings." },
      { id: "c", label: "Say it is too early for blame, and commission an outside review", points: 0, effects: { ops: 4, cash: -6, trust: 0, legal: 8 }, why: "Sensible, and it sounds exactly like what everyone says.", news: "The company ordered an outside review." },
    ]},
  ],
};

// The attack-and-defend room keeps its rules in sim.ts. This only holds its calls.
const duel: Scenario = {
  title: "Attack and defend",
  lesson: "",
  headlines: ["", "", "", ""],
  messages: [
    { id: "h1", at: 0, who: "zanele", text: "It's Zanele from IT. Somebody is on our network tonight, and they want the customer database. Read the logs, work out which sign-ins are wrong, and throw them out." },
    { id: "h2", at: 0, who: "intruder", text: "Half your customer list is already on my machine. Take your time. I certainly am." },
    { id: "r1", at: 0, who: "kit", text: "It's Kit. The client has hired us to break in, with a signed contract, before somebody else does. Get the customer database out, and try not to get caught." },
    { id: "r2", at: 0, who: "kit", text: "You're on the database, but it sits in a locked vault. Somebody always writes the code down. Find it." },
  ],
  evidence: [],
  decisions: [],
};

// Zero to root keeps its rules in box.ts. This only holds its calls.
const box: Scenario = {
  title: "Zero to root",
  lesson: "",
  headlines: ["", "", "", ""],
  messages: [
    { id: "x1", at: 0, who: "kit", text: "It's Kit. This one is yours from the very beginning. No address, no domain, no way in. Read the brief, then build it all yourself." },
    { id: "x2", at: 0, who: "kit", text: "You have a foothold. Look around before you touch anything. The best things are hidden." },
    { id: "x3", at: 0, who: "kit", text: "Root. Lovely work. Now find the crown, stay inside the letter, and clean up after yourself." },
  ],
  evidence: [],
  decisions: [],
};

export const scenarios = { duel, box, leak, boss, board };
export type ScenarioId = keyof typeof scenarios;

// No choice in the boardroom is free, so the score leans on the weakest meter.
export function boardScore(start: Meters, effects: Meters[]) {
  const meters = { ...start };
  for (const e of effects) for (const k of Object.keys(meters) as (keyof Meters)[]) {
    meters[k] = Math.max(0, Math.min(100, meters[k] + e[k]));
  }
  const all = Object.values(meters);
  return { meters, score: Math.round((Math.min(...all) + all.reduce((a, b) => a + b, 0) / 4) / 2) };
}
