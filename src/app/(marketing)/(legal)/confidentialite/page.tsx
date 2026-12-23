import type { Metadata } from "next";
import Link from "next/link";
import { LegalPage, LegalSection, LegalValue } from "@/components/legal/legal-page";
import { LEGAL_UPDATED_AT, legalInfo } from "@/lib/legal";

export const metadata: Metadata = { title: "Politique de confidentialité", description: "Quelles données BRVM PILOT traite, pourquoi, et comment exercer vos droits.", alternates: { canonical: "/confidentialite" } };

export default function ConfidentialitePage() {
  const info = legalInfo();
  return (
    <LegalPage
      title="Politique de confidentialité"
      updatedAt={LEGAL_UPDATED_AT}
      intro="Cette page décrit les données que BRVM PILOT traite, pourquoi, avec qui elles sont partagées et comment exercer vos droits. Vos données ne sont ni vendues ni louées."
    >
      <LegalSection title="Responsable du traitement">
        <p>
          <LegalValue value={info.publisherName} />
          {info.address && <> — {info.address}</>}. Pour toute question :{" "}
          <Link href="/contact" className="text-gold-text underline underline-offset-2 hover:decoration-2">
            formulaire de contact
          </Link>{" "}
          (objet « Données personnelles »).
        </p>
      </LegalSection>

      <LegalSection title="Données traitées">
        <ul>
          <li>
            <strong>Compte</strong> : adresse e-mail, nom, pays, niveau d&apos;investisseur, préférences (notifications, thème, accès de l&apos;assistant au portefeuille).
          </li>
          <li>
            <strong>Portefeuille</strong> : les transactions et dividendes que vous saisissez vous-même. Chaque utilisateur ne peut consulter que ses propres données ; ce
            cloisonnement est appliqué directement dans la base de données.
          </li>
          <li>
            <strong>Apprentissage</strong> : favoris, progression dans l&apos;Académie, résultats aux quiz.
          </li>
          <li>
            <strong>Assistant PILOT IA</strong> : vos questions et les réponses, conservées dans votre historique jusqu&apos;à ce que vous supprimiez la conversation.
          </li>
          <li>
            <strong>Achats et abonnement</strong> : formule achetée, référence de commande ou de transaction, et, pour les achats faits sur la boutique en ligne
            (Chariow), les informations de la vente transmises par la boutique (numéro de commande, produit, montant, date, adresse e-mail de l&apos;acheteur), qui
            servent uniquement à activer votre accès. BRVM PILOT n&apos;enregistre jamais de numéro de carte bancaire : le paiement s&apos;effectue sur la boutique.
          </li>
          <li>
            <strong>Contact</strong> : nom, e-mail et message envoyés via le formulaire.
          </li>
          <li>
            <strong>Statistiques d&apos;usage</strong> : quelques événements internes (clic vers l&apos;ebook ou les formules, partage d&apos;un contenu) pour mesurer
            l&apos;intérêt des contenus. Aucun outil publicitaire ni traceur tiers n&apos;est utilisé.
          </li>
        </ul>
      </LegalSection>

      <LegalSection title="Finalités">
        <ul>
          <li>Fournir le service : compte, suivi du portefeuille, Académie, notifications que vous avez activées.</li>
          <li>Répondre à vos questions via l&apos;assistant pédagogique et le formulaire de contact.</li>
          <li>Gérer les abonnements et vérifier les paiements déclarés.</li>
          <li>Sécuriser la plateforme (limitation des abus, journal des actions d&apos;administration).</li>
        </ul>
      </LegalSection>

      <LegalSection title="Destinataires et sous-traitants">
        <ul>
          <li>
            <strong>Hébergement et base de données</strong> : <LegalValue value={info.hosting} />.
          </li>
          <li>
            <strong>Assistant PILOT IA</strong> : lorsque l&apos;assistant est activé, vos messages sont transmis au fournisseur du modèle d&apos;IA (Anthropic) pour générer la
            réponse. Un résumé de vos positions n&apos;est ajouté que si vous avez activé « Assistant PILOT : accès à mon portefeuille » dans votre profil (désactivé par défaut).
          </li>
          <li>
            <strong>E-mails</strong> : les messages de service (confirmation d&apos;inscription, réinitialisation du mot de passe, abonnement) passent par un prestataire
            d&apos;envoi d&apos;e-mails.
          </li>
          <li>
            <strong>Boutique en ligne (Chariow)</strong> : lorsque vous saisissez un numéro de commande, BRVM PILOT interroge la boutique pour vérifier que la vente est
            payée. La boutique informe aussi BRVM PILOT de chaque vente de ses offres, afin d&apos;activer l&apos;accès du compte qui existait déjà avec la même adresse
            e-mail.
          </li>
          <li>L&apos;équipe d&apos;administration accède aux données strictement nécessaires (vérification des paiements, messages de contact, modération).</li>
        </ul>
      </LegalSection>

      <LegalSection title="Cookies et stockage local">
        <p>
          BRVM PILOT utilise uniquement des cookies strictement nécessaires : ceux de la session de connexion. Le choix du thème (sombre ou clair) est mémorisé dans votre
          navigateur. Aucun cookie publicitaire ni de mesure d&apos;audience tierce n&apos;est déposé.
        </p>
      </LegalSection>

      <LegalSection title="Durée de conservation">
        <ul>
          <li>Les données du compte sont conservées tant que le compte existe.</li>
          <li>
            À la suppression du compte, le profil, les portefeuilles, les transactions, les dividendes, les favoris, la progression, les résultats aux quiz, les conversations
            avec l&apos;assistant, les notifications et les abonnements sont effacés.
          </li>
          <li>
            Les enregistrements de paiement et de commande sont conservés sans lien avec le compte, pour les obligations comptables. Les statistiques d&apos;usage sont
            également détachées du compte.
          </li>
          <li>Les messages de contact sont conservés le temps de traiter la demande, puis archivés ou supprimés par l&apos;administration.</li>
        </ul>
      </LegalSection>

      <LegalSection title="Vos droits">
        <ul>
          <li>
            <strong>Accès et rectification</strong> : depuis <Link href="/profil" className="text-gold-text underline underline-offset-2 hover:decoration-2">Profil et paramètres</Link>.
          </li>
          <li>
            <strong>Portabilité</strong> : export CSV de vos transactions depuis la page Portefeuille.
          </li>
          <li>
            <strong>Suppression</strong> : bouton « Supprimer mon compte » dans votre profil.
          </li>
          <li>
            <strong>Autres demandes</strong> (opposition, limitation, question) : via le{" "}
            <Link href="/contact" className="text-gold-text underline underline-offset-2 hover:decoration-2">
              formulaire de contact
            </Link>
            .
          </li>
        </ul>
        <p>Ces droits s&apos;exercent conformément à la réglementation applicable en matière de protection des données personnelles.</p>
      </LegalSection>

      <LegalSection title="Sécurité">
        <p>
          Connexions chiffrées (HTTPS), mots de passe gérés par le service d&apos;authentification (jamais stockés en clair), cloisonnement des données par utilisateur dans la
          base, clés d&apos;API conservées uniquement côté serveur, journal des actions d&apos;administration.
        </p>
      </LegalSection>
    </LegalPage>
  );
}
