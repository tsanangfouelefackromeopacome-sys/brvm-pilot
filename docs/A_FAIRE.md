# BRVM PILOT — ce qui reste à faire

Liste tenue à jour au fil du travail. Dernière mise à jour : 12 décembre 2026.

## À faire par Roméo (services à souscrire ou informations à fournir)

| # | Quoi | Pourquoi | Où le régler |
|---|---|---|---|
| 1 | **Clé API Anthropic** | Faire fonctionner l'Assistant PILOT IA (aujourd'hui « non configuré ») | console.anthropic.com, puis Vercel : `ANTHROPIC_API_KEY` (type Secret) |
| 2 | **Nom de domaine** (ex. brvmpilot.com) | Adresse professionnelle du site, nécessaire aussi pour les e-mails | Vercel > Settings > Domains |
| 3 | **Service d'envoi d'e-mails** (Resend) | Confirmer les inscriptions, mot de passe oublié, messages aux abonnés | resend.com, puis Vercel : `RESEND_API_KEY`, `EMAIL_FROM` |
| 4 | **Mentions légales** : nom de l'éditeur, statut, adresse, e-mail de contact, directeur de publication | Obligatoire ; jamais inventé | Vercel : variables `LEGAL_*` (voir `.env.example`) |
| 5 | **Logo définitif** | Identité visuelle | Envoyer le fichier |
| 6 | **Accord de la BRVM** sur la réutilisation des données du Bulletin Officiel de la Cote | Sécurité juridique (les données sont publiques, citées avec leur source) | Courrier ou e-mail à la BRVM |
| 7 | **Accès aux PDF** de `C:\Users\L'OPULENCE\Desktop\BRVM` | Rédiger les modules de l'Académie | Joindre les PDF à la conversation, ou partager le dossier par Remote Control |
| 8 | **Essai sur téléphone** des notifications | Vérifier le « Bilan de la séance » du soir et la citation du matin (photo, image, page de la citation) | Profil et paramètres > « Activer sur cet appareil », puis « Envoyer un essai » |
| 9 | **Essai d'un achat Chariow** | Vérifier l'activation automatique | Chariow > Pulses > Deliveries : rejouer une vente, ou faire un achat test |

## À faire par Claude (prochaines étapes)

1. **Actualités automatiques** : avis et communiqués officiels de la BRVM et sources autorisées,
   importés en brouillon (titre, date, résumé original, lien), validés par l'administrateur.
2. **Ma sélection** : sociétés et secteurs favoris, avec performances réelles (BOC), PER, rendement,
   et explication pédagogique (jamais de conseil d'achat ou de vente).
3. **Académie** : modules de formation rédigés à partir des PDF (sans recopier les livres).
4. **Après l'étape 3 de Roméo (e-mails)** : réactiver la confirmation d'inscription, puis rétablir
   l'activation automatique d'un achat à la création du compte pour les adresses confirmées.

## Fait récemment

- Cours réels : import automatique du Bulletin Officiel de la Cote, toujours la version la plus récente
  (un bulletin corrigé par la BRVM remplace l'ancien), source et date affichées.
- Offres : Gratuit, Premium + e-book (5 000 FCFA), Accompagnement (30 000 FCFA), activation par la
  boutique Chariow (clés configurées dans Vercel le 12 décembre 2026).
