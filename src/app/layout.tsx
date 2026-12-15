import type { Metadata } from "next";
import "@fontsource/inter/400.css";
import "@fontsource/inter/500.css";
import "@fontsource/inter/600.css";
import "@fontsource/inter/700.css";
import "./globals.css";
import { AppSidebar } from "@/components/app-sidebar";
import { TooltipProvider } from "@/components/ui/tooltip";
import { llmConfigured } from "@/lib/settings";
import { spendSummary, usd } from "@/lib/spend";

export const dynamic = "force-dynamic";

export const metadata: Metadata = { title: "JobHunter AI", description: "Local job search and resume tailoring" };

export default async function RootLayout({ children }: { children: React.ReactNode }) {
  const spend = llmConfigured() ? await spendSummary().then((x) => usd(x.month)).catch(() => null) : null;
  return (
    <html lang="en">
      <body className="min-h-screen">
        <TooltipProvider delayDuration={200}>
          <div className="flex min-h-screen">
            <AppSidebar llm={llmConfigured()} spend={spend} />
            <main className="min-w-0 flex-1 px-6 py-8 lg:px-12 lg:py-10"><div className="mx-auto w-full max-w-7xl">{children}</div></main>
          </div>
        </TooltipProvider>
      </body>
    </html>
  );
}
