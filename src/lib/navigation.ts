import {
  BookOpen,
  Bot,
  Calculator,
  ChartCandlestick,
  Coins,
  Crown,
  GraduationCap,
  LayoutDashboard,
  MonitorPlay,
  Newspaper,
  ShieldCheck,
  Sparkles,
  Star,
  UserCog,
  Wallet,
  type LucideIcon,
} from "lucide-react";

export interface NavItem {
  href: string;
  label: string;
  icon: LucideIcon;
  adminOnly?: boolean;
}

export interface NavSection {
  title: string;
  items: NavItem[];
}

export const NAV_SECTIONS: NavSection[] = [
  {
    title: "Investir",
    items: [
      { href: "/tableau-de-bord", label: "Tableau de bord", icon: LayoutDashboard },
      { href: "/marche", label: "Marché BRVM", icon: ChartCandlestick },
      { href: "/ma-selection", label: "Ma sélection", icon: Star },
      { href: "/portefeuille", label: "Portefeuille", icon: Wallet },
      { href: "/dividendes", label: "Dividendes", icon: Coins },
      { href: "/outils", label: "Outils", icon: Calculator },
    ],
  },
  {
    title: "Apprendre",
    items: [
      { href: "/inspiration", label: "BRVM Inspiration", icon: Sparkles },
      { href: "/academie", label: "Académie", icon: GraduationCap },
      { href: "/videotheque", label: "Vidéos BRVM", icon: MonitorPlay },
      { href: "/assistant", label: "Assistant PILOT IA", icon: Bot },
      { href: "/actualites", label: "Actualités", icon: Newspaper },
    ],
  },
  {
    title: "Compte",
    items: [
      { href: "/ebook", label: "Ebook « La BRVM pour les Nuls »", icon: BookOpen },
      { href: "/abonnement", label: "Offres et abonnement", icon: Crown },
      { href: "/profil", label: "Profil et paramètres", icon: UserCog },
      { href: "/admin", label: "Administration", icon: ShieldCheck, adminOnly: true },
    ],
  },
];

/** Raccourcis de la barre de navigation mobile (le reste est dans le menu). */
export const MOBILE_TABS: NavItem[] = [
  { href: "/tableau-de-bord", label: "Accueil", icon: LayoutDashboard },
  { href: "/marche", label: "Marché", icon: ChartCandlestick },
  { href: "/portefeuille", label: "Portefeuille", icon: Wallet },
  { href: "/academie", label: "Académie", icon: GraduationCap },
];

export function isActivePath(pathname: string, href: string) {
  return pathname === href || pathname.startsWith(`${href}/`);
}
