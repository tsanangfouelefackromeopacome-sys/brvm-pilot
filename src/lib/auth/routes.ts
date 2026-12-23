/** Préfixes des espaces privés (connexion requise). */
export const PROTECTED_PREFIXES = [
  "/tableau-de-bord",
  "/marche",
  "/ma-selection",
  "/portefeuille",
  "/dividendes",
  "/outils",
  "/inspiration",
  "/academie",
  "/videotheque",
  "/assistant",
  "/actualites",
  "/notifications",
  "/profil",
  "/abonnement",
  "/admin",
  "/bienvenue",
];

/** Pages d'authentification (redirigées vers le tableau de bord si déjà connecté). */
export const AUTH_PAGES = ["/connexion", "/inscription", "/mot-de-passe-oublie"];

export function isProtectedPath(path: string) {
  return PROTECTED_PREFIXES.some((p) => path === p || path.startsWith(`${p}/`));
}

export function isAuthPagePath(path: string) {
  return AUTH_PAGES.includes(path);
}

/** Empêche les redirections ouvertes : n'accepte que des chemins internes. */
export function safeRedirectPath(value: string | null | undefined, fallback = "/tableau-de-bord") {
  if (!value || typeof value !== "string") return fallback;
  if (!value.startsWith("/") || value.startsWith("//") || value.startsWith("/\\")) return fallback;
  return value;
}
