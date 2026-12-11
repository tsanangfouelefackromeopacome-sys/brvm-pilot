"use client";

import { BellRing, BellOff, Send, Smartphone } from "lucide-react";
import { useEffect, useState, useTransition } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { deletePushSubscriptionAction, savePushSubscriptionAction, sendTestPushAction } from "@/server/actions/push";

type State = "chargement" | "non_configure" | "indisponible" | "iphone" | "refuse" | "inactif" | "actif";

const PUBLIC_KEY = process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY ?? "";

function keyBytes(base64url: string) {
  const base64 = (base64url + "=".repeat((4 - (base64url.length % 4)) % 4)).replace(/-/g, "+").replace(/_/g, "/");
  const raw = atob(base64);
  const out = new Uint8Array(raw.length);
  for (let i = 0; i < raw.length; i++) out[i] = raw.charCodeAt(i);
  return out;
}

/** Certains navigateurs ne répondent jamais : on abandonne au bout d'un délai. */
function withTimeout<T>(promise: Promise<T>, ms: number) {
  return Promise.race([promise, new Promise<never>((_, reject) => setTimeout(() => reject(new Error("délai dépassé")), ms))]);
}

function isIos() {
  return /iPad|iPhone|iPod/.test(navigator.userAgent) || (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);
}

function isStandalone() {
  return window.matchMedia("(display-mode: standalone)").matches || (navigator as Navigator & { standalone?: boolean }).standalone === true;
}

function supported() {
  return "serviceWorker" in navigator && "PushManager" in window && "Notification" in window;
}

async function currentSubscription() {
  const registration = await navigator.serviceWorker.getRegistration("/");
  return (await registration?.pushManager.getSubscription()) ?? null;
}

async function detect(): Promise<State> {
  if (!PUBLIC_KEY) return "non_configure";
  if (!supported()) return isIos() && !isStandalone() ? "iphone" : "indisponible";
  if (Notification.permission === "denied") return "refuse";
  const subscription = await currentSubscription();
  if (!subscription) return "inactif";
  // Rattache l'appareil au compte connecté (appareil partagé, abonnement renouvelé…)
  await savePushSubscriptionAction(subscription.toJSON());
  return "actif";
}

/**
 * Activation des notifications du bilan du soir sur l'appareil courant.
 * « compact » : invitation discrète sous le bilan, masquée si rien n'est à faire.
 */
export function PushToggle({ variant = "complet" }: { variant?: "complet" | "compact" }) {
  const [state, setState] = useState<State>("chargement");
  const [pending, startTransition] = useTransition();

  useEffect(() => {
    let alive = true;
    detect()
      .catch((): State => "indisponible")
      .then((s) => {
        if (alive) setState(s);
      });
    return () => {
      alive = false;
    };
  }, []);

  const enable = () => {
    // La demande d'autorisation doit partir directement du geste de l'utilisateur (Safari).
    const permission = Notification.requestPermission();
    startTransition(async () => {
      try {
        const result = await permission;
        if (result !== "granted") {
          setState(result === "denied" ? "refuse" : "inactif");
          return;
        }
        const registration = await navigator.serviceWorker.register("/sw.js", { scope: "/" });
        await navigator.serviceWorker.ready;
        const subscription =
          (await registration.pushManager.getSubscription()) ??
          (await withTimeout(registration.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: keyBytes(PUBLIC_KEY) }), 20_000));
        const res = await savePushSubscriptionAction(subscription.toJSON());
        if (!res.ok) {
          await subscription.unsubscribe().catch(() => undefined);
          toast.error(res.error);
          return;
        }
        setState("actif");
        toast.success("Notifications activées sur cet appareil.");
      } catch {
        toast.error("Activation impossible sur ce navigateur. Réessayez ou utilisez Chrome (Android) ou Safari (iPhone).");
      }
    });
  };

  const disable = () =>
    startTransition(async () => {
      const subscription = await currentSubscription().catch(() => null);
      if (subscription) {
        const res = await deletePushSubscriptionAction(subscription.endpoint);
        if (!res.ok) {
          toast.error(res.error);
          return;
        }
        await subscription.unsubscribe().catch(() => undefined);
      }
      setState("inactif");
      toast.success("Notifications désactivées sur cet appareil.");
    });

  const test = () =>
    startTransition(async () => {
      const res = await sendTestPushAction();
      if (res.ok) toast.success(res.message ?? "Notification envoyée.");
      else toast.error(res.error);
    });

  if (variant === "compact") {
    if (state !== "inactif" && state !== "iphone") return null;
    return (
      <div className="flex flex-wrap items-center justify-between gap-3 border-t px-4 py-3 sm:px-5">
        <p className="flex min-w-0 items-center gap-2 text-sm text-muted-foreground">
          <Smartphone className="size-4 shrink-0 text-gold-text" aria-hidden />
          {state === "iphone"
            ? "Sur iPhone : Partager, puis « Sur l'écran d'accueil », ouvrez BRVM PILOT depuis l'icône et activez le bilan du soir."
            : "Recevez ce bilan chaque soir sur cet appareil, dès la fin de la séance."}
        </p>
        {state === "inactif" && (
          <Button size="sm" onClick={enable} disabled={pending}>
            <BellRing /> Activer
          </Button>
        )}
      </div>
    );
  }

  const text: Record<State, string> = {
    chargement: "Vérification de cet appareil…",
    non_configure: "Les notifications sur téléphone ne sont pas encore disponibles.",
    indisponible: "Ce navigateur ne permet pas les notifications. Utilisez Chrome sur Android, ou Safari sur iPhone après avoir ajouté le site à l'écran d'accueil.",
    iphone: "Sur iPhone : touchez Partager, puis « Sur l'écran d'accueil ». Ouvrez ensuite BRVM PILOT depuis cette icône et revenez ici pour activer.",
    refuse: "Les notifications sont bloquées pour ce site. Autorisez-les dans les réglages du navigateur (icône à gauche de l'adresse), puis rechargez la page.",
    inactif: "Recevez une notification après chaque séance : un toucher ouvre le bilan du jour sur votre tableau de bord.",
    actif: "Activées sur cet appareil. Vous recevrez le bilan du soir après chaque séance.",
  };

  return (
    <div className="rounded-xl border p-3.5" data-testid="push-toggle" data-state={state}>
      <p className="text-sm font-medium">Notifications sur cet appareil</p>
      <p className={cn("mt-0.5 text-xs text-muted-foreground", state === "refuse" && "text-negative")}>{text[state]}</p>
      {(state === "inactif" || state === "actif") && (
        <div className="mt-3 flex flex-wrap gap-2">
          {state === "inactif" ? (
            <Button size="sm" onClick={enable} disabled={pending}>
              <BellRing /> Activer sur cet appareil
            </Button>
          ) : (
            <>
              <Button size="sm" variant="outline" onClick={test} disabled={pending}>
                <Send /> Envoyer un essai
              </Button>
              <Button size="sm" variant="ghost" onClick={disable} disabled={pending}>
                <BellOff /> Désactiver
              </Button>
            </>
          )}
        </div>
      )}
    </div>
  );
}
