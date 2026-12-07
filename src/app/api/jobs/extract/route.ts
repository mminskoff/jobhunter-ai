import { handle, ok } from "@/lib/api";
import { extractFromUrl } from "@/lib/scout/manual";

export const POST = handle(async (req: Request) => {
  const { url, company } = (await req.json()) as { url: string; company?: string };
  return ok(await extractFromUrl(url, company));
});
