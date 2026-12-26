import { COMMUNITY_LINKS } from "@/lib/founder";
import type { Mailbox } from "@/lib/validation/contact";

/**
 * Réponses aux messages de contact : objet et texte proposés, signature, et modèle d'e-mail
 * (version mise en forme + version texte brut pour les messageries qui n'affichent pas le HTML).
 * Fonctions pures : rien n'est envoyé ici. Utilisées par le serveur (envoi) et par l'aperçu du formulaire.
 */

export interface ReplySignature {
  /** Service qui répond, affiché en gras (ex. « Service client ») */
  name: string;
  /** Mention sous le service (ex. « L'équipe BRVM PILOT ») */
  title: string;
  /** Téléphone ou WhatsApp (facultatif, jamais deviné) */
  phone?: string;
}

export interface ReplyBrand {
  /** Adresse du site (ex. https://www.brvmpilot.com) : liens et images du modèle */
  siteUrl: string;
  /** Adresse qui reçoit les réponses (ex. contact@brvmpilot.com) */
  contactEmail: string | null;
}

export interface ReplyOriginal {
  name: string;
  dateLabel: string;
  message: string;
}

/**
 * Signature institutionnelle proposée la première fois (ensuite : celle de la dernière réponse envoyée
 * par l'administrateur). C'est l'équipe BRVM PILOT qui répond : jamais le nom ni la photo d'une personne.
 */
export const DEFAULT_SIGNATURE: ReplySignature = { name: "Service client", title: "L'équipe BRVM PILOT", phone: "" };
/** Signature proposée selon l'adresse d'envoi : support@ (assistance) ou contact@ (communication générale) */
export const DEFAULT_SIGNATURES: Record<Mailbox, ReplySignature> = {
  support: DEFAULT_SIGNATURE,
  contact: { name: "Communication et partenariats", title: "L'équipe BRVM PILOT", phone: "" },
};
const TAGLINE = "Comprendre les marchés. Maîtriser ses investissements. Construire son patrimoine.";

const GOLD = "#D1A026";
/** Or foncé lisible sur fond blanc (contraste 5:1) */
const GOLD_TEXT = "#8C6A12";
const FONT = "'Helvetica Neue', Helvetica, Arial, sans-serif";
const linkOf = (label: string): string | null => COMMUNITY_LINKS.find((l) => l.label === label)?.href ?? null;
/** Réseaux de BRVM PILOT (icônes) et communauté WhatsApp (lignes nommées : chaîne et groupe se distinguent) */
const SOCIAL_ICONS = [
  { label: "TikTok", icon: "rs-tiktok.png", href: linkOf("TikTok") },
  { label: "YouTube", icon: "rs-youtube.png", href: linkOf("YouTube") },
  { label: "Facebook", icon: "rs-facebook.png", href: linkOf("Facebook") },
].filter((s): s is { label: string; icon: string; href: string } => Boolean(s.href));
const WHATSAPP = [
  { label: "Chaîne WhatsApp", href: linkOf("Chaîne WhatsApp") },
  { label: "Groupe WhatsApp", href: linkOf("Groupe WhatsApp") },
].filter((s): s is { label: string; href: string } => Boolean(s.href));

/** Adresse seule d'un expéditeur au format « Nom <adresse> » (ou adresse simple). */
export function emailAddressOf(sender: string): string {
  const m = sender.match(/<([^<>\s]+@[^<>\s]+)>/);
  return (m?.[1] ?? sender).trim();
}

