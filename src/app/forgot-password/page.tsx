import { notFound } from "next/navigation";
import { ForgotForm } from "@/components/account-forms";
import { accountsOn } from "@/lib/accounts/supabase";

export const metadata = { title: "Reset your password · Sprung Back" };

export default function ForgotPage() {
  if (!accountsOn()) notFound();
  return <ForgotForm />;
}
