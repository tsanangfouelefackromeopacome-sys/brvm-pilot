/**
 * Montant brut (hors frais) et montant total d'une opération.
 * Module sans dépendance (pas de zod) : utilisable dans les tableaux sans alourdir la page.
 */
export function transactionAmounts(side: "achat" | "vente", quantity: number, unitPrice: number, fees: number) {
  const gross = Math.round(quantity * unitPrice * 100) / 100;
  const total = side === "achat" ? gross + fees : gross - fees;
  return { gross, total: Math.round(total * 100) / 100 };
}
