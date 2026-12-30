/**
 * Résumé d'une séance rédigé par l'IA, à partir des seuls chiffres du bilan, puis contrôlé :
 *   1. chaque nombre du texte doit figurer dans les données fournies ;
 *   2. un pourcentage doit être celui d'une valeur, d'un indice, d'un secteur ou de la
 *      capitalisation, et appartenir à la valeur nommée dans la phrase ;
 *   3. le sens (hausse / baisse) écrit autour d'un pourcentage doit être le bon ;
 *   4. les décomptes « N en hausse / en baisse / stables » doivent être exacts ;
 *   5. aucun code de valeur inconnu, aucune explication de cause, aucune prévision, aucun conseil.
 * Un texte refusé est redemandé une fois avec la raison ; sinon le résumé type (sans IA) est utilisé.
 */
import {
  companyName,
  fmtAmountText,
  fmtNum,
  fmtPct,
  longDate,
  numbersIn,
  type DailyReportData,
} from "./reports";

export const DAILY_AI_SYSTEM_PROMPT = `Tu rédiges le résumé d'une séance de la Bourse Régionale des Valeurs Mobilières (BRVM) pour BRVM PILOT, une plateforme éducative francophone. Ton style : celui d'un journaliste financier clair et pédagogue, lisible par un débutant.

Règles absolues :
- Utilise UNIQUEMENT les chiffres fournis dans les données. N'invente aucun chiffre, aucune date, aucun nom.
- Recopie les nombres exactement comme ils sont écrits (même virgule, mêmes décimales). N'effectue aucun calcul, n'arrondis pas, ne compare pas deux chiffres par une différence.
- Écris chaque pourcentage juste après le nom de la valeur, de l'indice ou du secteur auquel il appartient, dans la même phrase (jamais « respectivement »).
- Respecte le sens : une variation précédée de « + » est une hausse, une variation précédée de « − » est une baisse.
- N'explique jamais une variation (pas de « grâce à », « porté par », « en raison de », « suite à ») et ne fais aucune prévision.
- Aucun conseil d'investissement : jamais d'invitation à acheter, vendre ou conserver un titre.
- Pas de superlatifs exagérés, pas d'émojis, pas de titre, pas de liste à puces, ne cite pas la source.

Réponds uniquement par un objet JSON : {"resume": "2 ou 3 paragraphes séparés par une ligne vide, 90 à 220 mots"}
Premier paragraphe : les indices. Deuxième : hausses, baisses et échanges. Troisième (facultatif) : les plus fortes variations et la valeur la plus échangée.`;

/** Phrase finale ajoutée par l'application (jamais rédigée par l'IA). */
export function dailySourceLine(d: DailyReportData) {
  return d.provisional
    ? "Chiffres publiés par la BRVM en fin de séance, confirmés ensuite par le Bulletin Officiel de la Cote."
    : `Source : Bulletin Officiel de la Cote${d.bocNumber ? ` n° ${d.bocNumber}` : ""} de la BRVM.`;
}

