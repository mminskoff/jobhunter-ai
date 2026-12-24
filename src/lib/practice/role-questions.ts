/* Questions for each kind of job, in our own words. Written from what public career guides and hiring sites say comes up for
   each role (searched December 2026). They show themes that repeat, not a count of how often employers ask. */
import type { BankQuestion } from "./questions";

const q = (theme: string, text: string, shows: string): BankQuestion => ({ theme, text, shows });
export interface Role { id: string; label: string; title: RegExp; questions: BankQuestion[] }

/** Checked in order, so the narrower titles come first. */
export const ROLES: Role[] = [
  { id: "tpm", label: "technical program managers", title: /\b(technical (program|project) manager|tpm)\b/i, questions: [
    q("mistake", "Tell me about a program that was going off track. How did you turn it around?", "Spotting trouble early and acting on it"),
    q("explain", "Tell me about a time you explained something technical to people who weren't technical.", "Making things clear"),
    q("depends", "Tell me about a time one team's delay put your whole plan at risk.", "Handling work that depends on others"),
    q("leading", "Tell me about a time you got several teams to agree on a plan when none of them reported to you.", "Leading without being the boss"),
    q("hardest", "Tell me about the hardest program you've run. What made it hard?", "Depth, and how you think"),
  ] },
  { id: "program", label: "program and project managers", title: /\b(program|programme|project|delivery) (manager|lead|coordinator|director|management)\b|\b(scrum master|pmo)\b/i, questions: [
    q("mistake", "Tell me about a project you ran that failed, or nearly did. What did you learn?", "Honesty, and learning from it"),
    q("scope", "Tell me about a time the work kept growing after you'd agreed on the plan.", "Protecting the plan without losing people"),
    q("priorities", "Tell me about a time you had several projects at once. How did you choose what came first?", "Good judgment about what matters"),
    q("badnews", "Tell me about a time you had to give bad news about a project to someone senior.", "Being straight with people"),
    q("team", "Tell me about a time you got a split team working toward the same goal.", "Bringing people along"),
  ] },
  { id: "product", label: "product managers", title: /\b(product (manager|owner|lead|management)|group product|head of product|director of product|vp product)\b/i, questions: [
    q("unpopular", "Tell me about a decision you made that wasn't popular. How did you carry it out?", "Standing by a choice, and bringing people with you"),
    q("numbers", "Tell me about a time numbers changed your mind about a product.", "Using facts over opinion"),
    q("sayno", "Tell me about a time you said no to something people really wanted.", "Clear priorities"),
    q("failed", "Tell me about something you launched that didn't work.", "Learning from what went wrong"),
    q("trust", "Tell me about a time two groups wanted different things from you. How did you keep both on side?", "Balancing needs and keeping trust"),
  ] },
  { id: "design-systems", label: "design systems designers", title: /\bdesign systems?\b/i, questions: [
    q("adoption", "Tell me about a time teams weren't using the design system. What did you do?", "Winning people over instead of forcing them"),
    q("rules", "Tell me about a time a team wanted to break the design system's rules.", "Fair calls, and knowing when to bend"),
    q("measure", "Tell me about a time you showed a design system was worth the work.", "Work with a real result"),
    q("engineers", "Tell me about a component you built with engineers. How did you decide how it should work?", "Craft, and working well with engineers"),
    q("contribute", "Tell me about a time someone outside your team added to the design system.", "Letting others help while keeping quality"),
    q("access", "Tell me about a time you made a design work better for people with disabilities.", "Designing for everyone"),
  ] },
  { id: "engineer", label: "software engineers", title: /\b(software|front.?end|back.?end|full.?stack|web|mobile|ios|android|platform|cloud|devops|site reliability|machine learning|data|ai|security|qa|systems?) (engineer|developer|architect)\b|\b(programmer|sre|engineering manager)\b/i, questions: [
    q("debug", "Tell me about a bug that was very hard to find. How did you track it down?", "Working through a problem step by step"),
    q("coworker", "Tell me about a time you and a teammate disagreed on how to build something.", "Handling disagreement"),
    q("tradeoff", "Tell me about a time you had to pick the quick way over the best way.", "Weighing the trade"),
    q("explain", "Tell me about a time you explained something technical to someone who wasn't an engineer.", "Making things clear"),
    q("waiting", "Tell me about a time you needed something from a person who wasn't answering.", "Getting unstuck, politely"),
  ] },
  { id: "analyst", label: "data and business analysts", title: /\b((data|business|financial|research|reporting|operations|bi) analyst|data scientist|analytics)\b/i, questions: [
    q("surprise", "Tell me about a time the data showed something nobody expected.", "Curiosity, and checking before you share"),
    q("explain", "Tell me about a time you explained numbers to people who don't work with numbers.", "Making things clear"),
    q("messy", "Tell me about a time the data you had was messy or incomplete. What did you do?", "Care, and good judgment"),
    q("dashboard", "Tell me about a report or dashboard you made that people really used.", "Work that helps someone decide"),
    q("unclear", "Tell me about a time a request was too vague to start on.", "Asking the right questions"),
  ] },
  { id: "design", label: "designers", title: /\b(designer|design (lead|manager|director|systems?|technologist)|ux|ui|head of design)\b/i, questions: [
    q("favorite", "Tell me about a project in your portfolio you're proud of. Why that one?", "What you care about, and how you work"),
    q("persuade", "Tell me about a time a product manager and an engineer wanted different things from a design.", "Bringing people along"),
    q("limits", "Tell me about a time you had to design with very little time or research.", "Good choices under limits"),
    q("feedback", "Tell me about a design review that was hard to sit through. What did you change?", "Taking feedback well"),
    q("numbers", "Tell me about a design change you can show made a difference.", "Work with a real result"),
    q("vague", "Tell me about a time you were given a vague request. How did you work out the real problem?", "Finding the real problem before designing"),
    q("research", "Tell me about a time talking with users changed your design.", "Listening to the people you design for"),
    q("handoff", "Tell me about a time an engineer said your design couldn't be built.", "Working well with engineers"),
    q("reason", "Tell me about a design choice you had to defend. What were your reasons?", "Clear reasons behind your choices"),
  ] },
  { id: "social", label: "social workers and case managers", title: /\b(social work(er)?|case ?(manager|worker)|counsel(l)?or|lmsw|lcsw|care coordinator|community health)\b/i, questions: [
    q("client", "Tell me about a time you and a client didn't see eye to eye. How did you work it out?", "Respect, and staying calm"),
    q("complex", "Tell me about one of your most complex cases, without naming anyone. What was your part?", "How you think, and keeping things private"),
    q("ethics", "Tell me about a time the right thing to do wasn't clear.", "Good judgment and values"),
    q("priorities", "Tell me about a time your caseload was more than you could handle.", "Choosing what comes first, and asking for help"),
    q("trust", "Tell me about a time you earned the trust of someone who didn't want help.", "Patience and care"),
  ] },
  { id: "care", label: "medical assistants and caregivers", title: /\b(medical assistant|caregiver|home health|nurs(e|ing) (aide|assistant)|cna|patient care|personal care|direct support)\b/i, questions: [
    q("challenging", "Tell me about the most challenging person you've cared for, without naming them.", "Patience and care"),
    q("emergency", "Tell me about a time you had an emergency with someone in your care.", "Clear thinking under pressure"),
    q("noticed", "Tell me about a time you noticed something wasn't right with a patient.", "Paying attention and speaking up"),
    q("mistake", "Tell me about a mistake you made at work with a patient. What did you do next?", "Honesty first"),
    q("family", "Tell me about a time a family member was worried or upset.", "Kindness and clear words"),
  ] },
  { id: "nurse", label: "nurses", title: /\b(nurse|rn|lpn|lvn)\b/i, questions: [
    q("upset", "Tell me about a time you cared for a difficult patient.", "Patience and care"),
    q("priorities", "Tell me about a shift when several patients needed you at once.", "Choosing what comes first"),
    q("team", "Tell me about a time you and another nurse or a doctor disagreed about care.", "Speaking up with respect"),
    q("change", "Tell me about a time a patient's condition changed fast.", "Clear thinking under pressure"),
    q("explain", "Tell me about a time you helped a patient or family understand something hard.", "Making things clear, with care"),
  ] },
  { id: "teacher", label: "teachers", title: /\b(teacher|instructor|tutor|professor|paraprofessional|teaching assistant|educator)\b/i, questions: [
    q("upset", "Tell me about a class that was hard to manage. What did you do?", "Calm, clear limits"),
    q("struggling", "Tell me about a student who was falling behind. How did you help?", "Noticing, and adjusting"),
    q("lesson", "Tell me about a lesson that didn't go the way you planned.", "Learning from what went wrong"),
    q("parent", "Tell me about a hard talk you had with a parent.", "Kindness and clear words"),
    q("mix", "Tell me about a time you taught students at very different levels together.", "Planning for everyone"),
  ] },
  { id: "hr", label: "HR and recruiting", title: /\b(human resources|hr|recruiter|recruiting|talent|people (partner|operations|ops))\b/i, questions: [
    q("conflict", "Tell me about a time you helped two employees settle a problem.", "Being fair to both sides"),
    q("private", "Tell me about a time you had to keep something private when people were asking.", "That people can trust you"),
    q("between", "Tell me about a time managers and employees wanted different things.", "Balancing needs"),
    q("hardhire", "Tell me about a job that was very hard to fill.", "Creative, steady work"),
    q("policy", "Tell me about a time you had to explain a rule people didn't like.", "Clear, kind words"),
  ] },
  { id: "marketing", label: "marketing", title: /\b(marketing|brand|content (manager|strategist)|social media|communications|seo|growth|public relations)\b/i, questions: [
    q("campaign", "Tell me about a campaign you're proud of. What was the plan, and what came of it?", "Work with a real result"),
    q("failed", "Tell me about a campaign that didn't work. What did you change?", "Learning from what went wrong"),
    q("budget", "Tell me about a time you had to get results with a small budget.", "Making the most of what you have"),
    q("leading", "Tell me about a time you led people through a hard marketing project.", "Bringing people along"),
    q("message", "Tell me about a time people disagreed on the message. How did you settle it?", "Listening, then deciding"),
  ] },
  { id: "accounting", label: "accounting and bookkeeping", title: /\b(accountant|accounting|bookkeeper|accounts (payable|receivable)|payroll|controller|auditor|tax)\b/i, questions: [
    q("mistake", "Tell me about an error you found in the books. What did you do?", "Care, and honesty"),
    q("deadline", "Tell me about a very tough month-end or tax deadline.", "How you work under pressure"),
    q("ethics", "Tell me about a time someone asked you to do something that didn't feel right.", "That people can trust you"),
    q("better", "Tell me about a way you made a money process faster or safer.", "Acting when you see a need"),
    q("explain", "Tell me about a time you explained money matters to someone who wasn't an accountant.", "Making things clear"),
  ] },
  { id: "admin", label: "office and admin work", title: /\b(administrative|admin|executive assistant|office (manager|assistant|administrator|coordinator)|receptionist|secretary|clerk)\b/i, questions: [
    q("priorities", "Tell me about a time two people needed something from you at the same moment.", "Good judgment about what matters"),
    q("organize", "Tell me about a time you got something messy organized.", "Order, and follow-through"),
    q("private", "Tell me about a time you were trusted with private information.", "That people can trust you"),
    q("conflict", "Tell me about a time there was tension in the office. What did you do?", "Staying calm and fair"),
    q("tool", "Tell me about a time you had to learn a new program quickly.", "That you can pick things up"),
  ] },
  { id: "store", label: "store managers", title: /\b(store|shop|retail|assistant store|shift|department) (manager|supervisor|lead)\b/i, questions: [
    q("motivate", "Tell me about a time you got a tired team to hit a goal.", "Bringing people along"),
    q("cash", "Tell me about a time the money or stock count didn't add up.", "Care, and staying fair"),
    q("employee", "Tell me about a time you had to correct someone on your team.", "Being clear and kind"),
    q("upset", "Tell me about a customer problem your team couldn't solve without you.", "Staying calm"),
    q("sales", "Tell me about something you changed that helped sales.", "Work with a real result"),
  ] },
  { id: "sales", label: "sales", title: /\b(sales|account (executive|manager)|business development|sdr|bdr)\b/i, questions: [
    q("hardest", "Tell me about your hardest sale. How did you handle it?", "Patience, and not giving up"),
    q("lost", "Tell me about a deal you lost. What did you learn?", "Honesty, and learning from it"),
    q("client", "Tell me about a difficult client and how you put them at ease.", "Care for the person"),
    q("persuade", "Tell me about a time you won over someone who wasn't sure.", "Listening, then helping"),
    q("juggle", "Tell me about a time several clients needed you at once.", "Choosing what comes first"),
  ] },
  { id: "service", label: "customer service", title: /\b(customer (service|support|success|care|experience)|call center|support (specialist|representative|agent)|help ?desk)\b/i, questions: [
    q("upset", "Tell me about a very frustrated customer. How did it end?", "Patience and care"),
    q("cantfix", "Tell me about a time you couldn't give a customer what they wanted.", "Kind, clear limits"),
    q("understand", "Tell me about a time you had trouble understanding a customer. What did you do?", "Listening closely"),
    q("extra", "Tell me about a time you did something extra for a customer.", "Effort and care"),
    q("feedback", "Tell me about a complaint that changed how you work.", "Learning from it"),
  ] },
  { id: "driver", label: "drivers", title: /\b(driver|cdl|courier|chauffeur)\b/i, questions: [
    q("late", "Tell me about a time you were running late with a delivery. What did you do?", "Staying safe and keeping people told"),
    q("breakdown", "Tell me about a time your vehicle broke down or had a problem on the road.", "Calm, clear thinking"),
    q("safety", "Tell me about a time you chose safety over speed.", "Putting safety first"),
    q("upset", "Tell me about an upset customer at a drop-off.", "Staying kind under pressure"),
    q("records", "Tell me about a time your logs or paperwork caught a problem.", "Care with the details"),
  ] },
  { id: "warehouse", label: "warehouse work", title: /\b(warehouse|forklift|picker|packer|material handler|fulfil?lment|shipping|receiving|inventory|stocker)\b/i, questions: [
    q("safety", "Tell me about a time you spotted something unsafe at work.", "Putting safety first"),
    q("behind", "Tell me about a shift when you were running behind. What did you do?", "Staying steady under pressure"),
    q("check", "Tell me about a time an equipment check saved you from a problem.", "Care with the details"),
    q("mistake", "Tell me about a wrong order or a damaged item. How did you handle it?", "Honesty, and fixing it"),
    q("team", "Tell me about a time you helped someone on your shift catch up.", "Doing your share"),
  ] },
  { id: "food", label: "restaurants", title: /\b(server|waiter|waitress|bartender|barista|cook|chef|dishwasher|host(ess)?|restaurant|kitchen|food)\b/i, questions: [
    q("rush", "Tell me about the busiest shift you've worked. How did you get through it?", "Staying steady under pressure"),
    q("upset", "Tell me about a guest who was unhappy with their order.", "Staying kind under pressure"),
    q("food", "Tell me about a time you had to speak up about food safety or cleanliness.", "That people can trust you"),
    q("team", "Tell me about a time the kitchen and the front weren't getting along.", "Working well with others"),
    q("suggest", "Tell me about a time you suggested something a guest ended up loving.", "Knowing the menu, and reading people"),
  ] },
  { id: "tech", label: "technicians and trades", title: /\b(electrician|hvac|plumber|carpenter|welder|mechanic|maintenance|technician|installer|machinist)\b/i, questions: [
    q("problem", "Tell me about a problem that was hard to track down. How did you find it?", "Working through a problem step by step"),
    q("emergency", "Tell me about an emergency repair. What did you do first?", "Calm, safe choices"),
    q("upset", "Tell me about a difficult customer on a job.", "Patience and care"),
    q("safety", "Tell me about a time you stopped a job because it wasn't safe.", "Putting safety first"),
    q("learning", "Tell me about a new tool or system you had to learn.", "That you can pick things up"),
  ] },
  { id: "operations", label: "operations and team leads", title: /\b(operations|supervisor|team lead|general manager|foreman|plant manager)\b/i, questions: [
    q("employee", "Tell me about a time you had to deal with a difficult person on your team.", "Being fair and clear"),
    q("better", "Tell me about a process you made better. How do you know it worked?", "Work with a real result"),
    q("missed", "Tell me about a time you didn't meet what was expected of you.", "Honesty, and learning from it"),
    q("boss", "Tell me about a time you disagreed with your manager.", "Speaking up with respect"),
    q("coach", "Tell me about someone you helped get better at their job.", "Helping people grow"),
  ] },
];

export const roleFor = (title: string): Role | undefined => ROLES.find((r) => r.title.test(title));

/** Not stories: the plain questions that open or close most interviews. */
export const DIRECT: BankQuestion[] = [
  q("why", "Why do you want this job?", "That you've thought about this job, not just any job"),
  q("strength", "What are you really good at?", "Knowing yourself, with proof"),
  q("weakness", "What's something you're working on getting better at?", "Honesty, and doing something about it"),
  q("leaving", "Why did you leave your last job?", "Short, true and calm, then on to what's next"),
  q("choose", "Why should we hire you?", "What you bring, tied to what they need"),
];
