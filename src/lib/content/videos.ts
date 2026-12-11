/** Vidéos des réseaux sociaux du fondateur (partagé client et serveur). */

export const VIDEO_PLATFORMS = ["tiktok", "facebook", "youtube", "instagram"] as const;
export type VideoPlatform = (typeof VIDEO_PLATFORMS)[number];

export const VIDEO_PLATFORM_LABEL: Record<VideoPlatform, string> = {
  tiktok: "TikTok",
  facebook: "Facebook",
  youtube: "YouTube",
  instagram: "Instagram",
};

const HOSTS: [RegExp, VideoPlatform][] = [
  [/(^|\.)tiktok\.com$/, "tiktok"],
  [/(^|\.)(facebook\.com|fb\.watch)$/, "facebook"],
  [/(^|\.)(youtube\.com|youtu\.be)$/, "youtube"],
  [/(^|\.)instagram\.com$/, "instagram"],
];

/**
 * Plateforme d'un lien de vidéo, ou null si le lien n'est pas un lien https
 * vers l'une des plateformes acceptées (aucune autre adresse n'est enregistrée).
 */
export function detectVideoPlatform(url: string): VideoPlatform | null {
  let parsed: URL;
  try {
    parsed = new URL(url);
  } catch {
    return null;
  }
  if (parsed.protocol !== "https:" || parsed.username || parsed.password || parsed.port) return null;
  const host = parsed.hostname.toLowerCase();
  for (const [pattern, platform] of HOSTS) if (pattern.test(host)) return platform;
  return null;
}

export interface VideoLinkData {
  id: string;
  platform: string;
  title: string;
}

export function videoPlatformLabel(platform: string) {
  return VIDEO_PLATFORM_LABEL[platform as VideoPlatform] ?? "les réseaux";
}

/** Vidéo proposée dans les listes de choix de l'administration. */
export interface VideoOption {
  id: string;
  platform: string;
  title: string;
  published_on: string;
  is_active: boolean;
}

export function videoOptionLabel(v: VideoOption) {
  const date = v.published_on.split("-").reverse().join("/");
  return `${videoPlatformLabel(v.platform)} · ${v.title} (${date})${v.is_active ? "" : " · masquée"}`;
}
