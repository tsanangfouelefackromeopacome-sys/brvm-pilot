import { describe, expect, it } from "vitest";
import { parseAmfActors, parseAmfPublications, publicEmail, publicWebsite } from "./amf";
import { brvmSummary, classifyBrvm, parseBrvmCompanies, parseBrvmMediaNews, parseBrvmTable, sentenceCase } from "./brvm";
import { matchCompany, type CompanyRef } from "./companies";
import { cleanText, clip, findFrenchDate } from "./text";

// Extraits reproduisant la structure des pages publiques de brvm.org (contenu fictif)
const ANNOUNCEMENTS = `
<table class="top-five table"><tbody><tr><td>XXXX</td><td>1 000</td></tr></tbody></table>
<table class="views-table cols-4 table table-hover table-striped" >
  <thead><tr><th class="views-field views-field-field-date-annonce">Date</th></tr></thead>
  <tbody>
    <tr class="odd views-row-first">
      <td class="views-field views-field-field-date-annonce" >
        <span class="date-display-single" property="dc:date" datatype="xsd:dateTime" content="2026-12-09T00:00:00+00:00">09/12/2026</span></td>
      <td class="views-field views-field-og-group-ref" > SOCIETE TEST CI </td>
      <td class="views-field views-field-title" > SOCIETE TEST CI : Communiqu&eacute; - Paiement du dividende </td>
      <td class="views-field views-field-field-fichier-annonce" >
        <a href="https://www.brvm.org/sites/default/files/20261209_-_communique_-_test.pdf" class="btn-download">Télécharger</a></td>
    </tr>
    <tr class="even">
      <td class="views-field views-field-field-date-annonce" ><span content="2026-12-08T00:00:00+00:00">08/12/2026</span></td>
      <td class="views-field views-field-og-group-ref" > AUTRE SA </td>
      <td class="views-field views-field-title" > Lien externe refusé </td>
      <td class="views-field views-field-field-fichier-annonce" ><a href="https://exemple.com/x.pdf" class="btn-download">Télécharger</a></td>
    </tr>
  </tbody>
</table>`;

const NOTICES = `
<table class="views-table cols-4 table" ><tbody>
  <tr class="odd"><td class="views-field views-field-title" > Transactions sur dossier </td>
  <td class="views-field views-field-field-date-avis" ><span content="2026-12-01T08:15:00+00:00">01/12/2026</span></td>
  <td class="views-field views-field-field-fichier-avis" ><a href="https://www.brvm.org/sites/default/files/20261130_-_avis.pdf" class="btn-download">Télécharger</a></td></tr>
</tbody></table>`;

const MEDIA = `
<div class="view-content">
  <div class="views-row views-row-1 views-row-odd views-row-first">
    <div class="views-field views-field-nothing"><div class="field-content col-md-8 col-xs-12">LA BRVM LANCE UNE NOUVELLE PLATEFORME D&#039;ÉDUCATION FINANCIÈRE
<p>La Bourse a procédé, ce mardi 8 décembre 2026, au lancement officiel de la plateforme...</p>
<a href="/fr/mediacentre/actualites/la-brvm-lance-une-plateforme" class="colorbox-node">Lire plus</a></div></div>
  </div>
  <div class="views-row views-row-2 views-row-even">
    <div class="views-field views-field-nothing"><div class="field-content col-md-8 col-xs-12">Sans date
<p>Un texte sans date lisible.</p>
<a href="/fr/mediacentre/actualites/sans-date" class="colorbox-node">Lire plus</a></div></div>
  </div>
</div>`;

