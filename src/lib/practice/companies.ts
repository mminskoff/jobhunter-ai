/* What career guides and candidate reports say big employers listen for. Themes only, in our own words, from search summaries (December 2026).
   Not the companies' own lists, so the app always says "guides say". */
export interface Company { name: string; match: RegExp; listens: string[] }

export const COMPANIES: Company[] = [
  { name: "Amazon", match: /^(amazon|aws|amazon web services|whole foods|audible|twitch)\b/i, listens: ["putting customers first, even when they're difficult", "owning problems outside your job", "digging for the real cause", "doing more with less", "making things simpler", "disagreeing with respect, then backing the decision"] },
  { name: "Google", match: /^(google|alphabet|youtube)\b/i, listens: ["being okay when things are unclear", "working well with others", "being humble and using feedback", "leading without a title"] },
  { name: "Meta", match: /^(meta|facebook|instagram|whatsapp)\b/i, listens: ["moving ahead when things are unclear", "working through conflict with care", "growing from feedback", "getting results"] },
  { name: "Apple", match: /^apple\b/i, listens: ["why Apple", "working closely with others", "care for small details", "curiosity"] },
  { name: "Microsoft", match: /^(microsoft|linkedin|github)\b/i, listens: ["learning from being wrong", "putting customers first", "working across teams", "understanding other people"] },
  { name: "Netflix", match: /^netflix\b/i, listens: ["speaking up, even to your boss", "honest feedback, given and taken", "good judgment without many rules", "your view of their culture page"] },
  { name: "Anthropic", match: /^anthropic\b/i, listens: ["why their mission matters to you", "thinking carefully about safety and ethics", "changing your mind", "owning a mistake"] },
  { name: "Walmart", match: /^(walmart|sam'?s club)\b/i, listens: ["serving the customer", "respect for each person", "doing the right thing when a rule is broken", "aiming for better"] },
  { name: "Target", match: /^target\b/i, listens: ["helping a guest while busy", "working out trouble with a teammate", "caring for guests", "why Target"] },
  { name: "Starbucks", match: /^starbucks\b/i, listens: ["their mission and values", "calming an upset customer", "working out a clash with a coworker", "teamwork"] },
  { name: "UPS", match: /^(ups|united parcel)\b/i, listens: ["safety", "being someone people can count on", "teamwork", "physical work"] },
  { name: "FedEx", match: /^fedex\b/i, listens: ["careful handling", "a delivery that goes wrong", "teamwork", "care with details"] },
  { name: "The Home Depot", match: /^(the )?home depot\b/i, listens: ["what good customer service means to you", "helping with something outside your area", "their values", "difficult customers"] },
  { name: "Lowe's", match: /^lowe'?s\b/i, listens: ["great customer service", "solving a problem at work", "teamwork", "learning products quickly"] },
  { name: "JPMorgan Chase", match: /^(j\.?\s?p\.? ?morgan|chase)\b/i, listens: ["teamwork", "working through a challenge", "why this bank", "clear thinking"] },
  { name: "Deloitte", match: /^deloitte\b/i, listens: ["how you did it, not only what you did", "earning trust", "teamwork", "leading"] },
  { name: "PwC", match: /^(pwc|pricewaterhouse)/i, listens: ["working in different teams", "handling conflict", "helping someone who isn't doing their share"] },
  { name: "EY", match: /^(ey|ernst (&|and) young)\b/i, listens: ["what you enjoy and do best", "working with others", "leading"] },
  { name: "PayPal", match: /^(paypal|venmo)\b/i, listens: ["putting customers first", "working with others", "doing the right thing", "managing deadlines"] },
  { name: "Stripe", match: /^stripe\b/i, listens: ["their operating principles", "working through conflict", "a difficult partner at work", "leading without the title"] },
  { name: "Salesforce", match: /^(salesforce|slack|tableau)\b/i, listens: ["trust and honesty", "real examples from your work", "success you're proud of", "why Salesforce"] },
  { name: "Adobe", match: /^adobe\b/i, listens: ["owning the result", "making something new", "their values", "being yourself"] },
  { name: "HCA Healthcare", match: /^hca\b/i, listens: ["caring for a difficult patient", "patient safety", "staying calm on a hard shift", "their mission"] },
  { name: "Kaiser Permanente", match: /^kaiser\b/i, listens: ["being flexible about units and shifts", "why Kaiser", "clinical judgment", "teamwork"] },
];
export const companyFor = (name: string): Company | undefined => COMPANIES.find((c) => c.match.test(name.trim()));
