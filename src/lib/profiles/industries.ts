/* Starter industries and roles for onboarding. Each role carries the title phrases that count as a match
   (every word of a phrase must appear in the job title). People can add their own roles too. */

export interface RolePreset {
  label: string;
  terms: string[];
}

export interface IndustryPreset {
  id: string;
  label: string;
  blurb: string;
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
    id: "automotive",
    label: "Automotive & mechanics",
    blurb: "Technicians, mechanics, service advisors",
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
    id: "trades",
    label: "Skilled trades & construction",
    blurb: "Electricians, plumbers, HVAC, carpenters",
    icon: "HardHat",
    roles: [
      r("Electrician", "journeyman electrician", "apprentice electrician", "maintenance electrician"),
      r("Plumber", "journeyman plumber", "pipefitter"),
      r("HVAC Technician", "hvac installer", "hvac mechanic", "refrigeration technician", "hvac service technician"),
      r("Carpenter", "finish carpenter", "framer"),
      r("Welder", "welder fabricator", "fabricator"),
      r("Maintenance Technician", "maintenance mechanic", "facilities technician", "building engineer"),
      r("Construction Laborer", "general laborer", "construction worker"),
      r("Construction Superintendent", "site superintendent", "foreman", "project superintendent"),
    ],
    specifics: ["Journeyman license", "OSHA 10", "OSHA 30", "EPA 608", "Own tools", "Driver's license", "Blueprint reading", "MIG/TIG"],
  },
  {
    id: "tech",
    label: "Tech & software",
    blurb: "Engineering, product, data, IT",
    icon: "Code",
    roles: [
      r("Software Engineer", "software developer", "full stack engineer", "backend engineer", "frontend engineer"),
      together("Product Manager", "product management", "product owner"),
      PROGRAM_MANAGER,
      r("Data Analyst", "business analyst", "analytics analyst"),
      r("Data Scientist", "machine learning engineer"),
      r("IT Support", "help desk", "it technician", "desktop support", "systems administrator"),
      r("QA Engineer", "test engineer", "quality assurance"),
      r("Engineering Manager"),
    ],
    specifics: ["Python", "JavaScript", "TypeScript", "React", "SQL", "AWS", "Kubernetes", "Agile"],
  },
  {
    id: "design",
    label: "Design & creative",
    blurb: "Product, UX, graphic, brand",
    icon: "Palette",
    roles: [
      r("Product Designer", "product design"),
      r("UX Designer", "ux design", "interaction designer", "experience designer", "ui designer"),
      r("Graphic Designer", "visual designer"),
      r("Brand Designer"),
      r("Content Designer", "ux writer"),
      r("Design Systems Designer", "design systems"),
    ],
    specifics: ["Figma", "Prototyping", "Design systems", "User research", "Accessibility", "Adobe Creative Suite"],
  },
  {
    id: "healthcare",
    label: "Healthcare",
    blurb: "Nursing, medical assistants, techs",
    icon: "HeartPulse",
    roles: [
      r("Registered Nurse", "rn", "staff nurse"),
      r("Medical Assistant", "clinical assistant"),
      r("Certified Nursing Assistant", "cna", "nursing assistant", "patient care technician"),
      r("Pharmacy Technician", "pharmacy tech"),
      r("Medical Receptionist", "front desk medical", "patient service representative"),
      r("Phlebotomist", "phlebotomy technician"),
      r("Physical Therapist", "physical therapy assistant"),
    ],
    specifics: ["BLS", "ACLS", "State license", "EMR / EHR", "Epic", "CPR"],
  },
  {
    id: "hospitality",
    label: "Hospitality & food",
    blurb: "Restaurants, hotels, kitchens",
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
    id: "logistics",
    label: "Logistics & driving",
    blurb: "Drivers, warehouse, dispatch",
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
    label: "Retail & sales",
    blurb: "Store, sales, customer service",
    icon: "ShoppingBag",
    roles: [
      r("Sales Associate", "retail associate", "retail sales"),
      r("Store Manager", "assistant store manager", "retail manager"),
      r("Customer Service Representative", "customer service", "call center representative"),
      r("Account Executive", "sales representative", "inside sales"),
      r("Cashier"),
    ],
    specifics: ["POS systems", "Bilingual", "CRM", "Salesforce", "Cash handling"],
  },
  {
    id: "office",
    label: "Office, finance & admin",
    blurb: "Admin, accounting, HR",
    icon: "Briefcase",
    roles: [
      r("Administrative Assistant", "office assistant", "executive assistant", "office manager"),
      r("Accountant", "staff accountant", "bookkeeper", "accounts payable", "accounts receivable"),
      r("HR Generalist", "human resources", "recruiter", "hr coordinator"),
      r("Financial Analyst"),
      PROGRAM_MANAGER,
      together("Project Manager", "project management", "project coordinator"),
    ],
    specifics: ["Excel", "QuickBooks", "Microsoft Office", "CPA", "SHRM", "Google Workspace"],
  },
  {
    id: "education",
    label: "Education",
    blurb: "Teachers, aides, tutors",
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
];

export const OTHER_INDUSTRY: IndustryPreset = {
  id: "other",
  label: "Something else",
  blurb: "Type the roles you want",
  icon: "Sparkles",
  roles: [],
  specifics: [],
};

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