const COMPANIES = `
<div class="views-row views-row-1 views-row-odd col-md-6">
  <span class="field-content"><div class="title"><img src="https://www.brvm.org/sites/default/files/styles/flag/public/benin.png?itok=x" /> Banque Test Bénin</div>
  <div class="bloc_country">
  <div class="visuel_sgi"><a href="/fr/emetteurs/societes-cotees/banque-test-benin"><img src="x.jpg" /></a></div>
  <div class="adresse_sgi">Avenue Jean-Paul II</div>
  <div class="bp">879 Cotonou, BENIN</div>
  <div class="email_sgi><a href="mailto:Contact@Banque-Test.bj">Contact@Banque-Test.bj</a></div>
  <div class="tel_sgi">(229) 21-31-32-28</div>
  <div class="fax_sgi"></div>
  <div class="site_sgi"><a href="https://www.banque-test.bj">www.banque-test.bj</a></div>
  </div></span>
</div>`;

describe("brvm.org", () => {
  it("lit les tableaux d'annonces et refuse les liens hors de brvm.org", () => {
    const rows = parseBrvmTable(ANNOUNCEMENTS, "communique");
    expect(rows).toEqual([
      {
        kind: "communique",
        date: "2026-12-09",
        issuer: "SOCIETE TEST CI",
        title: "SOCIETE TEST CI : Communiqué - Paiement du dividende",
        url: "https://www.brvm.org/sites/default/files/20261209_-_communique_-_test.pdf",
      },
    ]);
    expect(classifyBrvm("communique", rows[0].title)).toEqual({ category: "dividendes", publicationType: "dividende" });
    expect(brvmSummary(rows[0])).toContain("publié sur le site officiel de la BRVM le 09/12/2026");
  });

  it("lit les avis de la bourse (sans société)", () => {
    const [a] = parseBrvmTable(NOTICES, "avis_brvm");
    expect(a).toMatchObject({ date: "2026-12-01", issuer: null, title: "Transactions sur dossier" });
    expect(classifyBrvm("avis_brvm", a.title).category).toBe("actualites_brvm");
  });

  it("lit les actualités : titre en casse normale, date tirée du texte, sinon date du jour", () => {
    const news = parseBrvmMediaNews(MEDIA, "2026-12-13");
    expect(news).toHaveLength(2);
    expect(news[0].title).toBe("La BRVM lance une nouvelle plateforme d'éducation financière");
    expect(news[0].date).toBe("2026-12-08");
    expect(news[0].url).toBe("https://www.brvm.org/fr/mediacentre/actualites/la-brvm-lance-une-plateforme");
    expect(news[1].date).toBe("2026-12-13");
  });

  it("lit l'annuaire des sociétés cotées", () => {
    expect(parseBrvmCompanies(COMPANIES)).toEqual([
      {
        name: "Banque Test Bénin",
        country: "Bénin",
        pageUrl: "https://www.brvm.org/fr/emetteurs/societes-cotees/banque-test-benin",
        address: "Avenue Jean-Paul II, 879 Cotonou, BENIN",
        phone: "(229) 21-31-32-28",
        email: "contact@banque-test.bj",
        website: "https://www.banque-test.bj",
      },
    ]);
  });

  it("classe les résultats et les convocations", () => {
    expect(classifyBrvm("communique", "SOCIETE : États financiers au 30 juin 2026").category).toBe("resultats_financiers");
    expect(classifyBrvm("convocation_ag", "Avis de convocation - AGO").publicationType).toBe("avis_assemblee");
    expect(sentenceCase("Déjà en casse normale")).toBe("Déjà en casse normale");
  });
});

