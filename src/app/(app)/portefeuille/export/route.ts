import { createClient } from "@/lib/supabase/server";

/** Échappe une cellule CSV et neutralise l'injection de formules (=, +, -, @). */
function cell(value: unknown): string {
  let s = value == null ? "" : String(value);
  if (/^[=+\-@\t\r]/.test(s)) s = `'${s}`;
  return /[";\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
}

export async function GET(request: Request) {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return new Response("Non authentifié", { status: 401 });

  const portfolioId = new URL(request.url).searchParams.get("p");
  let query = supabase
    .from("transactions")
    .select("trade_date, side, quantity, unit_price, fees, broker, notes, portfolios(name), securities(symbol, companies(name))")
    .order("trade_date")
    .limit(10000);
  if (portfolioId && /^[0-9a-f-]{36}$/i.test(portfolioId)) query = query.eq("portfolio_id", portfolioId);
  const { data, error } = await query;
  if (error) return new Response("Erreur lors de l'export", { status: 500 });

  const header = ["Date", "Opération", "Symbole", "Société", "Quantité", "Prix unitaire (FCFA)", "Frais (FCFA)", "Montant total (FCFA)", "SGI", "Portefeuille", "Notes"];
  const lines = (data ?? []).map((t) => {
    const gross = t.quantity * t.unit_price;
    const total = t.side === "achat" ? gross + t.fees : gross - t.fees;
    return [
      t.trade_date,
      t.side,
      t.securities?.symbol,
      t.securities?.companies?.name,
      t.quantity,
      String(t.unit_price).replace(".", ","),
      String(t.fees).replace(".", ","),
      String(Math.round(total * 100) / 100).replace(".", ","),
      t.broker,
      t.portfolios?.name,
      t.notes,
    ]
      .map(cell)
      .join(";");
  });
  // BOM UTF-8 pour une ouverture correcte des accents dans Excel ; séparateur « ; » (usage francophone)
  const csv = "﻿" + [header.join(";"), ...lines].join("\r\n");
  return new Response(csv, {
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": `attachment; filename="brvm-pilot-transactions-${new Date().toISOString().slice(0, 10)}.csv"`,
      "Cache-Control": "private, no-store",
    },
  });
}
