import { notFound, redirect } from "next/navigation";
import { LoginForm } from "@/components/account-forms";
import { accountsOn } from "@/lib/accounts/supabase";
import { currentAccount } from "@/lib/profiles/registry";

export const metadata = { title: "Log in · Sprung Back" };

export default async function LoginPage({ searchParams }: { searchParams: Promise<{ confirmed?: string }> }) {
  if (!accountsOn()) notFound();
  if (await currentAccount()) redirect("/");
  return <LoginForm confirmed={(await searchParams).confirmed === "1"} />;
}
