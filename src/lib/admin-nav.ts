/** Navigation de l'espace d'administration (uniquement des pages existantes). */
export const ADMIN_NAV = [
  { href: "/admin", label: "Vue d'ensemble", exact: true },
  { href: "/admin/utilisateurs", label: "Utilisateurs" },
  { href: "/admin/paiements", label: "Paiements" },
  { href: "/admin/messages", label: "Messages" },
  { href: "/admin/avis", label: "Avis" },
  { href: "/admin/acteurs", label: "Acteurs agréés" },
  { href: "/admin/notifications", label: "Notifications" },
  { href: "/admin/inspiration", label: "Inspiration" },
  { href: "/admin/actualites", label: "Actualités" },
  { href: "/admin/bilans", label: "Bilans du marché" },
  { href: "/admin/comptes", label: "Comptes des sociétés" },
  { href: "/admin/academie", label: "Académie" },
  { href: "/admin/videotheque", label: "Vidéothèque" },
  { href: "/admin/ebook", label: "Ebook" },
  { href: "/admin/sources", label: "Sources" },
  { href: "/admin/journal", label: "Journal" },
] as const;

export const INSPIRATION_ADMIN_NAV = [
  { href: "/admin/inspiration", label: "Publications", exact: true },
  { href: "/admin/inspiration/citations", label: "Citations" },
  { href: "/admin/inspiration/lexique", label: "Lexique" },
  { href: "/admin/inspiration/videos", label: "Vidéos" },
] as const;
