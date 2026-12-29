/* Skills with a free lesson worth sending someone to. A skill is only here if postings name it clearly, so the counts can be trusted.
   Every lesson link was opened and read in December 2026. */
import type { PracticeQuestion } from "../practice/star";

export interface LearnSkill {
  id: string;
  name: string;
  /** How a posting asks for it. Stricter than `resume`, so "excel in a team" isn't Excel. */
  asks: RegExp;
  /** How a resume mentions it. Looser, so nobody is told to learn something they already wrote down. */
  resume: RegExp;
  lesson: { title: string; source: string; url: string };
  questions: { text: string; shows: string }[];
}

const AI_ON_RESUME = /\b(AI|A\.I\.|LLMs?|GPT|ChatGPT|Claude|Copilot|agentic|machine learning)\b/i;

export const LEARN_SKILLS: LearnSkill[] = [
  {
    id: "css", name: "CSS", asks: /\bCSS3?\b/i, resume: /\b(CSS3?|Sass|SCSS|Tailwind)\b/i,
    lesson: { title: "Learn CSS", source: "Google’s web.dev", url: "https://web.dev/learn/css/welcome" },
    questions: [
      { text: "Tell me about a time you used CSS, or worked closely with someone who did.", shows: "What you've really done with it" },
      { text: "Describe a time a design looked different once it was built. How did you work out why?", shows: "How you solve layout problems" },
    ],
  },
  {
    id: "html", name: "HTML", asks: /\bHTML5?\b/i, resume: /\bHTML5?\b/i,
    lesson: { title: "Learn HTML", source: "Google’s web.dev", url: "https://web.dev/learn/html" },
    questions: [
      { text: "Tell me about a time you worked on a web page's HTML, or handed work to someone who did.", shows: "What you've really done with it" },
      { text: "Describe a time you had to explain how a page should be organized.", shows: "Clear structure" },
    ],
  },
  {
    id: "javascript", name: "JavaScript", asks: /\bJavaScript\b/i, resume: /\b(JavaScript|TypeScript|Node\.?js|React\.?js)\b/i,
    lesson: { title: "Learn JavaScript", source: "Google’s web.dev", url: "https://web.dev/learn/javascript" },
    questions: [
      { text: "Tell me about a time you built or changed something with JavaScript, or worked closely with someone who did.", shows: "What you've really done with it" },
      { text: "Describe a time something on a page didn't work. How did you find the cause?", shows: "How you solve problems" },
    ],
  },
  {
    // "react to change" isn't the tool, so the capital letter counts.
    id: "react", name: "React", asks: /\bReact(\.js|JS)?\b(?!\s+(to|quickly|with|when)\b)/, resume: /\bReact(\.js|JS)?\b(?!\s+(to|quickly)\b)/,
    lesson: { title: "Quick Start", source: "React", url: "https://react.dev/learn" },
    questions: [
      { text: "Tell me about a time you built something with React, or worked closely with people who did.", shows: "What you've really done with it" },
      { text: "Describe a time you turned one screen into parts a team could use again.", shows: "Thinking in components" },
    ],
  },
  {
    id: "accessibility", name: "Web accessibility",
    // Leaves out postings that only offer help with the application itself.
    asks: /\bWCAG\b|\ba11y\b|\b(web|digital) accessibility\b|\baccessibility (standards|guidelines|best practices|compliance|testing|audits?|requirements|principles)\b|\baccessible (design|interfaces|products|experiences|components)\b|\b(knowledge|understanding|experience|expertise)\b[^.\n]{0,40}\baccessibility\b/i,
    resume: /\b(WCAG|a11y|accessib(le|ility)|Section 508)\b/i,
    lesson: { title: "Learn Accessibility", source: "Google’s web.dev", url: "https://web.dev/learn/accessibility" },
    questions: [
      { text: "Tell me about a time you made something easier for more people to use.", shows: "Care for every person using it" },
      { text: "Describe a time you had to make the case for accessibility, or wish you had.", shows: "Speaking up for people" },
    ],
  },
  {
    id: "ab-testing", name: "A/B testing", asks: /\bA\/B[ -]?test(s|ing|ed)?\b|\bA\/B experiments?\b|\bsplit[ -]test(s|ing)\b/i, resume: /\bA\/B\b|\bsplit[ -]test|\bexperimentation\b|\bmultivariate\b/i,
    lesson: { title: "A/B Testing 101", source: "Nielsen Norman Group", url: "https://www.nngroup.com/articles/ab-testing/" },
    questions: [
      { text: "Tell me about a time you compared two versions of something to see which worked better.", shows: "Testing an idea fairly" },
      { text: "Describe a time the results weren't what you expected. What did you do?", shows: "Going by what you find" },
    ],
  },
  {
    id: "ai-design", name: "Designing for AI",
    asks: /\bagentic\b|\bhuman[- ]AI\b|\bdesign(ing)? (for|with) AI\b|\b(AI|LLM|conversational)([- ](powered|driven|native|enabled|based|first))? (products?|experiences?|features?|interfaces?|interactions?|UX)\b/i,
    resume: AI_ON_RESUME,
    lesson: { title: "People + AI Guidebook", source: "Google", url: "https://pair.withgoogle.com/guidebook" },
    questions: [
      { text: "Tell me about a time you worked on something that could give a wrong answer. How did you help people trust it, or question it?", shows: "Designing for mistakes" },
      { text: "Describe a time you decided a new technology was, or wasn't, the right fix.", shows: "Good judgment" },
    ],
  },
  {
    id: "ai-tools", name: "Working with AI tools", asks: /\bgenerative AI\b|\bGenAI\b|\bAI tools?\b|\bprompt (engineering|design|writing)\b|\bChatGPT\b/i, resume: AI_ON_RESUME,
    lesson: { title: "AI Fluency: Framework and foundations", source: "Anthropic’s Claude Academy", url: "https://academy.claude.com/courses/ai-fluency-framework-foundations" },
    questions: [
      { text: "Tell me about a time you used an AI tool for real work, or chose not to.", shows: "Careful use" },
      { text: "Describe a time you caught a mistake before it went out.", shows: "Checking the work" },
    ],
  },
  {
    id: "design-tokens", name: "Design tokens", asks: /\bdesign tokens?\b|\btokenization of (the )?design\b/i, resume: /\btokens?\b|\bFigma variables\b/i,
    lesson: { title: "Guide to variables in Figma", source: "Figma", url: "https://help.figma.com/hc/articles/15339657135383" },
    questions: [
      { text: "Tell me about a time you kept colors, type or spacing the same across many screens.", shows: "Consistent work" },
      { text: "Describe a time designers and engineers used different names for the same thing.", shows: "Getting people on the same page" },
    ],
  },
  {
    id: "design-systems", name: "Design systems", asks: /\bdesign systems?\b/i, resume: /\bdesign (systems?|language)\b|\bcomponent librar(y|ies)\b|\bpattern librar(y|ies)\b/i,
    lesson: { title: "Introduction to design systems", source: "Figma", url: "https://help.figma.com/hc/en-us/articles/14552901442839" },
    questions: [
      { text: "Tell me about a time you made something other people could use again.", shows: "Building for a team" },
      { text: "Describe a time you got people to agree on one way of doing things.", shows: "Bringing people along" },
    ],
  },
  {
    id: "figma", name: "Figma", asks: /\bFigma\b/i, resume: /\bFigma\b/i,
    lesson: { title: "Figma Design for beginners", source: "Figma", url: "https://help.figma.com/hc/en-us/articles/30848209492887" },
    questions: [
      { text: "Tell me about a time you had to move your work into a new design tool.", shows: "Picking up tools" },
      { text: "Describe a time you handed a design to someone else to build.", shows: "Clear handoffs" },
    ],
  },
  {
    id: "sql", name: "SQL", asks: /\bSQL\b/, resume: /\b(\w*SQL|Snowflake|BigQuery)\b/i,
    lesson: { title: "Introduction to SQL", source: "SQLBolt", url: "https://sqlbolt.com/" },
    questions: [
      { text: "Tell me about a time you needed an answer from data. How did you get it?", shows: "Finding answers" },
      { text: "Describe a time the numbers didn't look right.", shows: "Checking the data" },
    ],
  },
  {
    id: "python", name: "Python", asks: /\bPython\b/, resume: /\bPython\b/i,
    lesson: { title: "The Python Tutorial", source: "Python", url: "https://docs.python.org/3/tutorial/index.html" },
    questions: [
      { text: "Tell me about a time you used Python, or another tool, to save yourself repeated work.", shows: "Making work easier" },
      { text: "Describe a time you had to understand something technical that someone else made.", shows: "Working things out" },
    ],
  },
  {
    // "Excel in a fast-paced team" isn't the program.
    id: "excel", name: "Excel", asks: /\b(Microsoft|MS) (Office )?Excel\b|\bExcel\b(?!\s+(in|at|as|with|when|within|under|on|by|working)\b)/, resume: /\b(Excel|spreadsheets?|Google Sheets)\b/i,
    lesson: { title: "Excel: Foundations", source: "LearnFree", url: "https://www.learnfree.org/series/excel-foundations" },
    questions: [
      { text: "Tell me about a time you used a spreadsheet to keep something on track.", shows: "Staying organized" },
      { text: "Describe a time you found a mistake in a list or a spreadsheet.", shows: "Attention to detail" },
    ],
  },
];

export const skillById = (id: string) => LEARN_SKILLS.find((s) => s.id === id);

/** Three questions on one skill. The last one is fair to someone who only just started. */
export const skillQuestions = (s: LearnSkill): PracticeQuestion[] => [
  ...s.questions,
  { text: `This job asks for ${s.name}. Tell me about a time you learned something new for work, and how you're learning this.`, shows: "Being honest about what's new to you" },
].map((q) => ({ ...q, from: "skill" }));
