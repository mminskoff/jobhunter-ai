import { handle, ok } from "@/lib/api";
import { scanInbox } from "@/lib/mail/scan";

export const POST = handle(async (req: Request) => {
  const body = (await req.json().catch(() => ({}))) as { sinceDays?: number };
  return ok(await scanInbox({ sinceDays: Number(body.sinceDays) || undefined }));
});
