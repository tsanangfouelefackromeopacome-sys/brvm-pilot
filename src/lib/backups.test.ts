import { describe, expect, it } from "vitest";
import { BACKUP_MAX_AGE_HOURS, backupStatus } from "./backups";

describe("état de la sauvegarde de la base", () => {
  const now = new Date("2026-12-24T06:17:00Z");

  it("signale l'absence de sauvegarde", () => {
    expect(backupStatus(null, now)).toEqual({ statut: "absente" });
  });

  it("est à jour après la sauvegarde de la nuit", () => {
    expect(backupStatus({ ran_at: "2026-12-24T03:20:00Z", size_bytes: 4_000_000 }, now)).toEqual({
      statut: "ok",
      derniere: "2026-12-24T03:20:00Z",
      taille: 4_000_000,
      heures: 3,
    });
  });

  it(`passe en retard au-delà de ${BACKUP_MAX_AGE_HOURS} heures (une nuit manquée)`, () => {
    expect(backupStatus({ ran_at: "2026-12-23T00:15:00Z", size_bytes: 1 }, now).statut).toBe("en_retard");
    expect(backupStatus({ ran_at: "2026-12-23T03:20:00Z", size_bytes: 1 }, now).statut).toBe("ok");
  });
});
