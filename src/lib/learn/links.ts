/* Classes and articles from other sites. Each was opened and read in December 2026. */
export interface OutsideLink { title: string; about: string; url: string }

const CLAUDE_101: OutsideLink = { title: "Claude 101", about: "Free class · Claude Academy · 11 lessons", url: "https://academy.claude.com/courses/claude-101" };

export const UX_AND_AI: OutsideLink[] = [
  CLAUDE_101,
  { title: "AI Fluency for creative work", about: "Free class · Claude Academy · 9 lessons", url: "https://academy.claude.com/courses/ai-fluency-for-creative-work" },
  { title: "Design Patterns For AI Interfaces", about: "Article · Smashing Magazine · 7 min read", url: "https://www.smashingmagazine.com/2025/07/design-patterns-ai-interfaces/" },
  { title: "When Words Cannot Describe: Designing For AI Beyond Conversational Interfaces", about: "Article · Smashing Magazine · 24 min read", url: "https://www.smashingmagazine.com/2024/02/designing-ai-beyond-conversational-interfaces/" },
];
export const FIGMA: OutsideLink[] = [
  { title: "Explore Figma Make", about: "Article · Figma Learn", url: "https://help.figma.com/hc/articles/31304412302231" },
  { title: "8 Essential Tips for Using Figma Make", about: "Article · Figma Blog", url: "https://www.figma.com/blog/8-ways-to-build-with-figma-make/" },
  { title: "Guide to variables in Figma", about: "Article · Figma Learn", url: "https://help.figma.com/hc/articles/15339657135383" },
];
/** For everyone who isn't looking for design jobs. */
export const AI_CLASSES: OutsideLink[] = [
  CLAUDE_101,
  { title: "AI Fluency: Framework and foundations", about: "Free class · Claude Academy · 15 lessons", url: "https://academy.claude.com/courses/ai-fluency-framework-foundations" },
];
