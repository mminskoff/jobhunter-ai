import type { Metadata } from "next";
import Link from "next/link";
import "./globals.css";

export const metadata: Metadata = { title: "JobHunter AI", description: "Local job search and resume tailoring" };

const NAV = [
  ["/", "Overview"],
  ["/jobs", "Jobs"],
  ["/jobs/new", "Add job"],
  ["/companies", "Companies"],
  ["/studio", "Resume Studio"],
  ["/applications", "Applications"],
  ["/settings", "Settings"],
];

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body className="min-h-screen">
        <div className="flex min-h-screen">
          <nav className="w-48 shrink-0 border-r border-zinc-200 bg-white px-3 py-5 sticky top-0 h-screen" aria-label="Main">
            <Link href="/" className="block px-2 mb-6">
              <div className="text-[15px] font-bold text-[#1d4a91]">JobHunter AI</div>
              <div className="text-[11px] text-zinc-500">local · private</div>
            </Link>
            <ul className="space-y-0.5">
              {NAV.map(([href, label]) => (
                <li key={href}>
                  <Link href={href} className="block rounded-md px-2 py-1.5 text-sm text-zinc-700 hover:bg-zinc-100">
                    {label}
                  </Link>
                </li>
              ))}
            </ul>
          </nav>
          <main className="flex-1 min-w-0 px-8 py-6">{children}</main>
        </div>
      </body>
    </html>
  );
}
