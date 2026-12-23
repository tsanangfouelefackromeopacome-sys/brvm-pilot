import type { Metadata } from "next";
import Link from "next/link";
import { LegalPage, LegalSection, LegalValue } from "@/components/legal/legal-page";
import { DISCLAIMER_TEXT } from "@/components/common/disclaimer";
import { FOUNDER } from "@/lib/founder";
import { LEGAL_UPDATED_AT, legalInfo } from "@/lib/legal";

export const metadata: Metadata = { title: "Mentions légales", description: "Éditeur, hébergement et nature du service BRVM PILOT.", alternates: { canonical: "/mentions-legales" } };

export default function MentionsLegalesPage() {
  const info = legalInfo();
  return (
    <LegalPage title="Mentions légales" updatedAt={LEGAL_UPDATED_AT}>
      <LegalSection title="Éditeur du service">
        <ul>
          <li>
            Éditeur : <LegalValue value={info.publisherName} />
          </li>
          <li>
            Forme juridique et immatriculation : <LegalValue value={info.publisherDetails} />
          </li>
          <li>
            Adresse : <LegalValue value={info.address} />
          </li>
          <li>
            Contact : {info.email ? <a href={`mailto:${info.email}`} className="text-gold-text underline underline-offset-2 hover:decoration-2">{info.email}</a> : <Link href="/contact" className="text-gold-text underline underline-offset-2 hover:decoration-2">formulaire de contact</Link>}
          </li>
          <li>
            Directeur de la publication : <LegalValue value={info.director} />
          </li>
        </ul>
        <p>
          BRVM PILOT est une plateforme éducative conçue par {FOUNDER.fullName}, investisseur à la BRVM et formateur (connu sur les réseaux sociaux sous le nom « {FOUNDER.alias} »).
        </p>
      </LegalSection>

      <LegalSection title="Hébergement">
        <p>
          <LegalValue value={info.hosting} />
        </p>
      </LegalSection>

      <LegalSection title="Nature du service">
        <p>{DISCLAIMER_TEXT}</p>
        <ul>
          <li>BRVM PILOT n&apos;est pas affilié à la Bourse Régionale des Valeurs Mobilières (BRVM) et n&apos;est pas agréé par l&apos;AMF-UMOA.</li>
          <li>BRVM PILOT ne reçoit aucun ordre de bourse et ne détient aucun fonds ni titre pour le compte de ses utilisateurs. Pour investir, adressez-vous à une Société de Gestion et d&apos;Intermédiation (SGI) agréée.</li>
          <li>
            Tant qu&apos;aucune source officielle ou licenciée n&apos;est connectée, les cours affichés sont des <strong>données de démonstration fictives</strong>, signalées comme telles sur chaque écran.
          </li>
          <li>Les réponses de l&apos;assistant PILOT IA sont générées automatiquement à des fins pédagogiques et peuvent contenir des erreurs.</li>
        </ul>
      </LegalSection>

      <LegalSection title="Propriété intellectuelle">
        <p>
          Les contenus originaux de BRVM PILOT (textes pédagogiques, cours, quiz, interface) sont protégés. Toute reproduction au-delà du partage prévu par
          les boutons de l&apos;application nécessite une autorisation écrite. Les actualités présentées sont des résumés originaux accompagnés d&apos;un lien
          vers leur source ; les marques et contenus cités appartiennent à leurs titulaires respectifs.
        </p>
      </LegalSection>

      <LegalSection title="Données personnelles">
        <p>
          Le traitement de vos données est décrit dans la <Link href="/confidentialite" className="text-gold-text underline underline-offset-2 hover:decoration-2">politique de confidentialité</Link>.
        </p>
      </LegalSection>
    </LegalPage>
  );
}
