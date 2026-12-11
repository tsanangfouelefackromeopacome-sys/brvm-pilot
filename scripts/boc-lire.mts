/**
 * Lecture d'un BOC en local, sans base de données : utile pour vérifier un nouveau format.
 *   npx tsx scripts/boc-lire.mts chemin/vers/boc_AAAAMMJJ.pdf [--json]
 */
import { readFileSync } from "node:fs";
import { extractPdfPages } from "../src/lib/market/boc/pdf";
import { parseBoc, validateBoc } from "../src/lib/market/boc/parse";

const file = process.argv[2];
if (!file) {
  console.error("Usage : npx tsx scripts/boc-lire.mts boc.pdf [--json]");
  process.exit(1);
}
const pages = await extractPdfPages(new Uint8Array(readFileSync(file)));
if (process.argv.includes("--pages")) {
  console.log(JSON.stringify(pages));
  process.exit(0);
}
const data = parseBoc(pages);
if (process.argv.includes("--json")) console.log(JSON.stringify(data, null, 2));
else {
  console.log(`Séance ${data.sessionDate} · n° ${data.number} · ${data.quotes.length} actions · ${data.indices.length} indices`);
  console.log("Marché :", data.market);
  for (const i of data.indices) console.log(`  ${i.code.padEnd(28)} ${i.value} (${i.changePct} % · ${i.ytdChangePct} % an)`);
  for (const q of data.quotes)
    console.log(
      `  ${q.symbol.padEnd(6)} ${String(q.sectorCode).padEnd(4)} ${q.name.slice(0, 28).padEnd(28)} ${q.previousClose} → ${q.close ?? "SP"} (${q.changePct} %) vol ${q.volume} val ${q.tradedValue} réf ${q.referencePrice} an ${q.ytdChangePct} div ${q.lastDividendNet}@${q.lastDividendDate} rdt ${q.netYield} per ${q.per}`,
    );
}
const problems = validateBoc(data);
console.log(problems.length ? `\n❌ ${problems.length} anomalie(s) :\n- ${problems.join("\n- ")}` : "\n✅ Bulletin cohérent");
