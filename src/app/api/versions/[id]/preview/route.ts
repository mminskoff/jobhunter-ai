import { previewVersionPdf } from "@/lib/orchestrator";

// Inline PDF of the draft as it stands (accepted changes only). Rendered on request, never saved.
export async function GET(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  try {
    const buf = await previewVersionPdf(id);
    return new Response(new Uint8Array(buf), { headers: { "Content-Type": "application/pdf", "Content-Disposition": "inline", "Cache-Control": "no-store" } });
  } catch (e) {
    return new Response((e as Error).message, { status: 404 });
  }
}
