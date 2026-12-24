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
  // Written by us when the fields were split up, on the same topics as the researched ones.
  product: [
    q("persuade", "Tell me about a time you got a team to agree on what to build, or what to leave out.", "Bringing people along"),
    q("deadline", "Tell me about a project that was going to miss its date. What did you do?", "Staying calm when plans change"),
    q("unclear", "Tell me about a time you had to choose what came first without enough information.", "Judgment when things are unclear"),
  ],
  data: [
    q("problem", "Tell me about a time the numbers didn't look right. How did you find out why?", "Working through a problem step by step"),
    q("explain", "Tell me about a time you explained a finding to someone who isn't a data person.", "Making things clear"),
    q("change", "Tell me about a time your work changed a decision.", "That your work made a difference"),
  ],
  it: [
    q("problem", "Tell me about an outage or a tricky problem you tracked down.", "Clear thinking under pressure"),
    q("upset", "Tell me about a time you helped a frustrated person with their computer or account.", "Patience and care"),
    q("safety", "Tell me about a security risk you spotted. What did you do about it?", "That people can trust you"),
  ],
  marketing: [
    q("mistake", "Tell me about a campaign or piece of work that fell flat. What did you change?", "Learning from what went wrong"),
    q("problem", "Tell me about a time you worked out what an audience really cared about.", "Understanding people"),
    q("feedback", "Tell me about a time someone wanted big changes to your work. What did you do?", "Taking feedback well"),
  ],
  sales: [
    q("persuade", "Tell me about a deal that was hard to win. How did you do it?", "Listening, then helping"),
    q("mistake", "Tell me about a sale or client you lost. What did you learn?", "Learning from what went wrong"),
    q("upset", "Tell me about a time you saved a client who was ready to leave.", "Building trust"),
  ],
  finance: [
    q("problem", "Tell me about an error you caught in the numbers. How did you handle it?", "Care with details"),
    q("deadline", "Tell me about a month end or deadline that was very tight. How did you get through it?", "How you work under pressure"),
    q("boss", "Tell me about a time someone wanted you to do something that wasn't by the book.", "That people can trust you"),
  ],
  hr: [
    q("upset", "Tell me about a hard conversation you had with an employee.", "Honesty with kindness"),
    q("safety", "Tell me about a time you had to keep something private at work.", "That people can trust you"),
    q("persuade", "Tell me about a time you and a hiring manager wanted different people.", "Handling disagreement"),
  ],
  legal: [
    q("problem", "Tell me about a detail you caught that others had missed.", "Care with details"),
    q("priorities", "Tell me about a time several cases or requests were due at once.", "Good judgment about what matters"),
    q("explain", "Tell me about a time you explained a rule or contract in plain words.", "Making things clear"),
  ],
  social: [
    q("upset", "Tell me about a time you helped someone in a crisis.", "Staying calm and kind"),
    q("boss", "Tell me about a time you had to set a limit with someone you were helping.", "Healthy boundaries"),
    q("persuade", "Tell me about a time you got someone a service that was hard to get.", "Standing up for people"),
  ],
  construction: [
    q("safety", "Tell me about a time you stopped work, or spoke up, because something wasn't safe.", "Putting safety first"),
    q("change", "Tell me about a time weather, materials or plans changed on you. What did you do?", "Staying calm when plans change"),
    q("coworker", "Tell me about a time two crews got in each other's way. How was it sorted out?", "Working well with others"),
  ],
  manufacturing: [
    q("problem", "Tell me about a time you noticed a part or product wasn't right.", "Care with quality"),
    q("safety", "Tell me about a time you had to choose between going faster and doing it safely.", "Safety before speed"),
    q("initiative", "Tell me about a way you made a job on the line easier or faster.", "Acting when you see a need"),
  ],
  engineering: [
    q("problem", "Tell me about a design or part that failed. How did you find the cause?", "Working through a problem step by step"),
    q("priorities", "Tell me about a time you had to balance cost, time and quality.", "Good judgment about what matters"),
    q("coworker", "Tell me about a time the people building your design disagreed with it.", "Handling disagreement"),
  ],
  beauty: [
    q("upset", "Tell me about a client who wasn't happy with the result. What did you do?", "Staying kind under pressure"),
    q("explain", "Tell me about a time a client wanted something that wouldn't work for them.", "Honest advice"),
    q("extra", "Tell me about how you turned a first visit into a regular client.", "Building trust"),
  ],
  services: [
    q("safety", "Tell me about a time you noticed something wrong on a site. What did you do?", "That people can trust you"),
    q("upset", "Tell me about a time you calmed someone down.", "Staying calm and kind"),
    q("priorities", "Tell me about a shift with too much to do. How did you get through it?", "Good judgment about what matters"),
  ],
};
