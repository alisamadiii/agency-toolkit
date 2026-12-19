import type { Metadata, Viewport } from "next";
import { cookies } from "next/headers";
import "./globals.css";

export const metadata: Metadata = {
  title: "SEO Team",
  robots: { index: false, follow: false },
};
export const viewport: Viewport = {
  themeColor: [{ media: "(prefers-color-scheme: light)", color: "#fafaf9" }, { media: "(prefers-color-scheme: dark)", color: "#121110" }],
};

/** Before the first paint: no saved choice yet, so follow the system. Keeps dark from flashing light. */
const FOLLOW_SYSTEM = `if(!document.documentElement.dataset.theme&&matchMedia("(prefers-color-scheme: dark)").matches)document.documentElement.dataset.theme="dark"`;

export default async function RootLayout({ children }: { children: React.ReactNode }) {
  // The theme button saves "light" or "dark" in a cookie, so the server renders the right one.
  const saved = (await cookies()).get("theme")?.value;
  const theme = saved === "dark" || saved === "light" ? saved : undefined;
  return (
    <html lang="en" data-theme={theme} suppressHydrationWarning>
      <head>{!theme && <script dangerouslySetInnerHTML={{ __html: FOLLOW_SYSTEM }} />}</head>
      <body>{children}</body>
    </html>
  );
}
