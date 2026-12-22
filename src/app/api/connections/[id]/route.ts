import { handle, ok } from "@/lib/api";
import { removeConnection } from "@/lib/companies/connections";

/** DELETE → remove one person you added by hand. */
export const DELETE = handle(async (_req: Request, { params }: { params: Promise<{ id: string }> }) => ok({ removed: (await removeConnection((await params).id)).count }));
