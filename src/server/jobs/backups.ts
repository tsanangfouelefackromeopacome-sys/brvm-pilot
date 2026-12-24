import { formatDateTime } from "@/lib/format";
import type { createServiceClient } from "@/lib/supabase/admin";
import { BACKUP_SETUP_HINT, backupStatus, type BackupStatus } from "@/lib/backups";
import { alertAdmins } from "./boc-import";

type Service = ReturnType<typeof createServiceClient>;

/**
 * Contrôle du matin : alerte les administrateurs (une fois par jour) si aucune sauvegarde n'a
 * encore été reçue ou si la dernière date de plus de 30 heures.
 */
export async function checkBackups(db: Service, today: string, now = new Date()): Promise<BackupStatus> {
  const { data, error } = await db.from("backup_runs").select("ran_at, size_bytes").order("ran_at", { ascending: false }).limit(1).maybeSingle();
  if (error) throw new Error(`Journal des sauvegardes illisible : ${error.message}`);
  const status = backupStatus(data, now);
  if (status.statut === "absente") {
    await alertAdmins(db, "Sauvegarde automatique de la base pas encore active", `Aucune sauvegarde reçue pour le moment. ${BACKUP_SETUP_HINT}`, today, {
      link: "/admin",
      tag: "alerte-sauvegarde",
    });
  } else if (status.statut === "en_retard") {
    await alertAdmins(
      db,
      "Sauvegarde de la base en retard",
      `La dernière sauvegarde date du ${formatDateTime(status.derniere)} (${status.heures} heures). Ouvrez l'onglet Actions du dépôt GitHub pour voir l'erreur de la tâche « Sauvegarde de la base ».`,
      today,
      { link: "/admin", tag: "alerte-sauvegarde" },
    );
  }
  return status;
}
