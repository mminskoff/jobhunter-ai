export const LIST = "divide-y border-y";

export function Section({ title, note, children }: { title: string; note?: string; children: React.ReactNode }) {
  return (
    <section aria-label={title}>
      <div className="mb-3 space-y-1"><h2>{title}</h2>{note && <p className="text-sm text-muted-foreground">{note}</p>}</div>
      {children}
    </section>
  );
}
