import type { Metadata } from "next";
import Link from "next/link";
import { DISCLAIMER_TEXT } from "@/components/common/disclaimer";
import { LegalPage, LegalSection } from "@/components/legal/legal-page";
import { LEGAL_UPDATED_AT } from "@/lib/legal";

export const metadata: Metadata = { title: "Conditions d'utilisation", description: "Règles d'utilisation de la plateforme éducative BRVM PILOT.", alternates: { canonical: "/conditions" } };

export default function ConditionsPage() {
  return (
    <LegalPage
      title="Conditions d'utilisation"
      updatedAt={LEGAL_UPDATED_AT}
      intro="En créant un compte ou en utilisant BRVM PILOT, vous acceptez les présentes conditions. Lisez-les attentivement."
    >
      <LegalSection title="1. Objet du service">
        <p>
          BRVM PILOT aide à comprendre la Bourse Régionale des Valeurs Mobilières (BRVM) et les marchés financiers de l&apos;UEMOA, à suivre un portefeuille saisi
          par l&apos;utilisateur et à se former.
        </p>
        <p>{DISCLAIMER_TEXT}</p>
      </LegalSection>

      <LegalSection title="2. Absence de conseil en investissement">
        <ul>
          <li>Aucun contenu de BRVM PILOT (cours, actualités, Inspiration, assistant PILOT IA) ne constitue une recommandation d&apos;achat ou de vente.</li>
          <li>Vos décisions d&apos;investissement relèvent de votre seule responsabilité. Pour un conseil personnalisé, adressez-vous à un professionnel agréé.</li>
          <li>Les performances passées ne préjugent pas des performances futures.</li>
        </ul>
      </LegalSection>

      <LegalSection title="3. Données de marché">
        <p>
          Tant qu&apos;aucune source officielle ou licenciée n&apos;est connectée, les cours, volumes et indices affichés sont des <strong>données de démonstration
          fictives</strong>, signalées comme telles. Elles ne reflètent aucune séance réelle et ne doivent jamais servir à une décision d&apos;investissement.
        </p>
      </LegalSection>

      <LegalSection title="4. Compte">
        <ul>
          <li>Vous fournissez des informations exactes et gardez votre mot de passe confidentiel.</li>
          <li>Un compte est personnel. Vous êtes responsable des données que vous saisissez (transactions, dividendes).</li>
          <li>Vous pouvez supprimer votre compte à tout moment depuis votre profil.</li>
        </ul>
      </LegalSection>

      <LegalSection title="5. Formules et paiements">
        <ul>
          <li>
            La formule Gratuit est accessible sans limite de durée. Les offres « Essentiel », « Premium + e-book » et « Accompagnement » sont décrites sur la page{" "}
            <Link href="/tarifs" className="text-gold-text underline underline-offset-2 hover:decoration-2">
              Tarifs
            </Link>
            ; chaque achat donne accès aux fonctionnalités correspondantes pendant 12 mois, renouvelables par un nouvel achat (l&apos;e-book acheté reste acquis). Un numéro de commande n&apos;active qu&apos;un seul compte. Les prix peuvent évoluer pour les achats futurs.
          </li>
          <li>
            Le paiement s&apos;effectue sur la boutique en ligne externe (Chariow). Un accès n&apos;est activé que si l&apos;achat est confirmé : soit
            automatiquement par la boutique (notification signée ou vérification du numéro de commande auprès de la boutique), soit après vérification par
            l&apos;équipe. Un achat n&apos;active qu&apos;un seul compte BRVM PILOT.
          </li>
          <li>BRVM PILOT n&apos;enregistre aucun numéro de carte bancaire.</li>
        </ul>
      </LegalSection>

      <LegalSection title="6. Assistant PILOT IA">
        <ul>
          <li>L&apos;assistant est un outil pédagogique. Ses réponses sont générées automatiquement et peuvent être inexactes ou incomplètes : vérifiez-les.</li>
          <li>Il ne connaît pas les cours en temps réel et ne donne pas de recommandation personnalisée.</li>
          <li>Un nombre de questions par jour s&apos;applique selon votre formule.</li>
          <li>N&apos;y saisissez pas d&apos;informations sensibles (mots de passe, codes, numéros de carte).</li>
        </ul>
      </LegalSection>

      <LegalSection title="7. Usages interdits">
        <ul>
          <li>Tenter d&apos;accéder aux données d&apos;un autre utilisateur ou aux fonctions d&apos;administration.</li>
          <li>Perturber le service (envoi massif de requêtes, contournement des limites, robots).</li>
          <li>Republier les contenus de la plateforme à des fins commerciales sans autorisation.</li>
        </ul>
        <p>En cas de manquement, l&apos;accès au compte peut être suspendu.</p>
      </LegalSection>

      <LegalSection title="8. Disponibilité et responsabilité">
        <p>
          Le service est fourni en l&apos;état, avec un effort raisonnable de disponibilité. BRVM PILOT ne peut être tenu responsable des pertes financières liées à des
          décisions d&apos;investissement, ni des contenus des sites tiers vers lesquels renvoient les liens.
        </p>
      </LegalSection>

      <LegalSection title="9. Évolution des conditions">
        <p>
          Ces conditions peuvent évoluer. La date de dernière mise à jour figure en haut de cette page. Pour toute question :{" "}
          <Link href="/contact" className="text-gold-text underline underline-offset-2 hover:decoration-2">
            nous contacter
          </Link>
          .
        </p>
      </LegalSection>
    </LegalPage>
  );
}
