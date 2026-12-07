import { originalResumePdf } from "@/lib/orchestrator";

// The original resume, served read-only for the page view. The file is never written.
export async function GET() {
  const buf = await originalResumePdf();
  if (!buf) return new Response("No resume imported yet", { status: 404 });
  return new Response(new Uint8Array(buf), { headers: { "Content-Type": "application/pdf", "Content-Disposition": "inline", "Cache-Control": "no-store" } });
}
