import { execFileSync } from "node:child_process";
import { createECDH, randomBytes } from "node:crypto";
import { mkdtempSync, readFileSync, rmSync } from "node:fs";
import type { IncomingHttpHeaders } from "node:http";
import { createServer, type Server } from "node:https";
import type { AddressInfo } from "node:net";
import { tmpdir } from "node:os";
import { join } from "node:path";
import ece from "http_ece";
import webpush from "web-push";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { deliverPush } from "./push";

/**
 * Le serveur produit-il des notifications conformes au protocole Web Push ?
 * Un faux service de notification local (HTTPS, certificat de test) reçoit l'envoi ; on le déchiffre avec la
 * clé de l'« appareil » pour vérifier le contenu, et on simule un appareil expiré (410).
 */
describe("deliverPush", () => {
  const received: { path: string; headers: IncomingHttpHeaders; body: Buffer }[] = [];
  let server: Server;
  let base = "";
  const device = createECDH("prime256v1");
  device.generateKeys();
  const authSecret = randomBytes(16);
  const keys = { p256dh: device.getPublicKey().toString("base64url"), auth: authSecret.toString("base64url") };
  const payload = { title: "Bilan de la séance du jeudi 10 décembre 2026", body: "2 hausses, 1 baisse.", url: "/tableau-de-bord#bilan", tag: "bilan-seance" };

  beforeAll(async () => {
    const vapid = webpush.generateVAPIDKeys();
    process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY = vapid.publicKey;
    process.env.VAPID_PRIVATE_KEY = vapid.privateKey;
    process.env.VAPID_SUBJECT = "https://brvmpilot.vercel.app";
    // Certificat auto-signé jetable pour le faux service, accepté uniquement dans ce test
    const dir = mkdtempSync(join(tmpdir(), "push-test-"));
    execFileSync("openssl", ["req", "-x509", "-newkey", "rsa:2048", "-nodes", "-subj", "/CN=127.0.0.1", "-days", "1", "-keyout", join(dir, "k.pem"), "-out", join(dir, "c.pem")], { stdio: "ignore" });
    const tls = { key: readFileSync(join(dir, "k.pem")), cert: readFileSync(join(dir, "c.pem")) };
    rmSync(dir, { recursive: true, force: true });
    process.env.NODE_TLS_REJECT_UNAUTHORIZED = "0";
    server = createServer(tls, (req, res) => {
      const chunks: Buffer[] = [];
      req.on("data", (c: Buffer) => chunks.push(c));
      req.on("end", () => {
        received.push({ path: req.url ?? "", headers: req.headers, body: Buffer.concat(chunks) });
        res.writeHead(req.url?.startsWith("/expire") ? 410 : req.url?.startsWith("/panne") ? 500 : 201).end();
      });
    });
    await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));
    base = `https://127.0.0.1:${(server.address() as AddressInfo).port}`;
  });

  afterAll(() => {
    server.close();
    delete process.env.NODE_TLS_REJECT_UNAUTHORIZED;
    delete process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY;
    delete process.env.VAPID_PRIVATE_KEY;
    delete process.env.VAPID_SUBJECT;
  });

  it("envoie un message chiffré, signé et lisible par l'appareil, et repère les appareils expirés", async () => {
    const res = await deliverPush(
      [
        { id: "ok", endpoint: `${base}/ok`, ...keys },
        { id: "expire", endpoint: `${base}/expire`, ...keys },
        { id: "panne", endpoint: `${base}/panne`, ...keys },
      ],
      payload,
    );
    expect(res).toEqual({ sent: 1, failed: 1, gone: ["expire"], configured: true });

    const ok = received.find((r) => r.path === "/ok")!;
    expect(ok.headers["content-encoding"]).toBe("aes128gcm");
    expect(ok.headers.ttl).toBe(String(12 * 3600));
    expect(ok.headers.urgency).toBe("normal");
    expect(ok.headers.topic).toBe("bilan-seance");
    expect(ok.headers.authorization).toMatch(/^vapid t=.+, k=.+$/);
    // Le contenu n'est pas lisible en clair…
    expect(ok.body.toString("utf8")).not.toContain("Bilan");
    // …mais l'appareil le déchiffre avec sa clé
    const clear = ece.decrypt(ok.body, { version: "aes128gcm", privateKey: device, authSecret: authSecret.toString("base64url") });
    expect(JSON.parse(clear.toString("utf8"))).toEqual(payload);
  });

  it("n'envoie rien sans clés configurées", async () => {
    const saved = process.env.VAPID_PRIVATE_KEY;
    delete process.env.VAPID_PRIVATE_KEY;
    const before = received.length;
    const res = await deliverPush([{ id: "ok", endpoint: `${base}/ok`, ...keys }], payload);
    expect(res).toEqual({ sent: 0, failed: 0, gone: [], configured: false });
    expect(received.length).toBe(before);
    process.env.VAPID_PRIVATE_KEY = saved;
  });
});
