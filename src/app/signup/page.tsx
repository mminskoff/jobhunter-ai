import { notFound, redirect } from "next/navigation";
import { SignupForm } from "@/components/account-forms";
import { accountsOn } from "@/lib/accounts/supabase";
import { getProfile } from "@/lib/profile/store";
import { currentAccount } from "@/lib/profiles/registry";

export const metadata = { title: "Add a login · Sprung Back" };

export default async function SignupPage({ searchParams }: { searchParams: Promise<{ welcome?: string }> }) {
  if (!accountsOn()) notFound();
  if (await currentAccount()) redirect("/");
  const email = await getProfile().then((p) => p?.contact.email ?? "").catch(() => "");
  return <SignupForm initialEmail={email} welcome={(await searchParams).welcome === "1"} />;
}
