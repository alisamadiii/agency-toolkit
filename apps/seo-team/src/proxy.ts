import { NextResponse, type NextRequest } from "next/server";
import { readSession, SESSION_COOKIE } from "@/lib/session";

/** Every page needs sign-in, except the sign-in page and the files it shows. */
export async function proxy(req: NextRequest) {
  const ok = await readSession(process.env.SESSION_SECRET ?? "", req.cookies.get(SESSION_COOKIE)?.value).catch(() => false);
  if (ok) return NextResponse.next();
  if (req.nextUrl.pathname.startsWith("/api/")) return NextResponse.json({ error: "Sign in first" }, { status: 401 });
  const url = req.nextUrl.clone();
  url.pathname = "/sign-in";
  url.search = "";
  return NextResponse.redirect(url);
}

export const config = {
  matcher: ["/((?!sign-in|api/health|_next/static|_next/image|emoji/|robots.txt|favicon.ico|icon.svg).*)"],
};
