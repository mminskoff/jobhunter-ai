import type { Metadata } from "next";
import "@fontsource/inter/400.css";
import "@fontsource/inter/500.css";
import "@fontsource/inter/600.css";
import "@fontsource/inter/700.css";
import "./globals.css";
import { AppSidebar } from "@/components/app-sidebar";
import { TooltipProvider } from "@/components/ui/tooltip";
import { llmConfigured } from "@/lib/settings";

export const metadata: Metadata = { title: "JobHunter AI", description: "Local job search and resume tailoring" };

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body className="min-h-screen">
        <TooltipProvider delayDuration={200}>
          <div className="flex min-h-screen">
            <AppSidebar llm={llmConfigured()} spend={null} />
            <main className="min-w-0 flex-1 px-10 py-8">{children}</main>
          </div>
        </TooltipProvider>
      </body>
    </html>
  );
}
