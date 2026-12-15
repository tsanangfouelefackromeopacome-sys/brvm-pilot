import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { PagesFormatError, parseActionsPage, parseSessionHeader, readTradingDay, type BrvmPage } from "./parse";

const page = (name: BrvmPage) => readFileSync(join(process.cwd(), "tests/fixtures/brvm-pages", `${name}_20261215.html`), "utf8");
const allPages = () => ({ actions: page("actions"), volumes: page("volumes"), capitalisations: page("capitalisations"), indices: page("indices") });

describe("pages « Journée de cotation » de brvm.org", () => {
  it("lit l'en-tête de séance", () => {
    expect(parseSessionHeader(page("actions"))).toEqual({ date: "2026-12-15", time: "20:15", closed: true });
  });

  it("lit la séance du 15 décembre 2026 : mêmes chiffres que le Bulletin Officiel de la Cote n° 239", () => {
    const { day, problems } = readTradingDay(allPages());
    expect(problems).toEqual([]);
    // Totaux du BOC du 15/12/2026 : 445 407 titres, 985 318 071 FCFA, capitalisation 19 028 541 330 085 FCFA (+0,28 %)
    expect(day!.market).toEqual({ companies: 48, capitalisation: 19028541330085, capitalisationChangePct: 0.28, volume: 445407, tradedValue: 985318071 });
    expect(day!.indices.find((i) => i.code === "BRVM_COMPOSITE")).toEqual({ code: "BRVM_COMPOSITE", previous: 483.9, value: 485.24, changePct: 0.28 });
    expect(day!.quotes.find((q) => q.symbol === "SNTS")).toMatchObject({ volume: 48826, open: 3900, close: 3850, changePct: -1.91, tradedValue: 191258640 });
    // Titre non échangé : pas d'ouverture, cours inchangé
    expect(day!.quotes.find((q) => q.symbol === "SICC")).toMatchObject({ volume: 0, open: null, close: 8400, changePct: 0, tradedValue: 0 });
  });

  it("refuse des pages qui ne concordent pas entre elles", () => {
    const pages = allPages();
    pages.volumes = pages.volumes.replace(">48 826<", ">48 827<");
    const { day, problems } = readTradingDay(pages);
    expect(day).toBeNull();
    expect(problems.join(" ")).toContain("SNTS (volume 48826 / 48827)");
  });

  it("ne lit rien pendant la séance", () => {
    const pages = allPages();
    pages.actions = pages.actions.replace('class="seance-fermee"', 'class="seance-ouverte"');
    expect(readTradingDay(pages).problems).toContain("Séance en cours : les cours ne sont pas encore des cours de clôture.");
  });

  it("signale un changement de présentation", () => {
    expect(() => parseActionsPage(page("actions").replace("Cours Clôture (FCFA)", "Dernier cours"))).toThrow(PagesFormatError);
  });
});
