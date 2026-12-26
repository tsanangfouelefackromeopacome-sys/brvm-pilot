"use client";

import { Download, EllipsisVertical, ExternalLink, Loader2, MonitorDown, Share, SquarePlus } from "lucide-react";
import Image from "next/image";
import { useEffect, useState, useSyncExternalStore } from "react";
import { Button, buttonVariants } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import {
  canInstallAutomatically,
  detectInstallPlatform,
  installGuide,
  type InstallGuide,
  type InstallStepIcon,
} from "@/lib/pwa/install";
import { cn } from "@/lib/utils";

/**
 * Bouton « Installer l'application ». Ordre des tentatives au clic :
 * 1. invite d'installation du navigateur déjà prête (Chrome, Edge, Android) : installation directe ;
 * 2. installation en un clic des navigateurs récents (navigator.install, Chrome et Edge sur ordinateur) ;
 * 3. Chrome ou Edge pas encore prêt (première visite) : fenêtre d'attente, puis un bouton « Installer »
 *    dès que le navigateur l'autorise ; le guide par le menu reste une autre méthode, repliée ;
 * 4. iPhone, iPad, Safari sur Mac, Firefox, fenêtres intégrées (WhatsApp, Facebook, TikTok) : aucun site
 *    ne peut s'y installer seul, guide pas à pas.
 * Masqué dans l'application déjà installée.
 */

interface BeforeInstallPromptEvent extends Event {
  prompt(): Promise<void>;
  userChoice: Promise<{ outcome: "accepted" | "dismissed" }>;
}

type InstallNavigator = Navigator & {
  install?: () => Promise<unknown>;
  standalone?: boolean;
  userActivation?: { isActive: boolean };
};

type InstallState = "server" | "installed" | "prompt" | "manual";

let deferred: BeforeInstallPromptEvent | null = null;
let installedNow = false;
const listeners = new Set<() => void>();
const emit = () => listeners.forEach((l) => l());

if (typeof window !== "undefined") {
  // Invite gardée pour le clic sur « Installer » ; l'invite propre au navigateur reste possible.
  window.addEventListener("beforeinstallprompt", (e) => {
    deferred = e as BeforeInstallPromptEvent;
    emit();
  });
  window.addEventListener("appinstalled", () => {
    deferred = null;
    installedNow = true;
    emit();
  });
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  const media = window.matchMedia("(display-mode: standalone)");
  media.addEventListener("change", listener);
  return () => {
    listeners.delete(listener);
    media.removeEventListener("change", listener);
  };
}

function snapshot(): InstallState {
  const standalone = window.matchMedia("(display-mode: standalone)").matches || (navigator as InstallNavigator).standalone === true;
  if (standalone || installedNow) return "installed";
  return deferred ? "prompt" : "manual";
}

function useInstallState() {
  return useSyncExternalStore(subscribe, snapshot, () => "server" as const);
}

/** Ouvre l'invite d'installation gardée. Vrai si elle s'est affichée (installée ou refusée par la personne). */
async function promptDeferred() {
  const event = deferred;
  if (!event) return false;
  deferred = null;
  emit();
  try {
    await event.prompt();
    await event.userChoice;
    return true;
  } catch {
    return false;
  }
}

/** Installation en un clic des navigateurs récents. Vrai si la fenêtre d'installation s'est affichée. */
async function nativeInstall() {
  const nav = navigator as InstallNavigator;
  if (typeof nav.install !== "function") return false;
  const started = Date.now();
  try {
    await nav.install();
    return true;
  } catch (e) {
    // Annulation par la personne (après avoir vu la fenêtre) : rien d'autre à montrer.
    // Refus immédiat par le navigateur : on passe à la méthode suivante.
    return e instanceof DOMException && e.name === "AbortError" && Date.now() - started > 800;
  }
}

const STEP_ICONS: Record<InstallStepIcon, typeof Share> = { share: Share, add: SquarePlus, menu: EllipsisVertical, install: MonitorDown };

type Variant = "bouton" | "icone" | "menu" | "lien";
type Opened = { guide: InstallGuide; automatic: boolean; androidApp: boolean };

export function InstallAppButton({ variant = "bouton", label, className }: { variant?: Variant; label?: string; className?: string }) {
  const state = useInstallState();
  const [opened, setOpened] = useState<Opened | null>(null);
  const [busy, setBusy] = useState(false);

  if (state === "server" || state === "installed") return null;

  async function onClick() {
    setBusy(true);
    try {
      if (deferred ? await promptDeferred() : await nativeInstall()) return;
    } finally {
      setBusy(false);
    }
    const platform = detectInstallPlatform(navigator.userAgent, navigator.maxTouchPoints);
    setOpened({
      guide: installGuide(platform),
      automatic: canInstallAutomatically(platform),
      androidApp: platform === "in-app" && /Android/.test(navigator.userAgent),
    });
  }

  const text = label ?? (variant === "lien" ? "Installer l'application sur votre téléphone ou ordinateur" : "Installer l'application");
  const trigger =
    variant === "icone" ? (
      <Button variant="ghost" size="lg" className={cn("gap-2 px-2.5 sm:px-3", className)} onClick={onClick} disabled={busy}>
        <Download className="size-[18px]" aria-hidden />
        <span className="sr-only sm:not-sr-only">Installer</span>
        <span className="sr-only"> l&apos;application BRVM PILOT</span>
      </Button>
    ) : variant === "menu" ? (
      <button
        type="button"
        onClick={onClick}
        disabled={busy}
        className={cn("flex items-center gap-2 rounded-lg px-3 py-3 text-left text-base font-medium text-gold-text hover:bg-muted", className)}
      >
        <Download className="size-5" aria-hidden /> {text}
      </button>
    ) : variant === "lien" ? (
      <button
        type="button"
        onClick={onClick}
        disabled={busy}
        className={cn(
          "inline-flex items-center gap-2 text-sm font-medium text-gold-text hover:underline hover:underline-offset-2 disabled:opacity-60",
          className,
        )}
      >
        <Download className="size-4" aria-hidden /> {text}
      </button>
    ) : (
      <button type="button" onClick={onClick} disabled={busy} className={cn(buttonVariants({ variant: "outline", size: "lg" }), "gap-2", className)}>
        <Download className="size-4" aria-hidden /> {text}
      </button>
    );

  return (
    <>
      {trigger}
      {opened && <InstallDialog opened={opened} canPrompt={state === "prompt"} onClose={() => setOpened(null)} />}
    </>
  );
}