describe("amf-umoa.org", () => {
  const pubs = [
    { id: 1001, titre: "\u{1D406}\u{1D42E}\u{1D422}\u{1D41D}\u{1D41E} pratique", resume: "Un guide pour investir.", categorie: "Actualite", date: "2026-10-14", valide: true, abroge: false },
    { id: 1002, titre: "Instruction n°81/AMF-UMOA/2025", resume: "", categorie: "Instruction", date: "2025-09-18", documentUrl: "AC-INSTRUCTION-2026-ABC.pdf" },
    { id: 1003, titre: "Texte abrogé", categorie: "Circulaire", date: "2020-01-01", abroge: true },
    { id: 1004, titre: "Lien piégé", categorie: "Communique", date: "2026-01-01", documentUrl: "../../etc/passwd" },
    { id: "x", titre: "Invalide" },
  ];

  it("lit les publications, normalise les titres stylisés et ignore les textes abrogés", () => {
    const out = parseAmfPublications(pubs);
    expect(out.map((p) => p.amfId)).toEqual([1001, 1002, 1004]);
    expect(out[0]).toMatchObject({ title: "Guide pratique", category: "marches_financiers", kind: "actualite_amf", date: "2026-10-14" });
    expect(out[0].summary).toBe("Extrait publié par l'AMF-UMOA : « Un guide pour investir. »");
    expect(out[0].url).toBe("https://www.amf-umoa.org/actuality-details?actualiteId=1001");
    expect(out[1]).toMatchObject({ category: "reglementation", documentUrl: "https://www.amf-umoa.org/service/api/elastic/download/files/AC-INSTRUCTION-2026-ABC.pdf" });
    expect(out[1].summary).toContain("Instruction publié par l'AMF-UMOA le 18/09/2025");
    expect(out[2].documentUrl).toBeNull();
    expect(parseAmfPublications({ not: "a list" })).toEqual([]);
  });

  it("ne garde que les personnes morales et jamais leurs codes internes", () => {
    const actors = parseAmfActors([
      { id: 1, lib: "SGI TEST", typeLib: "Sociétés de Gestion et d'Intermédiation (SGI)", paysLib: "CÔTE D'IVOIRE", formeJuridiqueLib: "SA", agrement: "SGI/2020-01", dateAgrement: "2020-05-01T00:00:00Z", siege: "Plateau", bp: "01 BP 1 Abidjan", telephone: "+225 27 00 00 00", mail: " info@sgitest.ci", siteWeb: "www.sgitest.ci", actif: true, validite: true, codeSecret: "ABC", dirigeants: [{ nom: "Dirigeant" }] },
      { id: 2, lib: "M. PERSONNE", typeLib: "Apporteurs d'Affaires (AA)", formeJuridiqueLib: "Personne Physique", mail: "x@y.z", telephone: "000" },
      { id: 3, lib: "RETIRÉE", typeLib: "SGI", actif: false },
    ]);
    expect(actors).toHaveLength(2);
    expect(actors[0]).toEqual({
      amfId: 1,
      name: "SGI TEST",
      typeLabel: "Sociétés de Gestion et d'Intermédiation (SGI)",
      country: "Côte d'Ivoire",
      legalForm: "SA",
      approvalRef: "SGI/2020-01",
      approvalDate: "2020-05-01",
      headOffice: "Plateau, 01 BP 1 Abidjan",
      phone: "+225 27 00 00 00",
      email: "info@sgitest.ci",
      website: "https://www.sgitest.ci",
      isActive: true,
    });
    expect(JSON.stringify(actors)).not.toContain("ABC");
    expect(JSON.stringify(actors)).not.toContain("Dirigeant");
    expect(actors[1].isActive).toBe(false);
  });
});

