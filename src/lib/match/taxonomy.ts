/** Skill and domain concepts used for deterministic JD analysis, matching and tailoring relevance. */

export interface Concept {
  id: string;
  label: string;
  patterns: RegExp[];
}

export const SKILL_CONCEPTS: Concept[] = [
  { id: "design-systems", label: "Design systems", patterns: [/design[- ]systems?/i, /component librar/i, /pattern librar/i, /\bui kit/i, /design tokens?|\btokens\b/i] },
  { id: "components", label: "Components & patterns", patterns: [/\bcomponents?\b/i, /\bpatterns?\b/i, /page templates?/i] },
  { id: "accessibility", label: "Accessibility (WCAG)", patterns: [/accessib/i, /\bwcag\b/i, /\ba11y\b/i, /inclusive design/i] },
  { id: "agentic", label: "AI agents / agentic UX", patterns: [/agentic/i, /\bai agents?\b/i, /\bagents?\b/i, /human[- ]in[- ]the[- ]loop/i, /\bcopilots?\b/i, /\bassistants?\b/i] },
  { id: "ai", label: "AI / LLM products", patterns: [/\bai\b/i, /\bllms?\b/i, /generative/i, /\bgenai\b/i, /machine learning|\bml\b/i, /conversational/i] },
  { id: "ai-eval", label: "AI evaluation (golden datasets, LLM-as-a-judge)", patterns: [/\bevals?\b|evaluation/i, /llm[- ]as[- ]a[- ]judge/i, /golden dataset/i] },
  { id: "prototyping", label: "Prototyping", patterns: [/prototyp/i] },
  { id: "ai-prototyping", label: "AI-assisted prototyping & coding tools", patterns: [/vibe[- ]coding/i, /\bcursor\b/i, /claude code/i, /\bv0\b/i, /lovable/i, /ai[- ]built|ai prototyp/i, /figma make/i] },
  { id: "figma", label: "Figma", patterns: [/\bfigma\b/i] },
  { id: "code", label: "Code / front-end fluency", patterns: [/front[- ]end/i, /\bhtml\b/i, /\bcss\b/i, /\breact\b/i, /javascript|typescript/i, /storybook/i, /\bin code\b|and code\b/i, /\bgithub\b/i] },
  { id: "research", label: "User research & usability testing", patterns: [/user research/i, /usability/i, /research/i] },
  { id: "e2e", label: "End-to-end product design", patterns: [/end[- ]to[- ]end/i, /\b0[- ]to[- ]1\b|zero[- ]to[- ]one/i, /concept through/i] },
  { id: "interaction", label: "Interaction & visual design", patterns: [/interaction design/i, /visual design/i, /\bui\b/i, /user flows?/i, /information architecture/i] },
  { id: "mobile", label: "Mobile", patterns: [/\bmobile\b/i, /\bios\b/i, /android/i, /\bipad\b/i] },
  { id: "enterprise", label: "Enterprise / B2B / SaaS", patterns: [/enterprise/i, /\bb2b\b/i, /\bsaas\b/i, /business customers/i] },
  { id: "workflows", label: "Complex workflows & internal tools", patterns: [/complex (workflows?|systems|problems)/i, /workflows?/i, /internal tools?/i, /\bforms?\b/i] },
  { id: "ecommerce", label: "E-commerce / shopping", patterns: [/e-?commerce/i, /shopping/i, /checkout/i, /\bretail\b/i, /marketplace/i, /\bcommerce\b/i] },
  { id: "leadership", label: "Design leadership & mentorship", patterns: [/mentor/i, /critiques?/i, /workshops?/i, /\bled\b|\blead(ing)?\b/i, /influence/i] },
  { id: "cross-functional", label: "Cross-functional partnership", patterns: [/cross[- ]functional/i, /partner(ed|ing|ship)? with (product|engineering)/i, /engineering and product|product and engineering|pm and eng/i] },
  { id: "strategy", label: "Product & design strategy", patterns: [/strateg/i, /\bvision\b/i, /roadmap/i] },
  { id: "design-ops", label: "Design operations, documentation & adoption", patterns: [/design op(eration)?s/i, /documentation/i, /enablement/i, /adoption/i, /education/i] },
  { id: "metrics", label: "Data-informed design & measurable impact", patterns: [/metrics?/i, /data[- ](driven|informed)/i, /a\/b test/i, /experiment/i, /analytics/i, /\bkpis?\b/i] },
  { id: "scale", label: "Design at scale", patterns: [/at scale/i, /\bscalable\b/i, /millions of/i, /1m\+/i] },
  { id: "devtools", label: "Developer tools / platforms", patterns: [/developer (tools?|experience|platform)/i, /\bdevtools\b/i, /\bapis?\b/i, /\bsdks?\b/i, /\bide\b/i] },
  { id: "mcp", label: "MCP / AI tool integration", patterns: [/\bmcp\b/i, /model context protocol/i] },
];