/** Données fournies à l'IA, nombres déjà écrits à la française. */
export function dailyFacts(d: DailyReportData): string {
  const lines: string[] = [];
  const stock = (m: DailyReportData["gainers"][number]) =>
    `${companyName(m.name)} (${m.symbol})`;
  lines.push(`Séance du ${longDate(d.date)}`);
  for (const i of d.indices)
    lines.push(
      `Indice ${i.name} : ${fmtNum(i.value, 2)} points, variation de la séance ${i.changePct === null ? "non publiée" : fmtPct(i.changePct)}`,
    );
  if (d.sectors.length)
    lines.push(
      `Indices sectoriels (variation de la séance) : ${d.sectors.map((s) => `${s.name} ${fmtPct(s.changePct)}`).join(" ; ")}`,
    );
  // Chiffres provisoires de brvm.org : les actions sans échange comptent parmi les stables,
  // le total est alors celui des actions cotées, pas celui des actions échangées.
  const counted = d.up + d.down + d.flat;
  lines.push(
    d.traded !== null && d.traded !== counted
      ? `Actions cotées : ${counted} (dont ${d.traded} échangées) ; en hausse : ${d.up} ; en baisse : ${d.down} ; stables, échangées ou non : ${d.flat}`
      : `Titres échangés : ${counted} ; en hausse : ${d.up} ; en baisse : ${d.down} ; stables : ${d.flat}`,
  );
  if (d.tradedValue)
    lines.push(
      `Valeur totale échangée (actions) : ${fmtAmountText(d.tradedValue)}${d.volume ? ` ; titres échangés : ${fmtNum(d.volume)}` : ""}`,
    );
  if (d.capitalisation)
    lines.push(
      `Capitalisation des actions : ${fmtAmountText(d.capitalisation)}${d.capitalisationChangePct !== null ? `, variation de la séance ${fmtPct(d.capitalisationChangePct)}` : ""}`,
    );
  lines.push("Plus fortes hausses de la séance :");
  d.gainers.forEach((m, k) =>
    lines.push(
      `  ${k + 1}. ${stock(m)} : ${fmtPct(m.changePct)}, cours de clôture ${fmtNum(m.close ?? 0)} FCFA`,
    ),
  );
  lines.push("Plus fortes baisses de la séance :");
  d.losers.forEach((m, k) =>
    lines.push(
      `  ${k + 1}. ${stock(m)} : ${fmtPct(m.changePct)}, cours de clôture ${fmtNum(m.close ?? 0)} FCFA`,
    ),
  );
  if (d.mostTraded.length) {
    lines.push("Valeurs les plus échangées :");
    d.mostTraded.forEach((m, k) =>
      lines.push(
        `  ${k + 1}. ${stock(m)} : ${fmtAmountText(m.tradedValue ?? 0)} échangés, variation ${fmtPct(m.changePct)}`,
      ),
    );
  }
  lines.push(
    d.provisional
      ? "Statut : chiffres provisoires publiés par la BRVM en fin de séance."
      : "Statut : chiffres officiels du Bulletin Officiel de la Cote.",
  );
  return lines.join("\n");
}

interface Entity {
  key: string;
  /** Formes qui désignent l'entité dans une phrase (minuscules) */
  names: string[];
  /** Variation de la séance en %, arrondie à 2 décimales comme dans les données */
  pct: number | null;
}

const lower = (s: string) =>
  s.toLocaleLowerCase("fr").replace(/[\u00a0\u202f]/g, " ");
/** « Industriels » → « industri » : couvre « industriel », « industriels » */
const stem = (s: string) => lower(s).slice(0, Math.max(5, s.length - 2));

function entities(d: DailyReportData): Entity[] {
  const list: Entity[] = [];
  for (const i of d.indices) {
    const short = i.name.replace(/^BRVM\s+/i, "");
    list.push({
      key: `indice:${i.code}`,
      names: [
        lower(i.name),
        ...(short.length >= 5 && /[a-z]/i.test(short) ? [lower(short)] : []),
      ],
      pct: i.changePct,
    });
  }
  for (const s of d.sectors)
    list.push({
      key: `secteur:${s.code}`,
      names: [stem(s.name)],
      pct: s.changePct,
    });
  const seen = new Set<string>();
  for (const m of [...d.gainers, ...d.losers, ...d.mostTraded]) {
    if (seen.has(m.symbol)) continue;
    seen.add(m.symbol);
    list.push({
      key: `titre:${m.symbol}`,
      names: [lower(m.symbol), lower(companyName(m.name))],
      pct: m.changePct,
    });
  }
  if (d.capitalisation)
    list.push({
      key: "capitalisation",
      names: ["capitalisation"],
      pct: d.capitalisationChangePct,
    });
  return list;
}

