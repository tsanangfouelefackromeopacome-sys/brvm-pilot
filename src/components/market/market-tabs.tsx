import { SubNav } from "@/components/common/sub-nav";

const MARKET_TABS = [
  { href: "/marche", label: "Actions et indices", exact: true },
  { href: "/marche/obligations", label: "Obligations" },
  { href: "/marche/opcvm", label: "OPCVM" },
  { href: "/marche/bilans", label: "Bilans en image" },
] as const;

/** Onglets du marché : actions et indices / obligations / OPCVM / bilans en image. */
export function MarketTabs() {
  return <SubNav items={MARKET_TABS} label="Rubriques du marché" />;
}
