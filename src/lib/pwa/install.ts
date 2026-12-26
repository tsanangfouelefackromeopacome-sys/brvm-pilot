/**
 * Installation de BRVM PILOT comme une application (PC, Mac, Android, iPhone, iPad).
 * Fonctions pures (testées) : à partir de l'identité du navigateur, choisit le guide d'installation
 * à montrer quand l'installation en un clic n'est pas proposée par le navigateur.
 */

export type InstallPlatform = "in-app" | "ios-safari" | "ios-other" | "android" | "mac-safari" | "firefox" | "desktop";

export type InstallStepIcon = "share" | "add" | "menu" | "install";

export interface InstallGuide {
  platform: InstallPlatform;
  title: string;
  steps: { text: string; icon?: InstallStepIcon }[];
  note?: string;
}

/** Applications qui ouvrent les liens dans leur propre navigateur intégré (installation impossible). */
const IN_APP = /FBAN|FBAV|FB_IAB|FBIOS|Instagram|WhatsApp|TikTok|musical_ly|BytedanceWebview|Snapchat|Line\/|LinkedInApp|Twitter/i;

export function detectInstallPlatform(userAgent: string, maxTouchPoints = 0): InstallPlatform {
  const ua = userAgent || "";
  const ios = /iPhone|iPad|iPod/.test(ua) || (/Macintosh/.test(ua) && maxTouchPoints > 1);
  const android = /Android/.test(ua);
  if (IN_APP.test(ua)) return "in-app";
  if (ios) {
    if (/CriOS|FxiOS|EdgiOS|OPiOS|GSA\//.test(ua)) return "ios-other";
    // Navigateur intégré d'une application iOS : pas de jeton « Safari/ »
    return /Safari\//.test(ua) ? "ios-safari" : "in-app";
  }
  if (android) return /; wv\)/.test(ua) ? "in-app" : "android";
  if (/Firefox\//.test(ua)) return "firefox";
  if (/Macintosh/.test(ua) && /Safari\//.test(ua) && !/Chrome\/|Chromium\/|Edg\//.test(ua)) return "mac-safari";
  return "desktop";
}

const ALREADY = "Déjà installée ? Ouvrez BRVM PILOT depuis son icône sur votre écran d'accueil ou dans vos applications.";

export function installGuide(platform: InstallPlatform): InstallGuide {
  switch (platform) {
    case "in-app":
      return {
        platform,
        title: "Ouvrez d'abord le site dans votre navigateur",
        steps: [
          { icon: "menu", text: "Touchez le menu de l'application (« ⋯ » ou « ⋮ », souvent en haut à droite)." },
          { text: "Choisissez « Ouvrir dans le navigateur » (ou « Ouvrir dans Safari », « Ouvrir dans Chrome »)." },
          { icon: "install", text: "Sur www.brvmpilot.com, touchez de nouveau « Installer l'application »." },
        ],
        note: "WhatsApp, Facebook, Instagram ou TikTok ouvrent les liens dans une fenêtre intégrée qui ne permet pas l'installation.",
      };
    case "ios-safari":
      return {
        platform,
        title: "Installer sur iPhone ou iPad",
        steps: [
          { icon: "share", text: "Touchez le bouton Partager (un carré avec une flèche vers le haut), dans la barre de Safari ou dans le menu « ⋯ »." },
          { icon: "add", text: "Faites défiler, puis touchez « Sur l'écran d'accueil »." },
          { text: "Touchez « Ajouter » : l'icône BRVM PILOT apparaît sur votre écran d'accueil." },
        ],
        note: `Sur iPhone, l'application installée est aussi indispensable pour recevoir les notifications du bilan du soir. ${ALREADY}`,
      };
    case "ios-other":
      return {
        platform,
        title: "Installer sur iPhone ou iPad",
        steps: [
          { icon: "share", text: "Touchez le bouton Partager, dans la barre d'adresse ou dans le menu du navigateur." },
          { icon: "add", text: "Touchez « Sur l'écran d'accueil » (ou « Ajouter à l'écran d'accueil »)." },
          { text: "Touchez « Ajouter » : l'icône BRVM PILOT apparaît sur votre écran d'accueil." },
        ],
        note: `Si l'option n'apparaît pas, ouvrez www.brvmpilot.com dans Safari. ${ALREADY}`,
      };
    case "android":
      return {
        platform,
        title: "Installer sur Android",
        steps: [
          { icon: "menu", text: "Touchez le menu du navigateur (« ⋮ » en haut à droite dans Chrome)." },
          { icon: "install", text: "Choisissez « Installer l'application » ou « Ajouter à l'écran d'accueil »." },
          { text: "Confirmez : l'icône BRVM PILOT apparaît sur votre écran d'accueil." },
        ],
        note: `Samsung Internet : menu « ≡ », puis « Ajouter la page à », puis « Écran d'accueil ». ${ALREADY}`,
      };
    case "mac-safari":
      return {
        platform,
        title: "Installer sur Mac",
        steps: [
          { icon: "share", text: "Cliquez sur le bouton Partager de Safari (ou sur le menu « Fichier »), puis sur « Ajouter au Dock »." },
          { text: "Cliquez sur « Ajouter » : BRVM PILOT s'ouvre ensuite depuis le Dock, dans sa propre fenêtre." },
        ],
        note: `Cette option demande macOS Sonoma (14) ou plus récent ; sinon, utilisez Google Chrome ou Microsoft Edge. ${ALREADY}`,
      };
    case "firefox":
      return {
        platform,
        title: "Installer sur ordinateur",
        steps: [
          { text: "Firefox ne permet pas d'installer les applications web : ouvrez www.brvmpilot.com avec Google Chrome ou Microsoft Edge." },
          { icon: "install", text: "Cliquez sur « Installer l'application », puis sur « Installer »." },
        ],
        note: ALREADY,
      };
    default:
      return {
        platform: "desktop",
        title: "Installer sur ordinateur",
        steps: [
          { icon: "install", text: "Cliquez sur l'icône d'installation, à droite de la barre d'adresse (un écran avec une flèche)." },
          {
            icon: "menu",
            text: "Ou ouvrez le menu du navigateur (« ⋮ » ou « ⋯ ») et choisissez « Installer BRVM PILOT » : dans Chrome, sous « Caster, enregistrer et partager » ; dans Edge, sous « Applications ».",
          },
          { text: "Cliquez sur « Installer » : BRVM PILOT s'ouvre dans sa propre fenêtre et s'ajoute au menu Démarrer ou au Dock." },
        ],
        note: ALREADY,
      };
  }
}
