import { beforeEach, describe, expect, it } from "vitest";
import { prisma } from "@/lib/db";
import { addConnection, contactsByCompany, importConnections, parseConnectionsCsv, referralPitch, removeConnection } from "@/lib/companies/connections";
import { connectionsSearchUrl } from "@/lib/companies/linkedin-search";
import { linkedInProfileUrl, linkedInUrlProblem } from "@/lib/forms";

const FILE = "First Name,Last Name,URL,Email Address,Company,Position,Connected On\n";

describe("people you know, added by hand", () => {
  beforeEach(async () => { await prisma.connection.deleteMany({}); });

  it("shows up at that company, however its name is written", async () => {
    await addConnection({ name: "  Ada   King Lovelace ", url: "linkedin.com/in/ada/?trk=x", position: "Design Lead", company: "Stripe, Inc." });
    const [c] = (await contactsByCompany(["Stripe"])).get("Stripe")!;
    expect(c).toMatchObject({ firstName: "Ada", lastName: "King Lovelace", url: "https://www.linkedin.com/in/ada", position: "Design Lead" });
  });
  it("needs only a name, and won't save someone twice", async () => {
    await addConnection({ name: "Ada Lovelace", company: "Stripe" });
    await expect(addConnection({ name: "ada lovelace", company: "Stripe, Inc." })).rejects.toThrow(/already saved/);
    await expect(addConnection({ name: " ", company: "Stripe" })).rejects.toThrow(/name/);
    await expect(addConnection({ name: "Bo", url: "https://evil.test/in/bo", company: "Stripe" })).rejects.toThrow(/LinkedIn profile link/);
  });
  it("survives importing a file, and isn't duplicated by it", async () => {
    await addConnection({ name: "Ada Lovelace", url: "https://www.linkedin.com/in/ada", company: "Stripe" });
    const csv = FILE + "Ada,Lovelace,https://www.linkedin.com/in/ada,,Stripe,Lead,1 Jan 2026\nGrace,Hopper,https://www.linkedin.com/in/grace,,Stripe,Admiral,1 Jan 2026";
    await importConnections(csv);
    await importConnections(csv);
    expect((await contactsByCompany(["Stripe"])).get("Stripe")!.map((c) => c.firstName).sort()).toEqual(["Ada", "Grace"]);
  });
  it("removes only people added by hand", async () => {
    const a = await addConnection({ name: "Ada", company: "Stripe" });
    await importConnections(FILE + "Grace,Hopper,,,Stripe,Admiral,1 Jan 2026");
    const grace = await prisma.connection.findFirstOrThrow({ where: { firstName: "Grace" } });
    await expect(removeConnection(grace.id)).rejects.toThrow(/LinkedIn file/);
    await removeConnection(a.id);
    expect(await prisma.connection.count()).toBe(1);
  });
});

describe("LinkedIn details", () => {
  it("explains a new-style file with no companies", () => {
    expect(parseConnectionsCsv("First Name,Last Name,URL,Connected On\nAda,Lovelace,https://x.test,1 Jan 2027").error).toMatch(/Who you know here/);
  });
  it("accepts only LinkedIn profile links", () => {
    expect(linkedInProfileUrl("https://uk.linkedin.com/in/ada-l?x=1")).toBe("https://www.linkedin.com/in/ada-l");
    expect(linkedInUrlProblem("")).toBeUndefined();
    for (const bad of ["https://linkedin.com/company/stripe", "https://notlinkedin.com/in/ada", "ada", "javascript:alert(1)"]) expect(linkedInUrlProblem(bad)).toBeTruthy();
  });
  it("searches direct connections", () => {
    const u = new URL(connectionsSearchUrl(" Stripe "));
    expect(u.searchParams.get("network")).toBe('["F"]');
    expect(u.searchParams.get("keywords")).toBe("Stripe");
  });
  it("never puts the owner's history in someone else's message", () => {
    for (const f of ["design-systems", "ai-product-design", null]) expect(referralPitch(f, false)).not.toMatch(/Amazon|design/i);
    expect(referralPitch(null, true)).toMatch(/Amazon/);
  });
});