export const DOMAINS: Concept[] = [
  { id: "enterprise", label: "Enterprise / B2B", patterns: [/enterprise/i, /\bb2b\b/i, /business customers/i] },
  { id: "saas", label: "SaaS", patterns: [/\bsaas\b/i, /software[- ]as[- ]a[- ]service/i, /platform/i] },
  { id: "ai", label: "AI / agents", patterns: [/\bai\b/i, /agentic|\bagents?\b/i, /\bllms?\b/i, /generative/i, /machine learning/i] },
  { id: "design-systems", label: "Design systems", patterns: [/design[- ]systems?/i] },
  { id: "workflows", label: "Complex workflows", patterns: [/complex (workflows?|systems|tools)/i, /workflows?/i, /internal tools?/i] },
  { id: "ecommerce", label: "E-commerce", patterns: [/e-?commerce/i, /shopping/i, /checkout/i, /\bretail\b/i, /marketplace/i, /merchants?/i] },
  { id: "devtools", label: "Developer tools", patterns: [/developer (tools?|experience|platform)/i, /\bdevtools\b/i, /\bapis?\b/i, /\bide\b/i, /infrastructure/i] },
  { id: "fintech", label: "Fintech", patterns: [/fintech/i, /payments?/i, /banking/i, /financial services/i, /\bcrypto/i] },
  { id: "health", label: "Healthcare", patterns: [/health ?care/i, /clinical/i, /patients?/i, /medical/i] },
  { id: "media", label: "Media / news", patterns: [/\bmedia\b/i, /\bnews/i, /publishing/i, /streaming/i] },
  { id: "consumer", label: "Consumer", patterns: [/consumer/i, /\bb2c\b/i] },
  { id: "education", label: "Education", patterns: [/education(al)? (tech|product)|edtech|learning platform|students/i] },
  { id: "adtech", label: "Advertising", patterns: [/advertis/i, /\bad tech|adtech|\bads\b/i] },
  { id: "hr", label: "HR / people tech", patterns: [/\bhr tech|\bhris\b|talent|people (tech|operations)|performance review/i] },
];

/** Domains the resume verifiably covers, keyed to the fact IDs that evidence them (checked at runtime against facts). */
export const PROFILE_DOMAIN_EVIDENCE: Record<string, RegExp> = {
  enterprise: /Amazon Business|enterprise/i,
  saas: /SaaS/i,
  ai: /\bAI\b|agent/i,
  "design-systems": /design system/i,
  workflows: /form completion|workflows|talent evaluation|confirmation flows/i,
  ecommerce: /shopping|Buy with Prime|offer-page|revenue|Woot/i,
  media: /newspaper|News Corp/i,
  adtech: /\bads?\b|ad-planning/i,
  education: /learning game/i,
  hr: /talent evaluation/i,
  consumer: /Woot|mobile web and app/i,
};

export function conceptHits(text: string, concepts: Concept[]): Map<string, number> {
  const hits = new Map<string, number>();
  for (const c of concepts) {
    let n = 0;
    for (const p of c.patterns) {
      const g = new RegExp(p.source, p.flags.includes("g") ? p.flags : p.flags + "g");
      n += (text.match(g) ?? []).length;
    }
    if (n) hits.set(c.id, n);
  }
  return hits;
}

export function conceptLabel(id: string): string {
  return SKILL_CONCEPTS.find((c) => c.id === id)?.label ?? DOMAINS.find((c) => c.id === id)?.label ?? id;
}
