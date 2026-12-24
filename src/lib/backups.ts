/** Sauvegarde quotidienne vers 3 h 17 (UTC) : au-delà de 30 heures, elle a manqué au moins un passage. */
export const BACKUP_MAX_AGE_HOURS = 30;

export const BACKUP_SETUP_HINT =
  "Dans GitHub, ouvrez le dépôt brvm-pilot, puis Settings, Secrets and variables, Actions, et ajoutez les secrets SUPABASE_DB_PASSWORD et BACKUP_PASSPHRASE (voir docs/SAUVEGARDES.md).";

export type BackupStatus =
  | { statut: "absente" }
  | { statut: "ok" | "en_retard"; derniere: string; taille: number; heures: number };

/** État de la dernière sauvegarde de la base, d'après le journal écrit par la tâche GitHub. */
export function backupStatus(last: { ran_at: string; size_bytes: number } | null, now = new Date()): BackupStatus {
  if (!last) return { statut: "absente" };
  const heures = Math.max(0, (now.getTime() - new Date(last.ran_at).getTime()) / 3_600_000);
  return { statut: heures > BACKUP_MAX_AGE_HOURS ? "en_retard" : "ok", derniere: last.ran_at, taille: last.size_bytes, heures: Math.round(heures) };
}
