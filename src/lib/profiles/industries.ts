/* Starter industries and roles for onboarding. Each role carries the title phrases that count as a match
   (every word of a phrase must appear in the job title). People can add their own roles too. */

/** Headings for the list of fields, in order. */
export const FIELD_GROUPS = ["Product, design and tech", "Business and office", "Health, education and community", "Trades, building and driving", "Stores, food and services"] as const;

export interface RolePreset {
  label: string;
  terms: string[];
}

export interface IndustryPreset {
  id: string;
  label: string;
  blurb: string;
  /** The heading it sits under when someone picks a field. */
  group: (typeof FIELD_GROUPS)[number] | "Anything else";
  /** lucide icon name, rendered by the wizard */
  icon: string;
  roles: RolePreset[];
  /** Certifications, tools and skills people in this field often list. */
  specifics: string[];
}

/** Fields of work → the word job titles use. */
export const FIELD_TO_TITLE: Record<string, string> = {
  management: "manager", engineering: "engineer", accounting: "accountant", bookkeeping: "bookkeeper", nursing: "nurse",
  administration: "administrator", coordination: "coordinator", recruiting: "recruiter", recruitment: "recruiter",
  teaching: "teacher", consulting: "consultant", welding: "welder", plumbing: "plumber", carpentry: "carpenter", supervision: "supervisor",
};

/** The job title for a role: "Program management" → "program manager". Used to search and match. */
export function titleForm(role: string): string {
  return role.toLowerCase().trim().replace(/[a-z]+$/, (w) => FIELD_TO_TITLE[w] ?? w);
}

const r = (label: string, ...more: string[]): RolePreset => ({ label, terms: [label.toLowerCase(), ...more] });

/** Management titles need their words together; otherwise "Engineering Manager, Access Programs" would match. */
const together = (label: string, ...terms: string[]): RolePreset => ({ label, terms: [label.toLowerCase(), ...terms].map((t) => `"${t}"`) });
const PROGRAM_MANAGER = together("Program Manager", "program management", "programme manager", "program lead");

