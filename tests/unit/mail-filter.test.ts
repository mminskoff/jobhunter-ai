import { describe, expect, it } from "vitest";
import { classifyRules, isJobMail, matchJob, meetingLink, parseIcs, statusFor } from "@/lib/mail/filter";
import { eventScript } from "@/lib/mail/calendar";

const jobs = [
  { id: "pp", companyName: "PayPal", title: "Staff Experience Designer", website: "https://www.paypal.com", status: "Recruiter Screen" },
  { id: "etsy", companyName: "Etsy, Inc.", title: "Senior Product Designer", website: null, status: "Applied" },
];

describe("job email gate (headers only)", () => {
  it("passes hiring-system senders", () => {
    expect(isJobMail({ fromAddress: "no-reply@us.greenhouse-mail.io", fromName: "Etsy", subject: "Thanks for applying" }, jobs)).toBe(true);
    expect(isJobMail({ fromAddress: "paypal@myworkday.com", fromName: "", subject: "Update" }, jobs)).toBe(true);
  });
  it("passes recruiters at tracked companies", () => {
    expect(isJobMail({ fromAddress: "tiphaine@paypal.com", fromName: "Tiphaine", subject: "Interview availability" }, jobs)).toBe(true);
    expect(isJobMail({ fromAddress: "talent@etsy.com", fromName: "Etsy Talent", subject: "Hello" }, jobs)).toBe(true);
  });
  it("blocks everything else, including receipts from tracked companies", () => {
    expect(isJobMail({ fromAddress: "service@paypal.com", fromName: "PayPal", subject: "You sent $20.00 USD" }, jobs)).toBe(false);
    expect(isJobMail({ fromAddress: "mom@icloud.com", fromName: "Mom", subject: "Dinner Sunday?" }, jobs)).toBe(false);
    expect(isJobMail({ fromAddress: "alerts@linkedin.com", fromName: "LinkedIn", subject: "Job alert: 30 new jobs for you" }, jobs)).toBe(false);
    expect(isJobMail({ fromAddress: "recruiter@other.com", fromName: "Other Co", subject: "Interview" }, jobs)).toBe(false);
  });
  it("blocks job alerts even from hiring systems", () => {
    expect(isJobMail({ fromAddress: "jobs@greenhouse.io", fromName: "", subject: "New jobs matching you" }, jobs)).toBe(false);
  });
});

describe("matching an email to a job", () => {
  it("uses the sender's domain or the company name", () => {
    expect(matchJob({ fromAddress: "a@paypal.com", fromName: "", subject: "Hi" }, jobs)?.id).toBe("pp");
    expect(matchJob({ fromAddress: "x@greenhouse-mail.io", fromName: "Etsy Recruiting", subject: "Your application" }, jobs)?.id).toBe("etsy");
    expect(matchJob({ fromAddress: "x@lever.co", fromName: "", subject: "Update" }, jobs, "Thanks for your interest in PayPal")?.id).toBe("pp");
    expect(matchJob({ fromAddress: "x@lever.co", fromName: "Acme", subject: "Update" }, jobs)).toBeNull();
  });
});

describe("rule-based sorting", () => {
  it("spots rejections, interviews, confirmations", () => {
    expect(classifyRules("Your application", "Unfortunately, we have decided to move forward with other candidates.")).toBe("rejection");
    expect(classifyRules("Invitation: Recruiter screen", "Join Zoom https://paypal.zoom.us/j/123")).toBe("interview");
    expect(classifyRules("Thank you for applying to Etsy", "We've received your application.")).toBe("applied");
    expect(classifyRules("Quick question", "Could you share your availability next week?")).toBe("next_steps");
    expect(classifyRules("Newsletter", "Hello")).toBe("other");
    expect(statusFor("rejection")).toEqual({ status: "Rejected", forwardOnly: false });
  });
});

