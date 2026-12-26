import { describe, expect, it } from "vitest";
import { CONTACT_SUBJECTS, contactReplySchema, contactSchema, mailboxOf } from "@/lib/validation/contact";
import {
  buildReplyHtml,
  buildReplyText,
  DEFAULT_SIGNATURE,
  DEFAULT_SIGNATURES,
  defaultReplyBody,
  defaultReplySubject,
  emailAddressOf,
  firstNameOf,
} from "./reply";

const brand = { siteUrl: "https://www.brvmpilot.com", contactEmail: "contact@brvmpilot.com" };
const signature = { name: "Service client", title: "L'équipe BRVM PILOT", phone: "" };
const original = { name: "Awa Diallo", dateLabel: "23 déc. 2026, 09:59 GMT", message: "Bonjour,\n\nbesoin d'aide" };

describe("réponses aux messages de contact", () => {
  it("extrait l'adresse d'un expéditeur", () => {
    expect(emailAddressOf("BRVM PILOT <support@brvmpilot.com>")).toBe("support@brvmpilot.com");
    expect(emailAddressOf("contact@brvmpilot.com")).toBe("contact@brvmpilot.com");
  });

  it("prépare la formule d'appel, l'objet et la signature par défaut", () => {
    expect(firstNameOf("  Awa Diallo ")).toBe("Awa");
    expect(firstNameOf("<script>")).toBe("script");
    expect(defaultReplyBody("Awa Diallo")).toBe("Bonjour Awa,\n\n\n\nCordialement,");
    expect(defaultReplyBody("??")).toMatch(/^Bonjour,\n/);
    expect(defaultReplySubject("Mon compte")).toBe("Re : Mon compte — BRVM PILOT");
    expect(DEFAULT_SIGNATURE).toEqual({ name: "Service client", title: "L'équipe BRVM PILOT", phone: "" });
  });

  it("signe au nom de l'équipe, avec le logo de l'application et sans photo de personne", () => {
    const html = buildReplyHtml({ subject: "Re", body: "Bonjour", signature, brand });
    expect(html).toContain("https://www.brvmpilot.com/email/logo-signature.png");
    expect(html).toContain("Service client");
    expect(html).toContain("L&#39;équipe BRVM PILOT");
    expect(html).not.toMatch(/fondateur|avatar|tsanang/i);
  });

  it("version texte : réponse, signature, puis message d'origine cité", () => {
    const text = buildReplyText({
      body: "Bonjour Awa,\r\n\r\nVoici la réponse.\n\n\n\n\n\nCordialement,",
      signature: { ...signature, phone: "+237 6 00 00 00 00" },
      brand,
      original,
    });
    expect(text).toBe(
      "Bonjour Awa,\n\nVoici la réponse.\n\n\nCordialement,\n\n-- \nService client\nL'équipe BRVM PILOT\n+237 6 00 00 00 00\ncontact@brvmpilot.com\nwww.brvmpilot.com\nChaîne WhatsApp : https://whatsapp.com/channel/0029VaAKTyD3GJP0qinaNO3v\nGroupe WhatsApp : https://chat.whatsapp.com/GnJFT2FSvbF3mRDYGwesk1\nTikTok : https://www.tiktok.com/@podcastopulence\nYouTube : https://www.youtube.com/@MrLopulence\nFacebook : https://www.facebook.com/profile.php?id=61589405032888\n\n\nLe 23 déc. 2026, 09:59 GMT, Awa Diallo a écrit :\n> Bonjour,\n>\n> besoin d'aide",
    );
    expect(buildReplyText({ body: "  Merci.  ", signature, brand, original: null })).toMatch(
      /^Merci\.\n\n-- \nService client\nL'équipe BRVM PILOT\ncontact@brvmpilot\.com\nwww\.brvmpilot\.com\nChaîne WhatsApp : https:\/\/whatsapp\.com\/channel\//,
    );
  });

  it("version mise en forme : texte échappé, liens, signature et citation", () => {
    const html = buildReplyHtml({
      subject: "Re : Question <test>",
      body: "Bonjour <b>Awa</b>,\n\nVoir https://www.brvmpilot.com/academie.\nMerci",
      signature: { ...signature, phone: "+237 6 00 00 00 00" },
      brand,
      original,
    });
    expect(html).not.toContain("<b>Awa</b>");
    expect(html).toContain("Bonjour &lt;b&gt;Awa&lt;/b&gt;,");
    expect(html).toContain('<a href="https://www.brvmpilot.com/academie" style="color:#8C6A12;text-decoration:underline">https://www.brvmpilot.com/academie</a>.<br>Merci');
    expect(html).toContain("<title>Re : Question &lt;test&gt;</title>");
    expect(html).toContain('href="tel:+237600000000"');
    expect(html).toContain("mailto:contact@brvmpilot.com");
    expect(html).toContain("Awa Diallo a écrit");
    for (const icon of ["rs-tiktok.png", "rs-youtube.png", "rs-facebook.png", "ic-whatsapp.png"]) expect(html).toContain(`https://www.brvmpilot.com/email/${icon}`);
    expect(html).toContain(">Chaîne WhatsApp</a>");
    expect(html).toContain(">Groupe WhatsApp</a>");
    expect(html).toContain('href="https://chat.whatsapp.com/GnJFT2FSvbF3mRDYGwesk1"');
    expect(buildReplyHtml({ subject: "Re", body: "Bonjour", signature, brand, original: null })).not.toContain("a écrit");
  });

  it("refuse une réponse vide, une signature sans nom ou un message inconnu", () => {
    const ok = {
      messageId: "7f1c3c1e-2b9a-4a51-9a3f-0e8f4c1d2b3a",
      mailbox: "support",
      subject: "Re : Question",
      body: "Bonjour, voici la réponse.",
      signature: { name: "Service client", title: "", phone: "" },
      quoteOriginal: true,
      markHandled: true,
    };
    expect(contactReplySchema.safeParse(ok).success).toBe(true);
    expect(contactReplySchema.safeParse({ ...ok, body: "Ok" }).success).toBe(false);
    expect(contactReplySchema.safeParse({ ...ok, messageId: "abc" }).success).toBe(false);
    expect(contactReplySchema.safeParse({ ...ok, subject: " " }).success).toBe(false);
    expect(contactReplySchema.safeParse({ ...ok, signature: { ...ok.signature, name: "" } }).success).toBe(false);
    expect(contactReplySchema.safeParse({ ...ok, signature: { ...ok.signature, phone: "appelez-moi" } }).success).toBe(false);
    expect(contactReplySchema.safeParse({ ...ok, mailbox: "contact" }).success).toBe(true);
    expect(contactReplySchema.safeParse({ ...ok, mailbox: "noreply" }).success).toBe(false);
  });

  it("range chaque objet sous la bonne adresse : support@ pour l'assistance, contact@ pour la communication générale", () => {
    const by = (box: string) => CONTACT_SUBJECTS.filter((s) => s.mailbox === box).map((s) => s.code);
    expect(by("support")).toEqual(["question", "compte", "abonnement", "reclamation"]);
    expect(by("contact")).toEqual(["autre", "partenariat", "institutionnel", "donnees_personnelles"]);
    expect(mailboxOf("abonnement")).toBe("support");
    expect(mailboxOf("partenariat")).toBe("contact");
    expect(mailboxOf("inconnu")).toBe("support");
    expect(DEFAULT_SIGNATURES.support.name).toBe("Service client");
    expect(DEFAULT_SIGNATURES.contact.name).toBe("Communication et partenariats");
    expect(contactSchema.safeParse({ name: "Awa", email: "awa@example.com", subject: "reclamation", message: "Bonjour, je souhaite signaler un problème." }).success).toBe(true);
  });
});
