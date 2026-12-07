import { NextResponse } from "next/server";

export function ok(data: unknown, status = 200) {
  return NextResponse.json(data, { status });
}

/** Wrap a route handler: any thrown error becomes a clear JSON error (database failures included). */
export function handle<A extends unknown[]>(fn: (...args: A) => Promise<Response>) {
  return async (...args: A): Promise<Response> => {
    try {
      return await fn(...args);
    } catch (e) {
      const msg = (e as Error).message || "Unexpected error";
      const isDb = /prisma|sqlite|database/i.test(msg) || (e as { code?: string }).code?.startsWith?.("P");
      console.error("[api]", msg);
      return NextResponse.json({ error: isDb ? `Database error: ${msg.split("\n").slice(-1)[0]}` : msg }, { status: isDb ? 503 : 400 });
    }
  };
}