describe("calendar invites", () => {
  it("reads DTSTART/DTEND/LOCATION from an .ics", () => {
    const ics = ["BEGIN:VCALENDAR", "BEGIN:VEVENT", "SUMMARY:PayPal recruiter screen", "DTSTART:20261216T150000Z", "DTEND:20261216T153000Z", "LOCATION:https://paypal.zoom.us/j/1", " 23", "END:VEVENT", "END:VCALENDAR"].join("\r\n");
    const m = parseIcs(ics)!;
    expect(m.start.toISOString()).toBe("2026-12-16T15:00:00.000Z");
    expect(m.end.toISOString()).toBe("2026-12-16T15:30:00.000Z");
    expect(m.location).toBe("https://paypal.zoom.us/j/123");
    expect(m.summary).toBe("PayPal recruiter screen");
  });
  it("defaults to 30 minutes and finds meeting links", () => {
    const m = parseIcs("BEGIN:VEVENT\nDTSTART;TZID=America/New_York:20261216T100000\nEND:VEVENT")!;
    expect(m.end.getTime() - m.start.getTime()).toBe(30 * 60_000);
    expect(meetingLink("Join: https://meet.google.com/abc-defg-hij. Thanks")).toBe("https://meet.google.com/abc-defg-hij");
  });
  it("escapes quotes in the AppleScript and skips duplicates", () => {
    const s = eventScript({ title: 'PayPal "Staff" interview', start: new Date(2026, 11, 16, 10, 0), end: new Date(2026, 11, 16, 10, 30) }, "Jobs");
    expect(s).toContain('summary:"PayPal \\"Staff\\" interview"');
    expect(s).toContain("set time of startDate to 36000");
    expect(s).toContain("whose summary is");
  });
});

describe("fixes from the first real scan", () => {
  it("converts the stated time zone (10:00 AM PST is 1:00 PM ET)", async () => {
    const { zonedTime } = await import("@/lib/mail/filter");
    expect(zonedTime(2026, 12, 14, 10, 0, "America/Los_Angeles").toISOString()).toBe("2026-12-14T18:00:00.000Z");
    expect(zonedTime(2026, 7, 1, 9, 30, "America/New_York").toISOString()).toBe("2026-07-01T13:30:00.000Z");
    const m = parseIcs("BEGIN:VEVENT\nDTSTART;TZID=America/Los_Angeles:20261214T100000\nEND:VEVENT")!;
    expect(m.start.toISOString()).toBe("2026-12-14T18:00:00.000Z");
  });
  it("treats cancellations separately", async () => {
    const { isCanceled } = await import("@/lib/mail/filter");
    expect(isCanceled("Canceled: Calendar Invite for Your PayPal Phone Screen")).toBe(true);
    expect(isCanceled("Calendar Invite for Your PayPal Phone Screen")).toBe(false);
    expect(classifyRules("Cancelled: Interview", "")).toBe("canceled");
  });
  it("spots recruiter screens", async () => {
    const { isRecruiterScreen } = await import("@/lib/mail/filter");
    expect(isRecruiterScreen("Calendar Invite for Your PayPal Phone Screen")).toBe(true);
    expect(isRecruiterScreen("Portfolio presentation with the design team")).toBe(false);
  });
  it("skips job boards and 'is hiring' alerts", () => {
    expect(isJobMail({ fromAddress: "jobs@my.theladders.com", fromName: "Ladders", subject: "PayPal Is Hiring — New Match for You" }, jobs)).toBe(false);
    expect(isJobMail({ fromAddress: "jobs-noreply@linkedin.com", fromName: "LinkedIn", subject: "Your application to PayPal" }, jobs)).toBe(false);
    expect(isJobMail({ fromAddress: "talent@paypal.com", fromName: "PayPal Talent", subject: "Your PayPal phone screen" }, jobs)).toBe(true);
  });
});

describe("Outlook-style invites", () => {
  it("reads Windows time zone names", () => {
    const m = parseIcs("BEGIN:VEVENT\nDTSTART;TZID=Pacific Standard Time:20261214T100000\nDTEND;TZID=Pacific Standard Time:20261214T103000\nEND:VEVENT")!;
    expect(m.start.toISOString()).toBe("2026-12-14T18:00:00.000Z");
    expect(m.end.toISOString()).toBe("2026-12-14T18:30:00.000Z");
  });
});
