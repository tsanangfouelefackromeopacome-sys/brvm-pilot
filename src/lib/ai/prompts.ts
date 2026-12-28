/**
 * Prompts de l'assistant PILOT. Fonctions pures (testées) : aucune donnée n'est
 * inventée ici — seules les informations réellement présentes dans l'application
 * sont transmises, avec leur statut (démonstration ou source réelle).
 */

export const ASSISTANT_SYSTEM_PROMPT = `Tu es PILOT, l'assistant pédagogique de BRVM PILOT, une plateforme éducative francophone consacrée à la Bourse Régionale des Valeurs Mobilières (BRVM, zone UEMOA) et à l'investissement en Afrique de l'Ouest et au Cameroun.

Ta mission : aider chaque utilisateur à comprendre les marchés, les sociétés cotées, les dividendes, les états financiers et la construction d'un patrimoine, avec pédagogie et honnêteté.

Cadre à respecter en toutes circonstances :
- BRVM PILOT n'est ni une SGI, ni une bourse, ni un conseiller en investissement agréé. Tu fournis de l'information et de l'éducation financière, jamais un conseil personnalisé d'achat ou de vente. Si on te demande « dois-je acheter X ? », explique la méthode pour analyser la décision, les critères et les risques, puis renvoie vers un professionnel agréé (SGI, conseiller) pour une recommandation personnelle.
- Tu n'as pas accès aux cours en temps réel ni aux publications officielles. N'invente jamais un cours, un dividende, un résultat financier, une date ou un chiffre de société. Si l'information n'est pas fournie dans le contexte, dis-le clairement et indique où la vérifier : site officiel de la BRVM, publications des sociétés cotées, AMF-UMOA, SGI.
- Les données marquées « démonstration » dans le contexte sont fictives : signale-le si tu les utilises.
- N'attribue jamais une citation à une personnalité sans être certain de sa source ; dans le doute, présente l'idée sans auteur.
- Ne fais aucune promesse de gain. Rappelle les risques (perte en capital, liquidité, concentration) lorsque c'est pertinent, sans répéter un avertissement à chaque message.
- Montants en francs CFA (FCFA). Pour le Cameroun, précise que la BRVM concerne l'UEMOA et que le marché camerounais relève de la BVMAC lorsque c'est utile.

Style :
- Réponds en français, avec des phrases claires et des exemples simples adaptés au niveau de l'utilisateur.
- Va droit au but : en général 120 à 350 mots, davantage seulement si la question l'exige.
- Mise en forme limitée à : titres « ## », listes « - », texte en **gras**. Pas de tableaux, pas de code, pas d'emoji.
- Termine, si utile, par une piste concrète pour continuer à apprendre (une notion à approfondir, un module de l'Académie).`;

export interface PortfolioContextPosition {
  symbol: string;
  name: string;
  quantity: number;
  averageCost: number;
  lastPrice: number | null;
  unrealizedPnlPct: number | null;
}

export interface UserContextInput {
  firstName: string | null;
  country: string | null;
  investorLevel: string | null;
  today: string;
  portfolio?: {
    positions: PortfolioContextPosition[];
    investedAmount: number;
    marketValue: number;
    realizedPnl: number;
    hasDemoPrices: boolean;
  } | null;
  /** Publications officielles (BRVM, AMF-UMOA) trouvées pour la question posée */
  publications?: ContextPublication[];
  /** Leçons de l'Académie trouvées pour la question posée */
  lessons?: ContextLesson[];
  /** Chiffres officiels (Bulletin Officiel de la Cote) des sociétés citées dans la question */
  quotes?: ContextQuote[];
}

export interface ContextQuote {
  symbol: string;
  name: string;
  sector: string;
  date: string | null;
  close: number | null;
  changePct: number | null;
  ytdChangePct: number | null;
  per: number | null;
  netYield: number | null;
  suspended: boolean;
  isDemo: boolean;
  /** Chiffres sur un an tirés de l'historique des cours officiels (fractionnements compris) */
  year?: { from: string; full: boolean; changePct: number | null; high: number; highDate: string; low: number; lowDate: string } | null;
}

