import { createServerClient } from "@supabase/ssr";
import { NextResponse, type NextRequest } from "next/server";
import type { Database } from "./database.types";
import { publicSupabaseEnv } from "./public-env";
import { isProtectedPath, isAuthPagePath } from "@/lib/auth/routes";

/**
 * Rafraîchit la session Supabase à chaque requête et applique une vérification
 * « optimiste » des routes privées. L'autorisation réelle est refaite côté
 * serveur (requireUser / requireAdmin) et en base (RLS).
 */
export async function updateSession(request: NextRequest) {
  let response = NextResponse.next({ request });
  const { url, key } = publicSupabaseEnv();

  const supabase = createServerClient<Database>(url, key, {
    cookies: {
      getAll() {
        return request.cookies.getAll();
      },
      setAll(cookiesToSet, headers) {
        cookiesToSet.forEach(({ name, value }) => request.cookies.set(name, value));
        response = NextResponse.next({ request });
        cookiesToSet.forEach(({ name, value, options }) => response.cookies.set(name, value, options));
        Object.entries(headers ?? {}).forEach(([k, v]) => response.headers.set(k, v));
      },
    },
  });

  // Ne rien exécuter entre createServerClient et getClaims (recommandation Supabase).
  const { data } = await supabase.auth.getClaims();
  const isAuthenticated = Boolean(data?.claims?.sub);
  const path = request.nextUrl.pathname;

  if (!isAuthenticated && isProtectedPath(path)) {
    const loginUrl = request.nextUrl.clone();
    loginUrl.pathname = "/connexion";
    loginUrl.search = `?suivant=${encodeURIComponent(path + request.nextUrl.search)}`;
    return copyCookies(response, NextResponse.redirect(loginUrl));
  }

  if (isAuthenticated && isAuthPagePath(path)) {
    // Un jeton encore valide peut appartenir à une session supprimée (compte supprimé,
    // déconnexion depuis un autre appareil, base réinitialisée). On vérifie auprès du
    // serveur d'authentification avant de rediriger, sinon les pages privées renvoient
    // vers /connexion et /connexion vers le tableau de bord, sans fin.
    const { data: verified } = await supabase.auth.getUser();
    if (!verified.user) {
      await supabase.auth.signOut({ scope: "local" });
      return response;
    }
    const dashboardUrl = request.nextUrl.clone();
    dashboardUrl.pathname = "/tableau-de-bord";
    dashboardUrl.search = "";
    return copyCookies(response, NextResponse.redirect(dashboardUrl));
  }

  return response;
}

function copyCookies(from: NextResponse, to: NextResponse) {
  from.cookies.getAll().forEach((c) => to.cookies.set(c));
  return to;
}
