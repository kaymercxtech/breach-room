// The whole drill lives on the server, so answers never reach the browser early.
// Company, people and data are fictional.
export const DURATION_MS = 6 * 60 * 1000;

export const characters = {
  customer: { name: "Naledi, a customer", voice: "Alice",
    portrait: "Photorealistic head-and-shoulders portrait of a fictional woman in her thirties at home, worried and annoyed, facing the camera, plain background" },
  journalist: { name: "Sam, a journalist", voice: "Daniel",
    portrait: "Photorealistic head-and-shoulders portrait of a fictional male reporter in his forties in a newsroom, serious, facing the camera, soft background" },
} as const;

export type CharacterId = keyof typeof characters;

export const messages: { id: string; at: number; who: CharacterId; text: string }[] = [
  { id: "m1", at: 20, who: "customer", text: "I just got an email quoting my home address and my last order. It was not from you. What is going on?" },
  { id: "m2", at: 150, who: "journalist", text: "I have a sample of your customer file. I publish this afternoon. Did you know, and have you told anyone?" },
  { id: "m3", at: 270, who: "customer", text: "I had to read about this online. Why did I not hear it from you first?" },
];

export const evidence = [
  { id: "e1", at: 0, title: "Alert: large export", body: "02:14. The courier company that handles your deliveries (your operator) logged an export of 18,400 customer records from an account nobody recognises." },
  { id: "e2", at: 60, title: "Courier's email", body: "The courier writes: 'We think it may be nothing. We will confirm after our investigation in two or three weeks.'" },
  { id: "e3", at: 120, title: "What was in the file", body: "Names, email addresses, phone numbers, home addresses and order history. No payment card numbers." },
  { id: "e4", at: 210, title: "IT update", body: "The unknown account is still active. Server logs are set to overwrite in 24 hours." },
];

export const decisions = [
  { id: "d1", at: 0, title: "First move", options: [
    { id: "a", label: "Disable the account and save copies of the logs", points: 25, why: "Contains the leak and keeps the evidence." },
    { id: "b", label: "Wipe and rebuild the server now", points: 0, why: "Destroys the evidence needed to work out who was affected." },
    { id: "c", label: "Watch quietly to identify the intruder", points: 5, why: "The data keeps flowing while you watch." },
  ]},
  { id: "d2", at: 60, title: "The courier wants weeks", options: [
    { id: "a", label: "Wait for their final report", points: 0, why: "Under POPIA you do not wait for a finished investigation." },
    { id: "b", label: "Require everything they know now, in writing", points: 25, why: "An operator must tell the responsible party immediately." },
    { id: "c", label: "Treat it as the courier's problem", points: 0, why: "You remain the responsible party for your customers' data." },
  ]},
  { id: "d3", at: 120, title: "Tell the Information Regulator?", options: [
    { id: "a", label: "No, there are no card numbers", points: 0, why: "Reporting is mandatory whatever the level of risk." },
    { id: "b", label: "Yes, after the investigation ends", points: 5, why: "Report as soon as you are reasonably sure, then update." },
    { id: "c", label: "Yes, now, on the eServices Portal, and update later", points: 25, why: "Prompt report through the official portal, with updates to follow." },
  ]},
  { id: "d4", at: 180, title: "Tell your customers?", options: [
    { id: "a", label: "Write to them: what happened, what you are doing, what they should do", points: 25, why: "Covers what people need to protect themselves." },
    { id: "b", label: "Post a short note saying security is important to you", points: 5, why: "Gives nobody anything they can act on." },
    { id: "c", label: "Stay silent unless someone complains", points: 0, why: "Affected people must be notified." },
  ]},
];