/** Prénom pour la formule d'appel : premier mot du nom, sans signes parasites. */
export function firstNameOf(name: string): string {
  const first = name.trim().split(/\s+/)[0] ?? "";
  return first.replace(/[^\p{L}\p{M}'’-]/gu, "").slice(0, 40);
}

/** Objet proposé par défaut : « Re : <objet> — BRVM PILOT ». */
export function defaultReplySubject(subjectLabel: string): string {
  return `Re : ${subjectLabel} — BRVM PILOT`;
}

/** Texte proposé par défaut : formule d'appel, espace pour la réponse, formule de politesse (la signature suit). */
export function defaultReplyBody(name: string): string {
  const first = firstNameOf(name);
  return `Bonjour${first ? ` ${first}` : ""},\n\n\n\nCordialement,`;
}

const clean = (t: string) => t.replace(/\r\n?/g, "\n").replace(/\n{4,}/g, "\n\n\n").trim();
const hostOf = (url: string) => {
  try {
    return new URL(url).host || url;
  } catch {
    return url.replace(/^https?:\/\//, "").replace(/\/.*$/, "");
  }
};
const base = (url: string) => url.replace(/\/$/, "");

/** Version texte brut : réponse, signature, puis (si demandé) le message d'origine cité. */
export function buildReplyText({
  body,
  signature,
  brand,
  original,
}: {
  body: string;
  signature: ReplySignature;
  brand: ReplyBrand;
  original?: ReplyOriginal | null;
}): string {
  const sig = [
    signature.name,
    signature.title,
    signature.phone,
    brand.contactEmail,
    hostOf(brand.siteUrl),
    ...WHATSAPP.map((w) => `${w.label} : ${w.href}`),
    ...SOCIAL_ICONS.map((s) => `${s.label} : ${s.href}`),
  ]
    .map((l) => l?.trim())
    .filter(Boolean)
    .join("\n");
  const parts = [clean(body), `-- \n${sig}`];
  if (original) {
    const quoted = clean(original.message)
      .split("\n")
      .map((line) => (line ? `> ${line}` : ">"))
      .join("\n");
    parts.push(`Le ${original.dateLabel}, ${original.name} a écrit :\n${quoted}`);
  }
  return parts.join("\n\n\n").replace("\n\n\n-- ", "\n\n-- ");
}

const esc = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;").replace(/'/g, "&#39;");

/** Liens cliquables (http, https, www) dans un texte déjà échappé. */
function linkify(escaped: string, color: string): string {
  return escaped.replace(/\b((?:https?:\/\/|www\.)[^\s<]+[^\s<.,;:!?)»])/g, (url) => {
    const href = url.startsWith("www.") ? `https://${url}` : url;
    return `<a href="${href}" style="color:${color};text-decoration:underline">${url}</a>`;
  });
}

/** Paragraphes HTML : ligne vide = nouveau paragraphe, retour à la ligne = <br>. */
function paragraphs(text: string, style: string, linkColor: string): string {
  return clean(text)
    .split(/\n{2,}/)
    .map((p) => `<p style="${style}">${linkify(esc(p), linkColor).replace(/\n/g, "<br>")}</p>`)
    .join("");
}

/** Texte d'aperçu affiché par les messageries à côté de l'objet : la première phrase après la formule d'appel. */
function preheaderOf(body: string): string {
  const lines = clean(body)
    .split("\n")
    .map((l) => l.trim())
    .filter(Boolean);
  const start = /^bonjour\b|^bonsoir\b|^cher\b|^chère\b/i.test(lines[0] ?? "") ? 1 : 0;
  return lines.slice(start).join(" ").slice(0, 140);
}

/** Version mise en forme (HTML compatible avec les messageries : tableaux, styles en ligne, images PNG). */
export function buildReplyHtml({
  subject,
  body,
  signature,
  brand,
  original,
}: {
  subject: string;
  body: string;
  signature: ReplySignature;
  brand: ReplyBrand;
  original?: ReplyOriginal | null;
}): string {
  const site = base(brand.siteUrl);
  const img = (name: string) => `${site}/email/${name}`;
  const host = hostOf(site);
  const pStyle = `margin:0 0 14px;font-family:${FONT};font-size:15px;line-height:1.65;color:#1f2937`;
  const phone = signature.phone?.trim();
  const contactRow = (icon: string, label: string, href: string) =>
    `<tr><td style="padding:3px 8px 3px 0;vertical-align:middle;width:18px"><img src="${img(icon)}" width="18" height="18" alt="" style="display:block;border:0"></td>` +
    `<td style="padding:3px 0;vertical-align:middle;font-family:${FONT};font-size:13px;line-height:1.4;color:#374151"><a href="${href}" style="color:#374151;text-decoration:none">${esc(label)}</a></td></tr>`;
  const rows = [
    phone ? contactRow("ic-phone.png", phone, `tel:${phone.replace(/[^\d+]/g, "")}`) : "",
    brand.contactEmail ? contactRow("ic-mail.png", brand.contactEmail, `mailto:${brand.contactEmail}`) : "",
    contactRow("ic-globe.png", host, site),
    ...WHATSAPP.map((w) => contactRow("ic-whatsapp.png", w.label, w.href)),
  ].join("");
  const social = SOCIAL_ICONS.map(
    (s) =>
      `<a href="${s.href}" title="${esc(s.label)}" style="display:inline-block;margin:0 8px 0 0;text-decoration:none"><img src="${img(s.icon)}" width="26" height="26" alt="${esc(s.label)}" style="display:block;border:0"></a>`,
  ).join("");
  const quote = original
    ? `<tr><td class="px" style="padding:0 36px 30px"><div style="border-top:1px solid #e5e7eb;padding-top:16px;font-family:${FONT};font-size:12px;line-height:1.6;color:#6b7280">` +
      `Le ${esc(original.dateLabel)}, ${esc(original.name)} a écrit :` +
      `<div style="margin-top:8px;border-left:3px solid #e5e7eb;padding:2px 0 2px 12px">${paragraphs(original.message, `margin:0 0 8px;font-family:${FONT};font-size:13px;line-height:1.6;color:#6b7280`, "#6b7280")}</div></div></td></tr>`
    : "";

  return `<!DOCTYPE html>
<html lang="fr">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="color-scheme" content="light only">
<meta name="supported-color-schemes" content="light">
<title>${esc(subject)}</title>
<style>
@media (max-width: 620px) {
  .card { border-radius: 0 !important; border-left: 0 !important; border-right: 0 !important; }
  .px { padding-left: 20px !important; padding-right: 20px !important; }
  .outer { padding: 0 !important; }
  .sig-logo { width: 48px !important; height: 56px !important; }
  .tagline { display: none !important; }
}
</style>
</head>
<body style="margin:0;padding:0;background:#eef0f3">
<div style="display:none;max-height:0;overflow:hidden;opacity:0;color:transparent">${esc(preheaderOf(body))}</div>
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="background:#eef0f3">
<tr><td align="center" class="outer" style="padding:24px 12px">
<table role="presentation" class="card" width="600" cellpadding="0" cellspacing="0" border="0" style="width:100%;max-width:600px;background:#ffffff;border:1px solid #e3e6ea;border-radius:14px;overflow:hidden">
<tr><td class="px" style="background:#0b0e14;padding:18px 32px">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0"><tr>
<td style="vertical-align:middle"><a href="${site}" style="text-decoration:none"><img src="${img("logo-entete.png")}" width="35" height="40" alt="" style="display:inline-block;vertical-align:middle;border:0"><span style="display:inline-block;vertical-align:middle;padding-left:12px;font-family:${FONT};font-size:17px;font-weight:700;letter-spacing:4px;color:#ffffff">BRVM <span style="color:${GOLD}">PILOT</span></span></a></td>
<td align="right" class="tagline" style="vertical-align:middle;font-family:${FONT};font-size:12px;color:#9ca3af"><a href="${site}" style="color:#9ca3af;text-decoration:none">${esc(host)}</a></td>
</tr></table>
</td></tr>
<tr><td style="height:3px;line-height:3px;font-size:0;background:${GOLD}">&nbsp;</td></tr>
<tr><td class="px" style="padding:32px 36px 6px">${paragraphs(body, pStyle, GOLD_TEXT)}</td></tr>
<tr><td class="px" style="padding:10px 36px 30px">
<table role="presentation" cellpadding="0" cellspacing="0" border="0"><tr>
<td style="vertical-align:middle;padding-right:18px"><a href="${site}" style="text-decoration:none"><img class="sig-logo" src="${img("logo-signature.png")}" width="62" height="72" alt="BRVM PILOT" style="display:block;border:0"></a></td>
<td style="vertical-align:middle;border-left:3px solid ${GOLD};padding-left:16px">
<div style="font-family:${FONT};font-size:18px;line-height:1.25;font-weight:700;color:#111827">${esc(signature.name)}</div>
${signature.title.trim() ? `<div style="padding-top:3px;font-family:${FONT};font-size:11px;line-height:1.4;font-weight:700;letter-spacing:1.6px;text-transform:uppercase;color:${GOLD_TEXT}">${esc(signature.title)}</div>` : ""}
<table role="presentation" cellpadding="0" cellspacing="0" border="0" style="margin-top:10px">${rows}</table>
${social ? `<div style="padding-top:10px;font-size:0;line-height:0">${social}</div>` : ""}
<div style="padding-top:8px;font-family:${FONT};font-size:11px;line-height:1.5;font-style:italic;color:#6b7280">${TAGLINE}</div>
</td>
</tr></table>
</td></tr>
${quote}
</table>
<table role="presentation" width="600" cellpadding="0" cellspacing="0" border="0" style="width:100%;max-width:600px">
<tr><td class="px" style="padding:16px 24px 8px;text-align:center;font-family:${FONT};font-size:11px;line-height:1.6;color:#6b7280">
Vous recevez cet e-mail en réponse au message envoyé depuis le formulaire de contact de <a href="${site}" style="color:#6b7280">${esc(host)}</a>.<br>
BRVM PILOT est une plateforme éducative : ce n'est ni une SGI, ni une bourse, ni un conseiller financier agréé.
</td></tr>
</table>
</td></tr>
</table>
</body>
</html>`;
}