function InstallDialog({ opened, canPrompt, onClose }: { opened: Opened; canPrompt: boolean; onClose: () => void }) {
  const { guide, automatic, androidApp } = opened;
  const [timedOut, setTimedOut] = useState(false);

  // Navigateur capable d'installer : on attend son feu vert (jusqu'à 30 secondes lors d'une première visite).
  useEffect(() => {
    if (!automatic) return;
    const timer = window.setTimeout(() => setTimedOut(true), 45_000);
    return () => window.clearTimeout(timer);
  }, [automatic]);

  // Feu vert reçu juste après le clic (geste encore valable) : l'invite s'ouvre sans second geste.
  useEffect(() => {
    if (!automatic || !canPrompt) return;
    if ((navigator as InstallNavigator).userActivation?.isActive) {
      void promptDeferred().then((shown) => shown && onClose());
    }
  }, [automatic, canPrompt, onClose]);

  const steps = (
    <ol className="space-y-3">
      {guide.steps.map((step, i) => {
        const Icon = step.icon ? STEP_ICONS[step.icon] : null;
        return (
          <li key={i} className="flex gap-3">
            <span className="flex size-7 shrink-0 items-center justify-center rounded-full bg-gold-soft text-xs font-semibold text-gold-text">{i + 1}</span>
            <span className="flex-1 pt-0.5 leading-relaxed">
              {step.text}
              {Icon && <Icon className="ml-1.5 inline size-4 align-[-3px] text-gold-text" aria-hidden />}
            </span>
          </li>
        );
      })}
    </ol>
  );

  return (
    <Dialog open onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <div className="flex items-center gap-3 pr-8">
            <Image src="/icon-192.png" alt="" width={44} height={44} loading="eager" className="rounded-xl border" />
            <div>
              <DialogTitle className="text-lg">{automatic ? "Installer BRVM PILOT" : guide.title}</DialogTitle>
              <p className="mt-1 text-xs text-muted-foreground">BRVM PILOT · www.brvmpilot.com</p>
            </div>
          </div>
          <DialogDescription>
            Ouvrez BRVM PILOT en un geste depuis votre écran d&apos;accueil, en plein écran, comme une application. Très léger, sans passer
            par un magasin d&apos;applications.
          </DialogDescription>
        </DialogHeader>

        {automatic ? (
          <>
            {canPrompt ? (
              <Button size="lg" className="h-12 w-full gap-2 text-base" onClick={async () => (await promptDeferred()) && onClose()}>
                <Download className="size-5" aria-hidden /> Installer maintenant
              </Button>
            ) : timedOut ? (
              <p className="rounded-lg border p-3 leading-relaxed" role="status">
                Votre navigateur ne propose pas l&apos;installation directe pour le moment (l&apos;application est peut-être déjà installée).
                Utilisez l&apos;autre méthode ci-dessous.
              </p>
            ) : (
              <p className="flex items-start gap-3 rounded-lg border p-3 leading-relaxed" role="status">
                <Loader2 className="mt-0.5 size-5 shrink-0 animate-spin text-gold-text" aria-hidden />
                <span>
                  Votre navigateur prépare l&apos;installation. Lors d&apos;une première visite, cela peut prendre jusqu&apos;à 30 secondes :
                  gardez cette fenêtre ouverte, le bouton « Installer maintenant » apparaîtra ici.
                </span>
              </p>
            )}
            <details className="rounded-lg border p-3" open={timedOut || undefined}>
              <summary className="cursor-pointer font-medium marker:text-gold-text">Autre méthode : depuis le menu du navigateur</summary>
              <div className="mt-3">{steps}</div>
            </details>
          </>
        ) : (
          <>
            {guide.intro && <p className="leading-relaxed">{guide.intro}</p>}
            {androidApp && (
              <a
                href={`intent://${window.location.host}${window.location.pathname}#Intent;scheme=https;package=com.android.chrome;end`}
                className={cn(buttonVariants({ size: "lg" }), "h-12 w-full gap-2 text-base")}
              >
                <ExternalLink className="size-5" aria-hidden /> Ouvrir dans Chrome
              </a>
            )}
            {androidApp ? (
              <details className="rounded-lg border p-3">
                <summary className="cursor-pointer font-medium marker:text-gold-text">Autre méthode</summary>
                <div className="mt-3">{steps}</div>
              </details>
            ) : (
              steps
            )}
          </>
        )}
        {guide.note && <p className="rounded-lg bg-muted/60 p-3 text-xs leading-relaxed text-muted-foreground">{guide.note}</p>}
      </DialogContent>
    </Dialog>
  );
}
