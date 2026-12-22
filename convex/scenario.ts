// The whole drill lives on the server, so answers never reach the browser early.
// Company, people and data are fictional.
export const DURATION_MS = 6 * 60 * 1000;

export const characters = {
  customer: { name: "Naledi", role: "your customer" },
  journalist: { name: "Sam", role: "a journalist" },
} as const;

export type CharacterId = keyof typeof characters;

export const messages: { id: string; at: number; who: CharacterId; text: string }[] = [
  { id: "m1", at: 8, who: "customer", text: "I just got an email quoting my home address and my last order. It was not from you. What is going on?" },
  { id: "m2", at: 130, who: "journalist", text: "I have a sample of your customer file. I publish this afternoon. Did you know, and have you told anyone?" },
  { id: "m3", at: 195, who: "customer", text: "People online are saying our details are out. Why have I not heard it from you?" },
];
export const evidence = [
  { id: "e1", at: 0, title: "Alert: large export", body: "02:14. The courier company that handles your deliveries (your operator) logged an export of 18,400 customer records from an account nobody recognises." },
  { id: "e2", at: 60, title: "Courier's email", body: "The courier writes: 'We think it may be nothing. We will confirm after our investigation in two or three weeks.'" },
  { id: "e3", at: 120, title: "What was in the file", body: "Names, email addresses, phone numbers, home addresses and order history. No payment card numbers." },
  { id: "e4", at: 180, title: "IT update", body: "A second unknown account has just tried to sign in. Server logs are set to overwrite in 24 hours." },
];

export const decisions = [
  { id: "d1", at: 0, missed: "Nobody acted on the open account.", title: "First move", options: [
    { id: "a", label: "Disable the account and save copies of the logs", points: 25, why: "Contains the leak and keeps the evidence.", news: "Staff shut the intruder's account within minutes and kept the logs." },
    { id: "b", label: "Wipe and rebuild the server now", points: 0, why: "Destroys the evidence needed to work out who was affected.", news: "The server was wiped, and with it the record of whose details were taken." },
    { id: "c", label: "Watch quietly to identify the intruder", points: 5, why: "The data keeps flowing while you watch.", news: "The intruder's account was left open while the company watched." },
  ]},
  { id: "d2", at: 60, missed: "The courier was never pressed for facts.", title: "The courier wants weeks", options: [
    { id: "a", label: "Wait for their final report", points: 0, why: "Under POPIA you do not wait for a finished investigation.", news: "The company waited weeks for its courier to finish investigating." },
    { id: "b", label: "Require everything they know now, in writing", points: 25, why: "An operator must tell the responsible party immediately.", news: "It demanded written facts from its courier the same day." },
    { id: "c", label: "Treat it as the courier's problem", points: 0, why: "You remain the responsible party for your customers' data.", news: "It said the matter was the courier's problem." },
  ]},
  { id: "d3", at: 120, missed: "No decision was made about telling the Regulator.", title: "Tell the Information Regulator?", options: [
    { id: "a", label: "No, there are no card numbers", points: 0, why: "Reporting is mandatory whatever the level of risk.", news: "No report went to the Information Regulator." },
    { id: "b", label: "Yes, after the investigation ends", points: 5, why: "Report as soon as you are reasonably sure, then update.", news: "The Information Regulator heard only after the investigation closed." },
    { id: "c", label: "Yes, now, on the eServices Portal, and update later", points: 25, why: "Prompt report through the official portal, with updates to follow.", news: "A report reached the Information Regulator the same day." },
  ]},
  { id: "d4", at: 180, missed: "No decision was made about telling customers.", title: "Tell your customers?", options: [
    { id: "a", label: "Write to them: what happened, what you are doing, what they should do", points: 25, why: "Covers what people need to protect themselves.", news: "Customers were told what was taken and how to protect themselves." },
    { id: "b", label: "Post a short note saying security is important to you", points: 5, why: "Gives nobody anything they can act on.", news: "Customers got a short note saying security was important to the company." },
    { id: "c", label: "Stay silent unless someone complains", points: 0, why: "Affected people must be notified.", news: "Customers were not told at all." },
  ]},
];