export const INDUSTRIES: IndustryPreset[] = [
  {
    id: "design",
    label: "Design & UX",
    blurb: "Product, UX, graphic, brand",
    group: "Product, design and tech",
    icon: "Palette",
    roles: [
      r("Product Designer", "product design"),
      r("UX Designer", "ux design", "interaction designer", "experience designer", "ui designer"),
      r("Graphic Designer", "visual designer"),
      r("Brand Designer"),
      r("Content Designer", "ux writer"),
      r("Design Systems Designer", "design systems"),
      r("UX Researcher", "user researcher", "design researcher"),
      together("Design Manager", "design director", "head of design", "product design manager", "ux manager"),
    ],
    specifics: ["Figma", "Prototyping", "Design systems", "User research", "Accessibility", "Adobe Creative Suite"],
  },
  {
    id: "tech",
    label: "Software development",
    blurb: "Engineers, mobile, testing",
    group: "Product, design and tech",
    icon: "Code",
    roles: [
      r("Software Engineer", "software developer", "full stack engineer", "backend engineer", "frontend engineer"),
      r("QA Engineer", "test engineer", "quality assurance"),
      r("Engineering Manager"),
      r("Mobile Developer", "ios engineer", "android engineer", "ios developer", "android developer", "mobile engineer"),
      r("DevOps Engineer", "site reliability engineer", "platform engineer", "cloud engineer"),
    ],
    specifics: ["Python", "JavaScript", "TypeScript", "React", "SQL", "AWS", "Kubernetes", "Agile"],
  },
  {
    id: "product",
    label: "Product & program management",
    blurb: "Product, program, project managers",
    group: "Product, design and tech",
    icon: "Compass",
    roles: [
      together("Product Manager", "product management", "product owner"),
      PROGRAM_MANAGER,
      together("Technical Program Manager", "tpm"),
      together("Project Manager", "project management", "project coordinator"),
      r("Scrum Master", "agile coach"),
      r("Product Operations Manager", "product operations"),
    ],
    specifics: ["Agile", "Scrum", "Jira", "Roadmaps", "SQL", "PMP", "Stakeholder management"],
  },
  {
    id: "data",
    label: "Data & AI",
    blurb: "Analysts, data science, AI",
    group: "Product, design and tech",
    icon: "Database",
    roles: [
      r("Data Analyst", "business analyst", "analytics analyst"),
      r("Data Scientist"),
      r("Data Engineer", "analytics engineer"),
      r("Machine Learning Engineer", "ai engineer", "ml engineer"),
      r("Business Intelligence Analyst", "bi analyst", "bi developer"),
    ],
    specifics: ["SQL", "Python", "Excel", "Tableau", "Power BI", "R", "Statistics"],
  },
  {
    id: "it",
    label: "IT & cybersecurity",
    blurb: "Help desk, networks, security",
    group: "Product, design and tech",
    icon: "Monitor",
    roles: [
      r("IT Support", "help desk", "it technician", "desktop support"),
      r("Systems Administrator", "system administrator", "sysadmin"),
      r("Network Engineer", "network administrator", "network technician"),
      r("Security Analyst", "cybersecurity analyst", "security engineer", "information security"),
      r("IT Manager", "it director"),
    ],
    specifics: ["CompTIA A+", "Network+", "Security+", "CCNA", "Windows", "Linux", "AWS", "Azure"],
  },
  {
    id: "office",
    label: "Office & admin",
    blurb: "Assistants, office managers",
    group: "Business and office",
    icon: "Briefcase",
    roles: [
      r("Administrative Assistant", "office assistant", "administrative coordinator"),
      r("Executive Assistant"),
      r("Office Manager", "office administrator"),
      r("Receptionist", "front office"),
      r("Data Entry Clerk", "data entry"),
      r("Operations Manager", "business operations", "operations coordinator"),
    ],
    specifics: ["Excel", "Microsoft Office", "Google Workspace", "Scheduling", "Notary", "Bilingual"],
  },
  {
    id: "finance",
    label: "Finance & accounting",
    blurb: "Accounting, payroll, banking",
    group: "Business and office",
    icon: "Calculator",
    roles: [
      r("Accountant", "staff accountant", "bookkeeper", "accounts payable", "accounts receivable"),
      r("Financial Analyst"),
      r("Payroll Specialist", "payroll"),
      r("Auditor", "internal audit"),
      r("Controller", "accounting manager", "finance manager"),
      r("Bank Teller", "personal banker", "loan officer"),
    ],
    specifics: ["Excel", "QuickBooks", "CPA", "NetSuite", "SAP", "GAAP"],
  },
  {
    id: "hr",
    label: "HR & recruiting",
    blurb: "People, hiring, training",
    group: "Business and office",
    icon: "Users",
    roles: [
      r("HR Generalist", "human resources", "hr coordinator"),
      r("Recruiter", "talent acquisition", "sourcer"),
      r("HR Manager", "hr business partner", "people operations"),
      r("Training Specialist", "learning and development", "instructional designer"),
      r("Benefits Specialist", "compensation analyst", "benefits administrator"),
    ],
    specifics: ["SHRM", "PHR", "Workday", "Employee relations", "Onboarding", "Benefits"],
  },
  {
    id: "marketing",
    label: "Marketing, writing & media",
    blurb: "Marketing, content, video",
    group: "Business and office",
    icon: "Megaphone",
    roles: [
      r("Marketing Manager", "digital marketing", "brand manager", "growth marketing"),
      r("Marketing Coordinator", "marketing specialist", "marketing associate"),
      r("Social Media Manager", "social media", "community manager"),
      r("Copywriter", "content writer", "content strategist", "content marketing"),
      r("Communications Manager", "public relations", "communications specialist"),
      r("Video Editor", "videographer", "video producer"),
      r("Photographer"),
    ],
    specifics: ["SEO", "Google Analytics", "HubSpot", "Email marketing", "Paid ads", "Adobe Creative Suite"],
  },
  {
    id: "sales",
    label: "Sales & account management",
    blurb: "Selling, accounts, partnerships",
    group: "Business and office",
    icon: "Handshake",
    roles: [
      r("Account Executive", "sales representative", "inside sales", "outside sales"),
      r("Sales Development Representative", "business development representative", "sdr", "bdr"),
      r("Account Manager", "client manager", "key account manager"),
      r("Customer Success Manager", "customer success"),
      r("Sales Manager", "sales director"),
      r("Real Estate Agent", "leasing agent", "realtor"),
      r("Insurance Agent", "insurance sales"),
    ],
    specifics: ["Salesforce", "HubSpot", "Cold calling", "Negotiation", "Bilingual", "Real estate license", "Insurance license"],
  },
  {
    id: "legal",
    label: "Legal & compliance",
    blurb: "Paralegals, lawyers, compliance",
    group: "Business and office",
    icon: "Scale",
    roles: [
      r("Paralegal", "legal assistant"),
      r("Attorney", "lawyer", "legal counsel", "corporate counsel"),
      r("Legal Secretary"),
      r("Compliance Officer", "compliance analyst", "compliance manager"),
      r("Contract Manager", "contracts administrator", "contract specialist"),
    ],
    specifics: ["Bar admission", "Paralegal certificate", "Westlaw", "Contracts", "Litigation", "Notary"],
  },
  {
    id: "healthcare",
    label: "Healthcare",
    blurb: "Nursing, care, medical assistants",
    group: "Health, education and community",
    icon: "HeartPulse",
    roles: [
      r("Registered Nurse", "rn", "staff nurse"),
      r("Medical Assistant", "clinical assistant"),
      r("Certified Nursing Assistant", "cna", "nursing assistant", "patient care technician"),
      r("Pharmacy Technician", "pharmacy tech"),
      r("Medical Receptionist", "front desk medical", "patient service representative"),
      r("Phlebotomist", "phlebotomy technician"),
      r("Physical Therapist", "physical therapy assistant"),
      r("Home Health Aide", "caregiver", "personal care aide"),
      r("Dental Assistant", "dental hygienist"),
    ],
    specifics: ["BLS", "ACLS", "State license", "EMR / EHR", "Epic", "CPR"],
  },
  {
    id: "social",
    label: "Social work & counseling",
    blurb: "Social workers, case managers",
    group: "Health, education and community",
    icon: "HandHeart",
    roles: [
      r("Social Worker", "social services"),
      r("Case Manager", "case worker", "care coordinator"),
      r("Mental Health Counselor", "counselor", "mental health therapist"),
      r("Behavior Technician", "behavioral health technician", "rbt"),
      r("Community Outreach Coordinator", "outreach specialist", "community health worker"),
      r("Program Coordinator"),
    ],
    specifics: ["LCSW", "LMSW", "LPC", "RBT", "Crisis intervention", "Bilingual", "Case notes"],
  },
  {
    id: "education",
    label: "Education",
    blurb: "Teachers, aides, tutors",
    group: "Health, education and community",
    icon: "GraduationCap",
    roles: [
      r("Teacher", "elementary teacher", "high school teacher", "middle school teacher"),
      r("Teaching Assistant", "paraprofessional", "teacher aide"),
      r("Tutor"),
      r("Substitute Teacher"),
      r("Preschool Teacher", "daycare teacher", "childcare"),
    ],
    specifics: ["Teaching certificate", "Special education", "Bilingual", "Background check cleared"],
  },
  {
    id: "trades",
    label: "Skilled trades",
    blurb: "Electricians, plumbers, HVAC, welders",
    group: "Trades, building and driving",
    icon: "Hammer",
    roles: [
      r("Electrician", "journeyman electrician", "apprentice electrician", "maintenance electrician"),
      r("Plumber", "journeyman plumber", "pipefitter"),
      r("HVAC Technician", "hvac installer", "hvac mechanic", "refrigeration technician", "hvac service technician"),
      r("Carpenter", "finish carpenter", "framer"),
      r("Welder", "welder fabricator", "fabricator"),
      r("Maintenance Technician", "maintenance mechanic", "facilities technician", "building engineer"),
    ],
    specifics: ["Journeyman license", "OSHA 10", "OSHA 30", "EPA 608", "Own tools", "Driver's license", "Blueprint reading", "MIG/TIG"],
  },
  {
    id: "construction",
    label: "Construction",
    blurb: "Crews, supers, estimators",
    group: "Trades, building and driving",
    icon: "HardHat",
    roles: [
      r("Construction Laborer", "general laborer", "construction worker"),
      r("Construction Superintendent", "site superintendent", "foreman", "project superintendent"),
      together("Construction Project Manager", "construction manager"),
      r("Heavy Equipment Operator", "equipment operator", "crane operator"),
      r("Construction Estimator", "estimator"),
      r("Roofer", "roofing"),
    ],
    specifics: ["OSHA 10", "OSHA 30", "Blueprint reading", "Own tools", "Driver's license", "Procore"],
  },
  {
    id: "manufacturing",
    label: "Manufacturing & production",
    blurb: "Assembly, machinists, quality",
    group: "Trades, building and driving",
    icon: "Factory",
    roles: [
      r("Production Worker", "production operator", "production associate"),
      r("Machine Operator"),
      r("Assembler", "assembly technician", "assembly worker"),
      r("CNC Machinist", "machinist", "cnc operator"),
      r("Quality Inspector", "quality control", "quality technician"),
      r("Production Supervisor", "manufacturing supervisor", "plant manager"),
    ],
    specifics: ["Lean", "Six Sigma", "CNC", "Blueprint reading", "Forklift certified", "Night shift"],
  },
  {
    id: "engineering",
    label: "Engineering",
    blurb: "Mechanical, civil, electrical",
    group: "Trades, building and driving",
    icon: "Cog",
    roles: [
      r("Mechanical Engineer"),
      r("Electrical Engineer", "electronics engineer"),
      r("Civil Engineer", "structural engineer"),
      r("Manufacturing Engineer", "process engineer", "industrial engineer"),
      r("Quality Engineer"),
      r("CAD Designer", "cad drafter", "drafter"),
    ],
    specifics: ["AutoCAD", "SolidWorks", "PE license", "EIT", "MATLAB", "Six Sigma", "Revit"],
  },
  {
    id: "automotive",
    label: "Automotive & mechanics",
    blurb: "Technicians, mechanics, service advisors",
    group: "Trades, building and driving",
    icon: "Wrench",
    roles: [
      r("Automotive Technician", "auto technician", "automotive mechanic", "auto mechanic", "car mechanic", "service technician", "master technician", "lube technician", "general service technician"),
      r("Diesel Mechanic", "diesel technician", "heavy duty technician", "heavy equipment mechanic", "truck mechanic", "fleet mechanic", "fleet technician"),
      r("Collision Repair Technician", "auto body technician", "body technician", "collision technician", "auto painter", "paint technician"),
      r("Tire Technician", "tire tech", "tire and lube technician"),
      r("Service Advisor", "service writer", "service consultant", "service manager"),
      r("EV Technician", "electric vehicle technician", "ev service technician", "high voltage technician"),
      r("Motorcycle Mechanic", "motorcycle technician", "powersports technician", "small engine mechanic", "small engine technician"),
    ],
    specifics: ["ASE certified", "ASE Master", "EPA 609", "Diagnostics", "Brakes", "Electrical", "HVAC", "Transmission", "Own tools", "CDL", "State inspection license"],
  },
  {
    id: "logistics",
    label: "Logistics & driving",
    blurb: "Drivers, warehouse, dispatch",
    group: "Trades, building and driving",
    icon: "Truck",
    roles: [
      r("Truck Driver", "cdl driver", "class a driver", "class b driver", "delivery driver"),
      r("Warehouse Associate", "warehouse worker", "material handler", "picker packer"),
      r("Forklift Operator", "forklift driver"),
      r("Dispatcher", "logistics coordinator"),
      r("Warehouse Supervisor", "shift supervisor warehouse", "operations supervisor"),
    ],
    specifics: ["CDL Class A", "CDL Class B", "Forklift certified", "Clean driving record", "Hazmat endorsement"],
  },
  {
    id: "retail",
    label: "Retail & customer service",
    blurb: "Stores, support, call centers",
    group: "Stores, food and services",
    icon: "ShoppingBag",
    roles: [
      r("Sales Associate", "retail associate", "retail sales"),
      r("Store Manager", "assistant store manager", "retail manager"),
      r("Customer Service Representative", "customer service", "call center representative"),
      r("Cashier"),
      r("Merchandiser", "visual merchandiser", "stocker"),
    ],
    specifics: ["POS systems", "Bilingual", "Cash handling", "Inventory", "Weekends available"],
  },
  {
    id: "hospitality",
    label: "Hospitality & food",
    blurb: "Restaurants, hotels, kitchens",
    group: "Stores, food and services",
    icon: "UtensilsCrossed",
    roles: [
      r("Line Cook", "cook", "prep cook"),
      r("Chef", "sous chef", "executive chef", "kitchen manager"),
      r("Server", "waiter", "waitress"),
      r("Bartender"),
      r("Restaurant Manager", "general manager restaurant", "assistant manager restaurant"),
      r("Hotel Front Desk", "front desk agent", "guest service agent"),
      r("Housekeeper", "room attendant"),
    ],
    specifics: ["ServSafe", "Food handler card", "TIPS certified", "POS systems", "Weekends available"],
  },
  {
    id: "beauty",
    label: "Beauty, fitness & wellness",
    blurb: "Hair, skin, trainers, massage",
    group: "Stores, food and services",
    icon: "Scissors",
    roles: [
      r("Hair Stylist", "hairstylist", "cosmetologist"),
      r("Barber"),
      r("Nail Technician", "manicurist"),
      r("Esthetician", "aesthetician"),
      r("Massage Therapist"),
      r("Personal Trainer", "fitness trainer", "fitness instructor"),
      r("Salon Manager", "spa manager"),
    ],
    specifics: ["Cosmetology license", "Barber license", "Esthetician license", "Massage license", "CPT", "CPR"],
  },
  {
    id: "services",
    label: "Cleaning, security & grounds",
    blurb: "Cleaners, guards, landscapers",
    group: "Stores, food and services",
    icon: "SprayCan",
    roles: [
      r("Cleaner", "house cleaner", "commercial cleaner"),
      r("Janitor", "custodian"),
      r("Security Guard", "security officer"),
      r("Landscaper", "groundskeeper", "landscape technician"),
      r("Pest Control Technician", "exterminator"),
    ],
    specifics: ["Guard card", "Driver's license", "Background check cleared", "Night shift", "Own transportation"],
  },
];

