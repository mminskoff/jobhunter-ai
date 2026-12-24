/* The baseline questions, in our own words. From reading 32 public sources in December 2026: mostly career guides, plus
   candidate lists and employer pages. `common` is in order of how many of those sources mention the topic. That isn't how
   often employers ask it, so the app never says it is. */
export interface BankQuestion { theme: string; text: string; shows: string }
const q = (theme: string, text: string, shows: string): BankQuestion => ({ theme, text, shows });

export const COMMON: BankQuestion[] = [
  q("coworker", "Tell me about a time you and a coworker didn't agree. What did you do?", "Staying calm and fixing a working relationship"),
  q("team", "Tell me about something you got done as part of a team. What was your part?", "Doing your share, and knowing what you did yourself"),
  q("deadline", "Tell me about a time you had very little time to finish something important.", "How you work under pressure"),
  q("problem", "Tell me about a hard problem you solved at work. How did you work it out?", "How you think, step by step"),
  q("upset", "Tell me about a time you helped someone who was upset or hard to deal with.", "Patience and care"),
  q("mistake", "Tell me about a mistake you made at work. What happened next?", "Honesty, and learning from it"),
  q("priorities", "Tell me about a day when everything needed doing at once. How did you choose what came first?", "Good judgment about what matters"),
  q("safety", "Tell me about a time you saw something unsafe, unfair or against the rules. What did you do?", "That people can trust you"),
  q("change", "Tell me about a big change at work. How did you handle it?", "That you can adjust"),
  q("initiative", "Tell me about something you made better without being asked.", "Acting when you see a need"),
  q("feedback", "Tell me about feedback that was hard to hear. What did you do with it?", "That you can grow"),
  q("extra", "Tell me about a time you did more than your job asked, to help someone.", "Effort and care"),
  q("learning", "Tell me about a time you had to learn something new quickly.", "That you can pick up a new job"),
  q("leading", "Tell me about a time you led people, even if you weren't the boss.", "That people will follow you"),
  q("boss", "Tell me about a time you pushed back because you thought your boss was making the wrong call.", "Speaking up with respect"),
];

/** Three for each field, by its id in src/lib/profiles/industries.ts. */
export const BY_FIELD: Record<string, BankQuestion[]> = {
  automotive: [
    q("problem", "Tell me about a car problem that was very hard to track down. How did you find it?", "Working through a problem step by step"),
    q("explain", "Tell me about a time you explained a repair to a customer who knew little about cars.", "Making things clear"),
    q("coworker", "Tell me about a time you and another tech disagreed on how to fix something.", "Handling disagreement"),
  ],
  trades: [
    q("safety", "Tell me about a safety problem you ran into on a job. What did you do about it?", "Putting safety first"),
    q("mistake", "Tell me about a mistake you made on a job and how you put it right.", "Owning your work"),
    q("learning", "Tell me about a time you had to pick up a new skill quickly.", "Learning on the job"),
  ],
  tech: [
    q("unclear", "Tell me about a time you had to decide without having all the facts.", "Judgment when things are unclear"),
    q("leading", "Tell me about a time you got another team to help when you had no power over them.", "Bringing people along"),
    q("mistake", "Tell me about a project that failed or ran late. What did you change afterward?", "Learning from what went wrong"),
  ],
  design: [
    q("boss", "Tell me about a time you pushed back on a decision to protect the people using the product.", "Standing up for the people you design for"),
    q("mistake", "Tell me about a design that didn't work when people tried it. What did you learn?", "Learning from what went wrong"),
    q("coworker", "Tell me about a time you and a product manager wanted different things. How did it end?", "Handling disagreement"),
  ],
  healthcare: [
    q("upset", "Tell me about a hard or demanding patient. How did you handle it?", "Patience and care"),
    q("problem", "Tell me about a time you had to make a fast decision about someone's care.", "Clear thinking under pressure"),
    q("coworker", "Tell me about a time you and a colleague disagreed about how to care for a patient.", "Handling disagreement"),
  ],
  hospitality: [
    q("upset", "Tell me about an angry or unhappy guest. What did you say and do?", "Staying kind under pressure"),
    q("extra", "Tell me about a time you did something extra to make a guest's day.", "Care for guests"),
    q("safety", "Tell me about a time you had to follow a rule even though it was a pain.", "That people can trust you"),
  ],
  logistics: [
    q("safety", "Tell me about a hard safety decision you made on the job.", "Putting safety first"),
    q("problem", "Tell me about a time a breakdown or bad weather upset your plan. What did you do?", "Staying calm when plans change"),
    q("deadline", "Tell me about a tight delivery time. How did you stay safe and inside the rules?", "Safety before speed"),
  ],
  retail: [
    q("upset", "Tell me about a difficult customer. How did it end?", "Patience and care"),
    q("persuade", "Tell me about a time you helped an unsure customer decide.", "Listening, then helping"),
    q("team", "Tell me about a time you worked with your team to hit a goal.", "Doing your share"),
  ],
  office: [
    q("safety", "Tell me about a time you had to keep private information safe.", "That people can trust you"),
    q("priorities", "Tell me about a time several people needed you at once. How did you choose?", "Good judgment about what matters"),
    q("mistake", "Tell me about a mistake you made at work. How did you fix it?", "Owning your work"),
  ],
  education: [
    q("upset", "Tell me about a student whose behavior was hard to manage. What did you do?", "Patience and care"),
    q("change", "Tell me about a time you changed a lesson to fit a student's needs.", "Adjusting to people"),
    q("persuade", "Tell me about a time you got a parent or guardian involved in their child's learning.", "Bringing people along"),
  ],
};
