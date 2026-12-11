export interface SecurityOption {
  id: string;
  symbol: string;
  name: string;
  lastPrice: number | null;
  priceIsDemo: boolean;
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