export const OTHER_INDUSTRY: IndustryPreset = {
  id: "other",
  label: "Something else",
  blurb: "Type the roles you want",
  group: "Anything else",
  icon: "Sparkles",
  roles: [],
  specifics: [],
};

/** Fields under their headings, for the two places people pick them. */
export function groupFields(fields: IndustryPreset[]): { group: string; fields: IndustryPreset[] }[] {
  return [...new Set(fields.map((f) => f.group))].map((group) => ({ group, fields: fields.filter((f) => f.group === group) }));
}

export function industryById(id: string): IndustryPreset {
  return INDUSTRIES.find((i) => i.id === id) ?? OTHER_INDUSTRY;
}

/** Most roles a profile can pick: 5 for one field, 8 across several. */
export const maxRoles = (industryCount: number) => (industryCount > 1 ? 8 : 5);

/** Role families for the matcher, from the roles someone picked (presets keep their synonyms). */
export function roleFamiliesFor(industryIds: string | string[], roles: string[]) {
  // Their own fields first, then any field: a typed role can match a built-in one.
  const presets = [...[industryIds].flat().map(industryById), ...INDUSTRIES].flatMap((i) => i.roles);
  return roles.map((label, i) => {
    const p = presets.find((x) => x.label.toLowerCase() === label.toLowerCase());
    const terms = [...new Set((p?.terms ?? [label.toLowerCase(), titleForm(label)]).map((t) => t.trim()).filter(Boolean))];
    return { id: `role-${i + 1}`, label, terms };
  });
}