const UP_RE =
  /(\bhausses?\b|\bprogress\w*|\bgagn\w*|\bavanc\w*|\bgrimp\w*|\bbondi\w*|\bmonte(?:nt)?\b|\bmonté\w*|\brebond\w*|\bappréci\w*)/i;
const DOWN_RE =
  /(\bbaiss\w*|\brecul\w*|\bperd\w*|\bpertes?\b|\bcèd\w*|\bcéd\w*|\bchut\w*|\brepli\w*|\bglisse\w*|\bfléchi\w*|\beffrit\w*|\bdévisse\w*|\bdécroch\w*|\blâch\w*|\bdéprécia\w*|\brégress\w*)/i;
const CAUSE_RE =
  /\b(grâce (?:à|au|aux)|à cause|en raison|suite (?:à|au|aux)|du fait|porté(?:e|s|es)? par|tiré(?:e|s|es)? par|sous l'effet|s'expliqu\w*|expliqu\w*|en réaction|après l'annonce|sur fond|dans le sillage)\b/i;
const FORECAST_RE =
  /\b(devrai(?:t|ent)|pourrai(?:t|ent)|prévoi\w*|prévisi\w*|anticip\w*|perspectives?|à l'avenir|prochaines? séances?|dans les jours)\b/i;
const ADVICE_RE =
  /\b(achetez|vendez|achat recommandé|nous (?:vous )?(?:conseillons|recommandons)|il faut (?:acheter|vendre)|opportunité d'achat|à acheter|à vendre|à privilégier|à éviter|conserver)\b/i;
const PCT_RE = /([+−-]?)\s?(\d+(?:[\s\u00a0\u202f]\d{3})*(?:[.,]\d+)?)\s?%/g;
const COUNT_RE =
  /(\d+)\s+(?:titres?\s+|valeurs?\s+|actions?\s+)?(?:(?:sont|ont|est|a)\s+)?(?:(?:restés?|restées?|terminé|clôturé)\s+)?(?:en\s+)?(hausses?|progress\w*|baisses?|recul\w*|repli\w*|stables?|inchang\w*)/gi;
const SYMBOL_RE = /\b[A-Z]{4,6}\b/g;
const NOT_SYMBOLS = new Set([
  "BRVM",
  "FCFA",
  "UEMOA",
  "BCEAO",
  "CREPMF",
  "OPCVM",
]);

const norm = (n: string) =>
  n.replace(/[\s\u00a0\u202f]/g, "").replace(".", ",");
const sign = (v: number) => (v > 0 ? 1 : v < 0 ? -1 : 0);

function direction(text: string): 1 | -1 | 0 {
  const up = UP_RE.test(text);
  const down = DOWN_RE.test(text);
  return up && !down ? 1 : down && !up ? -1 : 0;
}

/** Contrôle du texte de l'IA. Renvoie le résumé accepté (sans la phrase de source) ou la raison du refus. */
export function parseDailyAiText(
  raw: string,
  d: DailyReportData,
  facts: string,
): { summary: string } | { error: string } {
  const match = raw.match(/\{[\s\S]*\}/);
  if (!match) return { error: "réponse sans JSON" };
  let parsed: unknown;
  try {
    parsed = JSON.parse(match[0]);
  } catch {
    return { error: "JSON illisible" };
  }
  const summary =
    typeof (parsed as { resume?: unknown }).resume === "string"
      ? (parsed as { resume: string }).resume.trim().replace(/\n{3,}/g, "\n\n")
      : "";
  if (summary.length < 350 || summary.length > 2200)
    return { error: "résumé de longueur inattendue" };
  if (ADVICE_RE.test(summary)) return { error: "formulation de conseil" };
  if (CAUSE_RE.test(summary))
    return { error: "explication de cause (interdite)" };
  if (FORECAST_RE.test(summary)) return { error: "prévision (interdite)" };

  const allowed = new Set(numbersIn(facts));
  const unknown = numbersIn(summary).filter((n) => !allowed.has(n));
  if (unknown.length)
    return {
      error: `nombres absents des données : ${[...new Set(unknown)].slice(0, 5).join(", ")}`,
    };

  // Codes des valeurs du bilan, et mots en capitales recopiés des données (noms de sociétés
  // écrits en capitales : SODECI, NSIA, SOGB…) ; tout autre code est refusé.
  const known = new Set([
    ...[...d.gainers, ...d.losers, ...d.mostTraded].map((m) => m.symbol),
    ...(facts.match(SYMBOL_RE) ?? []),
  ]);
  const strange = (summary.match(SYMBOL_RE) ?? []).filter(
    (s) => !known.has(s) && !NOT_SYMBOLS.has(s),
  );
  if (strange.length)
    return { error: `valeur absente des données : ${strange[0]}` };

  const list = entities(d);
  const owners = new Map<string, Entity[]>();
  for (const e of list) {
    if (e.pct === null) continue;
    const k = norm(fmtNum(Math.abs(e.pct), 2));
    owners.set(k, [...(owners.get(k) ?? []), e]);
  }
  const counts: Record<"up" | "down" | "flat", number> = {
    up: d.up,
    down: d.down,
    flat: d.flat,
  };

  const separator = /[,;:](?=\s)|\s(?:tandis que|alors que|mais|contre)\s/gi;
  for (const sentence of summary.split(/(?<=[.!?])\s+/)) {
    const s = lower(sentence);
    // Positions des noms cités dans la phrase
    const marks: { at: number; e: Entity }[] = [];
    for (const e of list) {
      for (const n of e.names) {
        if (!n) continue;
        for (let i = s.indexOf(n); i >= 0; i = s.indexOf(n, i + n.length))
          marks.push({ at: i, e });
      }
    }
    marks.sort((a, b) => a.at - b.at);
    const cuts = [
      0,
      ...[...sentence.matchAll(separator)].map((m) => m.index!),
      sentence.length,
    ];
    const clauseAt = (at: number) => {
      const from = Math.max(...cuts.filter((c) => c <= at));
      const to = Math.min(...cuts.filter((c) => c > at));
      return sentence.slice(from, to);
    };
    const sentenceDir = direction(sentence);

    for (const m of sentence.matchAll(PCT_RE)) {
      const at = m.index!;
      const n = norm(m[2]);
      const own = owners.get(n) ?? [];
      if (!own.length)
        return { error: `pourcentage sans valeur correspondante : ${m[2]} %` };
      // Le pourcentage appartient au nom écrit juste avant lui (ou juste après en début de phrase)
      const near =
        marks.filter((x) => x.at < at).at(-1) ?? marks.find((x) => x.at > at);
      if (near && !own.includes(near.e))
        return { error: `pourcentage attribué à une autre valeur : ${m[2]} %` };
      const explicit = m[1] === "+" ? 1 : m[1] ? -1 : 0;
      const dir = explicit || direction(clauseAt(at)) || sentenceDir;
      if (!dir) continue;
      const pool = near ? [near.e] : own;
      if (pool.every((e) => sign(e.pct!) !== dir))
        return { error: `sens de variation inversé : ${m[2]} %` };
    }

    for (let k = 0; k + 1 < cuts.length; k++) {
      // « BRVM 30 progresse » n'est pas un décompte de titres
      const countable = lower(sentence.slice(cuts[k], cuts[k + 1])).replace(
        /brvm[\s-]*\d+/g,
        " ",
      );
      for (const m of countable.matchAll(COUNT_RE)) {
        const word = lower(m[2]);
        const kind = /^(hausse|progress)/.test(word)
          ? "up"
          : /^(baisse|recul|repli)/.test(word)
            ? "down"
            : "flat";
        if (Number(m[1]) !== counts[kind])
          return { error: `décompte inexact : « ${m[0].trim()} »` };
      }
    }
  }
  return { summary };
}
