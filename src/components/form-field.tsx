"use client";
/* The one form field used everywhere. It follows Nielsen Norman Group's form guidance:
   label above and always visible, hints outside the box (never as placeholder text), required and optional both
   marked, and an error beside its field that says how to fix it, with an icon as well as color. */
import { useId } from "react";
import { CircleAlert } from "lucide-react";
import { cn } from "cn";

export function RequiredTag({ required }: { required: boolean }) {
  return <span className={cn("ml-2 inline-block rounded-full px-2 py-0.5 align-middle text-[11px] leading-4 font-medium tracking-normal normal-case", required ? "bg-secondary text-foreground" : "bg-muted text-muted-foreground")}>{required ? "Required" : "Optional"}</span>;
}

export function FieldError({ id, text }: { id?: string; text?: string }) {
  if (!text) return null;
  return <p id={id} role="alert" className="flex items-start gap-1.5 text-[13px] font-medium text-danger"><CircleAlert className="mt-0.5 size-3.5 shrink-0" aria-hidden />{text}</p>;
}

export interface ControlProps {
  id: string;
  "aria-describedby"?: string;
  "aria-invalid"?: true;
  "aria-required"?: true;
}

export function FormField({ label, hint, error, required, id, className, children }: {
  label: string;
  hint?: React.ReactNode;
  error?: string;
  /** true or false adds a Required or Optional tag; leave out for settings that always have a value. */
  required?: boolean;
  id?: string;
  className?: string;
  children: (control: ControlProps) => React.ReactNode;
}) {
  const auto = useId();
  const cid = id ?? auto;
  const described = [hint ? `${cid}-hint` : "", error ? `${cid}-error` : ""].filter(Boolean).join(" ") || undefined;
  return (
    <div className={cn("space-y-1.5", className)}>
      <div>
        <label htmlFor={cid} className="text-[13px] font-medium text-foreground">{label}</label>
        {required !== undefined && <RequiredTag required={required} />}
        {hint && <p id={`${cid}-hint`} className="mt-0.5 text-xs text-muted-foreground">{hint}</p>}
      </div>
      {children({ id: cid, "aria-describedby": described, "aria-invalid": error ? true : undefined, "aria-required": required ? true : undefined })}
      <FieldError id={`${cid}-error`} text={error} />
    </div>
  );
}

/** Same rules for a set of buttons or checkboxes that answer one question. */
export function FieldGroup({ title, hint, required, error, children }: { title: string; hint?: string; required?: boolean; error?: string; children: React.ReactNode }) {
  const id = useId();
  return (
    <section role="group" aria-labelledby={`${id}-title`} aria-describedby={error ? `${id}-error` : undefined} data-problem={error ? "true" : undefined} className="space-y-2.5">
      <div>
        <h3 className="text-[14px] font-semibold"><span id={`${id}-title`}>{title}</span>{required !== undefined && <RequiredTag required={required} />}</h3>
        {hint && <p className="text-xs text-muted-foreground">{hint}</p>}
      </div>
      {children}
      <FieldError id={`${id}-error`} text={error} />
    </section>
  );
}
