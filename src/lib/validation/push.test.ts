import { describe, expect, it } from "vitest";
import { pushSubscriptionSchema, safeNotificationPath } from "./push";

const keys = { p256dh: "BNcRdreALRFXTkOOUHK1EtK2wtaz5Ry4YfYCA_0QTpQtUbVlUls0VJXg7A8u-Ts1XbjhazAkj7I99e8QcYP7DkM", auth: "tBHItJI5svbpez7KI4CCXg" };

describe("pushSubscriptionSchema", () => {
  it("accepte les services de notification des navigateurs", () => {
    for (const endpoint of [
      "https://fcm.googleapis.com/fcm/send/abc:APA91b",
      "https://updates.push.services.mozilla.com/wpush/v2/gAAAA",
      "https://web.push.apple.com/QGuQyavXutnMH",
      "https://wns2-par02p.notify.windows.com/w/?token=BQYAAA",
    ]) {
      expect(pushSubscriptionSchema.safeParse({ endpoint, keys }).success, endpoint).toBe(true);
    }
  });

  it("refuse toute autre adresse (aucune requête du serveur vers un site arbitraire)", () => {
    for (const endpoint of [
      "http://fcm.googleapis.com/fcm/send/abc",
      "https://evil.example/fcm.googleapis.com/",
      "https://fcm.googleapis.com.evil.example/x",
      "https://push.apple.com.evil.example/x",
      "https://169.254.169.254/latest/meta-data",
    ]) {
      expect(pushSubscriptionSchema.safeParse({ endpoint, keys }).success, endpoint).toBe(false);
    }
    expect(pushSubscriptionSchema.safeParse({ endpoint: "https://fcm.googleapis.com/x", keys: { ...keys, auth: "<script>" } }).success).toBe(false);
  });
});

describe("safeNotificationPath", () => {
  it("n'ouvre que des pages du site", () => {
    expect(safeNotificationPath("/tableau-de-bord#bilan")).toBe("/tableau-de-bord#bilan");
    expect(safeNotificationPath("//evil.example")).toBe("/tableau-de-bord");
    expect(safeNotificationPath("https://evil.example")).toBe("/tableau-de-bord");
    expect(safeNotificationPath("/x\"><script>")).toBe("/tableau-de-bord");
    expect(safeNotificationPath(undefined)).toBe("/tableau-de-bord");
  });
});
