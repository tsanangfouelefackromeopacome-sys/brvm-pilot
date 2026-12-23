import type { SplitEvent } from "@/lib/finance/splits";

export interface SecurityOption {
  id: string;
  symbol: string;
  name: string;
  lastPrice: number | null;
  priceIsDemo: boolean;
  /** Fractionnements publiés par la BRVM, pour signaler la conversion d'une transaction antérieure */
  splits?: SplitEvent[];
}

export interface PortfolioOption {
  id: string;
  name: string;
}

export interface EditableTransaction {
  id: string;
  portfolioId: string;
  securityId: string;
  side: "achat" | "vente";
  date: string;
  quantity: number;
  unitPrice: number;
  fees: number;
  broker: string | null;
  notes: string | null;
}