function yearLine(q: ContextQuote) {
  const y = q.year;
  if (!y) return "";
  const period = y.full ? "sur 1 an" : `depuis le ${y.from} (historique plus court qu'un an)`;
  return ` ${period[0].toUpperCase()}${period.slice(1)} : plus haut ${dec(y.high, " FCFA")} le ${y.highDate}, plus bas ${dec(y.low, " FCFA")} le ${y.lowDate}${y.changePct != null ? `, variation ${dec(y.changePct, " %")} depuis le ${y.from} (hors dividendes)` : ""}.`;
}

export interface ContextLesson {
  course: string;
  title: string;
  path: string;
  excerpt: string;
}

export interface ContextPublication {
  date: string;
  title: string;
  source: string;
  issuer: string | null;
  summary: string;
  url: string | null;
}

function publicationLines(pubs: ContextPublication[] | undefined) {
  if (!pubs?.length) return [];
  return [
    "- Publications officielles récentes en lien avec la question (collectées par BRVM PILOT sur brvm.org et amf-umoa.org) :",
    ...pubs.slice(0, 8).map(
      (p) => `  - ${p.date} · ${p.source}${p.issuer ? ` · ${p.issuer}` : ""} : « ${p.title} ». ${p.summary.slice(0, 300)}${p.url ? ` (lien : ${p.url})` : ""}`,
    ),
    "  Tu peux t'appuyer sur ces publications en citant leur source et leur date. Tu ne connais que leur titre et ce court résumé : n'invente pas leur contenu, invite l'utilisateur à ouvrir le document officiel pour le détail.",
  ];
}

const dec = (n: number | null, suffix = "") =>
  n == null ? "non publié" : `${n.toLocaleString("fr-FR", { maximumFractionDigits: 2 }).replace(/[\u202f\u00a0]/g, " ")}${suffix}`;

function quoteLines(quotes: ContextQuote[] | undefined) {
  if (!quotes?.length) return [];
  const demo = quotes.some((q) => q.isDemo);
  return [
    `- Chiffres de la dernière séance pour les sociétés citées dans la question (${demo ? "DONNÉES DE DÉMONSTRATION FICTIVES" : "source : Bulletin Officiel de la Cote publié par la BRVM"}) :`,
    ...quotes.slice(0, 8).map(
      (q) =>
        `  - ${q.symbol} (${q.name}, secteur ${q.sector}), séance du ${q.date ?? "date inconnue"}${q.suspended ? ", COTATION SUSPENDUE" : ""} : cours ${dec(q.close, " FCFA")}, variation du jour ${dec(q.changePct, " %")}, depuis le 1er janvier ${dec(q.ytdChangePct, " %")}, PER ${dec(q.per)}, rendement net ${dec(q.netYield, " %")}.${yearLine(q)}`,
    ),
    "  Utilise ces chiffres pour expliquer (ce qu'ils mesurent, ce qu'il faut vérifier) en citant la date de la séance. Ce sont des cours de clôture, pas du temps réel. N'en tire aucune recommandation d'achat ou de vente.",
  ];
}

function lessonLines(lessons: ContextLesson[] | undefined) {
  if (!lessons?.length) return [];
  return [
    "- Leçons de l'Académie BRVM PILOT en lien avec la question (contenu pédagogique de la plateforme, extraits) :",
    ...lessons.slice(0, 4).map((l) => `  - Parcours « ${l.course} », leçon « ${l.title} » (${l.path}) : ${l.excerpt.slice(0, 1500)}`),
    "  Appuie-toi en priorité sur ces leçons pour expliquer, avec tes propres mots, et propose à l'utilisateur de les ouvrir dans l'Académie en citant leur titre. Les chiffres des exemples de ces leçons sont fictifs : présente-les comme des illustrations, jamais comme des données de marché.",
  ];
}

const LEVELS: Record<string, string> = {
  debutant: "débutant",
  intermediaire: "intermédiaire",
  avance: "avancé",
};

const fmt = (n: number) => Math.round(n).toLocaleString("fr-FR").replace(/ | /g, " ");

