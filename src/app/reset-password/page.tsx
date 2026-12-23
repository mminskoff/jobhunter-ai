import { notFound } from "next/navigation";
import { ResetForm } from "@/components/account-forms";
import { accountsOn } from "@/lib/accounts/supabase";

export const metadata = { title: "Choose a new password · Sprung Back" };

export default function ResetPage() {
  if (!accountsOn()) notFound();
  return <ResetForm />;
}
