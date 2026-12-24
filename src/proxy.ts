import type { NextRequest } from "next/server";
import { buildCsp, generateNonce } from "@/lib/security/csp";
import { updateSession } from "@/lib/supabase/proxy";

export async function proxy(request: NextRequest) {
  // Nonce CSP par requête : Next.js l'applique à ses scripts, et la mise en page
  // racine le transmet au script de thème (voir src/lib/security/csp.ts).
  const nonce = generateNonce();
  const dev = process.env.NODE_ENV !== "production";
  const csp = buildCsp(nonce, { dev, supabaseUrl: process.env.NEXT_PUBLIC_SUPABASE_URL, https: !dev && request.nextUrl.protocol === "https:" });
  request.headers.set("x-nonce", nonce);
  request.headers.set("Content-Security-Policy", csp);

  const response = await updateSession(request);
  response.headers.set("Content-Security-Policy", csp);
  return response;
}

export const config = {
  matcher: [
    // Toutes les routes sauf les fichiers statiques, images et webhooks/cron (authentifiés autrement)
    "/((?!_next/static|_next/image|favicon.ico|images/|media/|api/cron|api/webhooks|.*\\.(?:svg|png|jpg|jpeg|gif|webp|ico)$).*)",
  ],
};
