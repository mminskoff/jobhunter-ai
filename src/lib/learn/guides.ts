/* Short guides in our own words, checked against a free source that's named at the end of each. */
export interface Guide {
  slug: string;
  title: string;
  topic: "Interviewing" | "Resume" | "Networking";
  intro: string;
  parts: { heading: string; text?: string; list?: string[] }[];
  source: { title: string; by: string; url: string };
  todo: { text: string; label: string; href: string };
}
export const GUIDES_CHECKED = "December 2026";

export const GUIDES: Guide[] = [
  {
    slug: "tell-a-good-story", title: "Tell a good story in an interview", topic: "Interviewing",
    intro: "When someone says “Tell me about a time…”, they want one real story. STAR is a simple way to keep it clear: Situation, Task, Action, Result.",
    parts: [
      { heading: "The four parts", list: [
        "Situation: where you were and what was going on. Two or three sentences is plenty.",
        "Task: what you needed to get done.",
        "Action: what you did, step by step. This is most of your answer.",
        "Result: what changed because of it, and what you learned.",
      ] },
      { heading: "Say “I” for your part", text: "It’s good to give your team credit. But they’re hiring you, so be clear about what you did yourself. “We redesigned the form, and I ran the tests” works well." },
      { heading: "Use a real result", text: "A number helps if you have one. If you don’t, say what was different after: fewer questions, a calmer launch, a customer who stayed. Never make up a number. A follow-up question will find it." },
      { heading: "Get a few stories ready", text: "Four or five good stories can answer most questions. Try one each about a hard problem, a disagreement, a mistake, and something you’re proud of. Write down a few words for each one, not a script." },
    ],
    source: { title: "Using the STAR method for your next behavioral interview", by: "MIT Career Advising & Professional Development", url: "https://capd.mit.edu/resources/the-star-method-for-behavioral-interviews" },
    todo: { text: "Open a job you like and choose Practice interview. Bounce asks the questions, and you can try each answer again.", label: "Pick a job", href: "/jobs?minScore=60" },
  },
  {
    slug: "why-did-you-leave", title: "Answer “Why did you leave?”", topic: "Interviewing",
    intro: "This one can sting, especially after a layoff. A short, calm answer is enough, and then you can move on to what’s next.",
    parts: [
      { heading: "If you were laid off", text: "Say so. A layoff is a business decision, and interviewers know that. One or two sentences is enough. You don’t need to explain the company’s choices or defend yourself." },
      { heading: "Three short steps", list: [
        "What happened, in one sentence: “My team was cut in a round of layoffs.”",
        "What you’ve done since, if there’s something true to say: a class, some freelance work, time with family.",
        "Why this job: “Now I’m looking for a team where I can do more of this.”",
      ] },
      { heading: "If you quit or were let go", text: "Keep it true and short. Say what you wanted more of, or what you learned, and stop there. You don’t have to share private details." },
      { heading: "What to leave out", text: "Skip blaming your old boss or company, even if they earned it. The interviewer only hears one side and may wonder about you. If you feel it coming, take a breath and go to the last step." },
    ],
    source: { title: "How to Talk About a Layoff in an Interview (with Examples!)", by: "University of Denver Career & Professional Development", url: "https://career.du.edu/blog/2025/05/20/how-to-talk-about-a-layoff-in-an-interview-with-examples/" },
    todo: { text: "Say your answer out loud. Open a job, choose Practice interview, then One question at a time, and pick “Why did you leave your last job?”", label: "Pick a job", href: "/jobs?minScore=60" },
  },
  {
    slug: "questions-to-ask", title: "Questions to ask them", topic: "Interviewing",
    intro: "Most interviews end with “Do you have any questions for me?” Have a few ready. There are often only about five minutes, so start with the one you care about most.",
    parts: [
      { heading: "About the work", list: [
        "What would you want me to get done in the first six months?",
        "Is this a new job, or am I taking over from someone?",
        "What do people who do well here have in common?",
      ] },
      { heading: "About the team", list: [
        "Who would I work with most?",
        "What do you like best about working here?",
        "How does the team decide what to do next?",
      ] },
      { heading: "Before you go", list: [
        "What are the next steps, and when should I expect to hear back?",
      ] },
      { heading: "Two tips", text: "Don’t ask what you could find on their website. And listen to the answers: you’re choosing them too. If two people tell you very different things about the job, that’s worth asking about." },
    ],
    source: { title: "Questions during an interview", by: "University of Washington Bothell Career Services", url: "https://www.uwb.edu/career-services/resources/interviews/questions-during-the-interview" },
    todo: { text: "Write your three questions in the notes for your next interview, so they’re there when you need them.", label: "Open Applications", href: "/applications" },
  },
  {
    slug: "what-a-recruiter-looks-for", title: "What a recruiter looks for first", topic: "Resume",
    intro: "MIT’s career office says recruiters usually spend six to ten seconds on a first look. That isn’t a judgment of you. It just means the top of the page matters most.",
    parts: [
      { heading: "Make the first look easy", list: [
        "Your name and how to reach you go at the top.",
        "Your newest job comes first.",
        "One page is good. Two is fine if you have a lot of experience that fits.",
        "Keep the layout plain: no tables, columns or pictures, so software can read it too.",
      ] },
      { heading: "Start each line with what you did", text: "Begin with a strong word like led, built, fixed or taught. Then say what changed. “Rebuilt the sign-up form, and support questions dropped by half” says more than “Responsible for forms”. Use numbers only when they’re true." },
      { heading: "Match the posting, honestly", text: "Read the first few lines of the posting. If you’ve done those things, use the same words for them and move them up. If you haven’t, leave them out." },
    ],
    source: { title: "Career toolkit: Crafting an effective resume", by: "MIT Career Advising & Professional Development", url: "https://capd.mit.edu/resources/career-toolkit-crafting-an-effective-resume/" },
    todo: { text: "Read the lines from your resume and fix any that don’t say what you did.", label: "Check your lines", href: "/profile#resume" },
  },
  {
    slug: "ask-for-help", title: "How to ask someone for help", topic: "Networking",
    intro: "Asking feels awkward, but most people like being asked about their work. Ask for a short chat and some advice, not for a job.",
    parts: [
      { heading: "What to put in the message", list: [
        "Who you are, and how you know them or found them.",
        "Why them: something real about their work or company.",
        "One small ask: “Could we talk for 20 minutes?”",
        "An easy way out: “No problem if now isn’t a good time.”",
      ] },
      { heading: "An example", text: "“Hi Priya, we worked together on the billing team. I was laid off last month and I’m looking at design jobs in health care. You know that world well. Could we talk for 20 minutes in the next week or two? No problem if now isn’t a good time.”" },
      { heading: "When you talk", text: "Come with three or four questions, and stick to the time you asked for. A good last question is “Who else should I talk to?”" },
      { heading: "After", text: "Say thank you within a day. If they gave you a tip and it helped, tell them later. If they don’t answer, one gentle reminder after a week is fine. Then try someone else." },
    ],
    source: { title: "Conducting Informational Interviews", by: "MIT Career Advising & Professional Development", url: "https://capd.mit.edu/resources/conducting-informational-interviews/" },
    todo: { text: "Pick one person you already know, and write to them today.", label: "Open Contacts", href: "/contacts" },
  },
];

export const guideBySlug = (slug: string) => GUIDES.find((g) => g.slug === slug);
const words = (g: Guide) => [g.intro, ...g.parts.flatMap((p) => [p.heading, p.text ?? "", ...(p.list ?? [])]), g.todo.text].join(" ").split(/\s+/).filter(Boolean).length;
/** At 200 words a minute, rounded up. */
export const readMinutes = (g: Guide) => Math.ceil(words(g) / 200);
