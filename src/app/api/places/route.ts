import { NextResponse } from "next/server";
import { suggestPlaces } from "@/lib/places";

/** GET ?q=ne → up to 6 US cities or ZIP codes that start that way. */
export function GET(req: Request) {
  const q = new URL(req.url).searchParams.get("q") ?? "";
  return NextResponse.json(suggestPlaces(q), { headers: { "Cache-Control": "public, max-age=86400" } });
}