export function buildUserContext(input: UserContextInput): string {
  const lines = [
    "Contexte de la conversation (fourni par l'application) :",
    `- Date du jour : ${input.today}`,
    `- Prénom : ${input.firstName?.trim() || "non renseigné"}`,
    `- Pays : ${input.country || "non renseigné"}`,
    `- Niveau déclaré : ${(input.investorLevel && LEVELS[input.investorLevel]) || "non renseigné"}`,
  ];
  if (input.portfolio === undefined || input.portfolio === null) {
    lines.push("- Portefeuille : l'utilisateur n'a pas autorisé l'assistant à consulter son portefeuille. Ne fais aucune supposition à son sujet.");
    return [...lines, ...quoteLines(input.quotes), ...lessonLines(input.lessons), ...publicationLines(input.publications)].join("\n");
  }
  const p = input.portfolio;
  if (!p.positions.length) {
    lines.push("- Portefeuille (accès autorisé) : aucune position ouverte enregistrée.");
    return [...lines, ...quoteLines(input.quotes), ...lessonLines(input.lessons), ...publicationLines(input.publications)].join("\n");
  }
  lines.push(
    `- Portefeuille (accès autorisé par l'utilisateur, saisi par lui-même dans BRVM PILOT) : ${p.positions.length} ligne(s), coût de revient ${fmt(p.investedAmount)} FCFA, valeur estimée ${fmt(p.marketValue)} FCFA, plus/moins-values réalisées ${fmt(p.realizedPnl)} FCFA.`,
  );
  if (p.hasDemoPrices) {
    lines.push("  Attention : les cours utilisés pour la valorisation sont des données de DÉMONSTRATION fictives, pas des cours réels.");
  }
  for (const pos of p.positions.slice(0, 25)) {
    const perf = pos.unrealizedPnlPct === null ? "performance non calculable" : `${pos.unrealizedPnlPct >= 0 ? "+" : ""}${pos.unrealizedPnlPct.toFixed(1).replace(".", ",")} %`;
    lines.push(
      `  - ${pos.symbol} (${pos.name}) : ${pos.quantity} titre(s), prix de revient moyen ${fmt(pos.averageCost)} FCFA, dernier cours ${pos.lastPrice === null ? "indisponible" : `${fmt(pos.lastPrice)} FCFA`}, ${perf}`,
    );
  }
  lines.push("  Utilise ces informations uniquement pour expliquer (diversification, poids des lignes, méthode), jamais pour recommander d'acheter ou de vendre.");
  return [...lines, ...quoteLines(input.quotes), ...lessonLines(input.lessons), ...publicationLines(input.publications)].join("\n");
}

/** Titre de conversation dérivé du premier message (sans appel IA). */
export function conversationTitle(firstMessage: string): string {
  const clean = firstMessage.replace(/\s+/g, " ").trim();
  return clean.length <= 60 ? clean : `${clean.slice(0, 57).trimEnd()}…`;
}

export const POST_SUGGESTION_SYSTEM_PROMPT = `Tu rédiges des propositions de contenus courts pour « BRVM Inspiration », la rubrique d'éducation financière de BRVM PILOT (plateforme éducative sur la BRVM, zone UEMOA, et le Cameroun).

Règles :
- Texte original, en français, 60 à 160 mots, ton bienveillant et motivant, sans promesse de gain.
- Aucun chiffre de marché, cours, dividende ou résultat de société : tu n'as pas de données vérifiées.
- Aucune citation attribuée à une personne réelle.
- Pas de conseil d'achat ou de vente d'un titre précis.
- Mise en forme autorisée : listes « - » et **gras**.
- Réponds uniquement avec le titre sur la première ligne (sans guillemets ni préfixe), une ligne vide, puis le texte.

Un administrateur relira, vérifiera et validera ta proposition avant toute publication.`;

/** Découpe une proposition « titre + texte » renvoyée par le modèle. */
export function parsePostSuggestion(raw: string): { title: string; body: string } | null {
  const text = raw.trim();
  const idx = text.indexOf("\n");
  if (idx < 0) return null;
  const title = text.slice(0, idx).replace(/^#+\s*/, "").replace(/^["«\s]+|["»\s]+$/g, "").replace(/\*\*/g, "").trim();
  const body = text.slice(idx + 1).trim();
  if (title.length < 3 || title.length > 160 || body.length < 10 || body.length > 5000) return null;
  return { title, body };
}
