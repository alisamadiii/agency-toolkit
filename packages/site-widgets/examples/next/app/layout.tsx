import { SiteWidgets, SiteWidgetsHead } from "site-widgets/next";
import { widgets } from "./widgets";

export const metadata = { title: "site-widgets · Next.js" };

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <head>
        <SiteWidgetsHead {...widgets} />
      </head>
      <body style={{ margin: 0, fontFamily: "system-ui, sans-serif" }}>
        {children}
        <SiteWidgets {...widgets} />
      </body>
    </html>
  );
}