describe("coordonnées des acteurs agréés", () => {
  it("ne reprend que l'adresse e-mail de la société, jamais une adresse personnelle", () => {
    expect(publicEmail("sgbourse@sgbci.net")).toBe("sgbourse@sgbci.net");
    expect(publicEmail(" info.CDI@sc.com ")).toBe("info.cdi@sc.com");
    expect(publicEmail("uca@ucasgi.com/fabien.hounyovi@ucasgi.com")).toBe("uca@ucasgi.com");
    expect(publicEmail("serge.mian@orabank.net")).toBeNull();
    expect(publicEmail("jean_dupont@sgi.ci")).toBeNull();
    expect(publicEmail("contactsgi@gmail.com")).toBeNull();
    expect(publicEmail("societe@yahoo.fr")).toBeNull();
    expect(publicEmail("N/A")).toBeNull();
    expect(publicEmail("")).toBeNull();
    expect(publicEmail(null)).toBeNull();
    expect(publicEmail("serge.mian@orabank.net; contact@orabank.net")).toBe("contact@orabank.net");
  });

  it("normalise le site web et écarte les adresses invalides", () => {
    expect(publicWebsite("www.ubagroup.com")).toBe("https://www.ubagroup.com");
    expect(publicWebsite("https://versusbank.ci/")).toBe("https://versusbank.ci");
    expect(publicWebsite("www.sgbci.ci/Sogebourse")).toBe("https://www.sgbci.ci/Sogebourse");
    expect(publicWebsite("http://exemple.sn")).toBe("http://exemple.sn");
    expect(publicWebsite("www.sgbci/sogespar")).toBeNull();
    expect(publicWebsite("nsiabanque.ci@groupensia.com")).toBeNull();
    expect(publicWebsite("javascript:alert(1)")).toBeNull();
    expect(publicWebsite("ftp://exemple.ci")).toBeNull();
    expect(publicWebsite("")).toBeNull();
    // Mot en trop ou plusieurs adresses : la première adresse complète
    expect(publicWebsite("www.cfic-afrique.org Autorité")).toBe("https://www.cfic-afrique.org");
    expect(publicWebsite("Site : www.exemple.ci ; www.autre.sn")).toBe("https://www.exemple.ci");
    // Adresse mêlée à un e-mail, ou mention « non disponible » : rien n'est deviné
    expect(publicWebsite("www.africabourse@africabourse.com")).toBeNull();
    expect(publicWebsite("N/A")).toBeNull();
    expect(publicWebsite("ND")).toBeNull();
    expect(publicWebsite(null)).toBeNull();
  });
});

describe("rattachement aux sociétés", () => {
  const companies: CompanyRef[] = [
    { id: "snts", name: "Sonatel", symbols: ["SNTS"] },
    { id: "ontbf", name: "Onatel Burkina Faso", symbols: ["ONTBF"] },
    { id: "boabf", name: "Bank of Africa Burkina Faso", symbols: ["BOABF"] },
    { id: "boab", name: "Bank of Africa Bénin", symbols: ["BOAB"] },
    { id: "ftsc", name: "Filtisac Côte d'Ivoire", symbols: ["FTSC"] },
    { id: "sivc", name: "Erium CI (Ex Air Liquide CI)", symbols: ["SIVC"] },
    { id: "sgbc", name: "Société Générale Côte d'Ivoire", symbols: ["SGBC"] },
  ];
  const m = (n: string | null) => matchCompany(n, companies)?.id ?? null;

  it("utilise les noms courts de la BRVM, le sigle entre parenthèses et les mots distinctifs", () => {
    expect(m("SONATEL")).toBe("snts");
    expect(m("Société Nationale de Télécommunication du Sénégal (SONATEL)")).toBe("snts");
    expect(m("BANK OF AFRICA BN")).toBe("boab");
    expect(m("Bank of Africa Burkina Faso")).toBe("boabf");
    expect(m("Moov Africa Burkina Faso")).toBe("ontbf");
    expect(m("Filature, Tissage, Sacs de Côte d'Ivoire (FILTISAC)")).toBe("ftsc");
    expect(m("ERIUM Côte d'Ivoire")).toBe("sivc");
    expect(m("SGCI")).toBe("sgbc");
  });

  it("ne devine pas quand le nom est ambigu ou inconnu", () => {
    expect(m("Bank of Africa")).toBeNull();
    expect(m("Société Ivoirienne d'Opérations Maritimes (SIVOM)")).toBeNull();
    expect(m(null)).toBeNull();
  });
});

describe("outils de texte", () => {
  it("nettoie, coupe et lit les dates en toutes lettres", () => {
    expect(cleanText("<p>L&#039;AMF&nbsp;:  <b>test</b></p>")).toBe("L'AMF : test");
    expect(clip("Première phrase complète. Deuxième phrase beaucoup trop longue pour tenir.", 40)).toBe("Première phrase complète.");
    expect(findFrenchDate("Abidjan, le 1er août 2026 – la BRVM")).toBe("2026-08-01");
    expect(findFrenchDate("aucune date")).toBeNull();
  });
});
