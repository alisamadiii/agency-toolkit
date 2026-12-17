import { eq } from "drizzle-orm";
import { db } from "@/db";
import { clientLogos } from "@/db/schema";

/** Client logos live in the database: a clean 128 PNG made by the worker. The proxy keeps this behind sign-in. */
export async function GET(_: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!/^[0-9a-f-]{36}$/.test(id)) return new Response(null, { status: 404 });
  const [logo] = await db.select({ png: clientLogos.png }).from(clientLogos).where(eq(clientLogos.clientId, id));
  if (!logo) return new Response(null, { status: 404 });
  return new Response(new Uint8Array(logo.png), {
    headers: { "content-type": "image/png", "cache-control": "private, max-age=31536000, immutable", "x-content-type-options": "nosniff", "content-security-policy": "default-src 'none'" },
  });
}
