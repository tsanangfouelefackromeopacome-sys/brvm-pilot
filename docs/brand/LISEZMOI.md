# Logo BRVM PILOT

Un « O » doré (#D1A026) traversé d'un éclair. Choisir la version selon le fond, pour que l'éclair reste lisible.

| Fichier | À utiliser |
|---|---|
| `icone-application.png` | Icône de l'application installée (carré blanc arrondi, 1024 px) |
| `logo-fond-clair.png` / `.svg` | Sur fond blanc ou clair : éclair noir, fond transparent |
| `logo-fond-sombre.png` / `.svg` | Sur fond noir ou sombre : éclair blanc, fond transparent |

Les fichiers SVG sont vectoriels : nets à toutes les tailles (affiche, vidéo, document).

Dans l'application :

- en-têtes et menus : `LogoMark` (`src/components/brand/logo.tsx`), l'éclair suit le thème ;
- images des bilans : logo sur fond sombre (`src/server/report-card.tsx`) ;
- icônes : `public/icon-192.png`, `public/icon-512.png` (carré arrondi), `public/icon-maskable-*.png`
  (Android), `src/app/apple-icon.png` (iPhone), `src/app/favicon.ico` (onglet du navigateur),
  `public/badge-96.png` (petite icône des notifications Android).
