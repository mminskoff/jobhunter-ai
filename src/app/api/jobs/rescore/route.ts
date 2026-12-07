import { handle, ok } from "@/lib/api";
import { rescoreAll } from "@/lib/jobs/store";

export const POST = handle(async () => ok({ rescored: await rescoreAll() }));
