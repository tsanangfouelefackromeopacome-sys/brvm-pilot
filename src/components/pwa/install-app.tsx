"use client";

import { Download, EllipsisVertical, MonitorDown, Share, SquarePlus } from "lucide-react";
import Image from "next/image";
import { useState, useSyncExternalStore } from "react";
import { Button, buttonVariants } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { detectInstallPlatform, installGuide, type InstallGuide, type InstallStepIcon } from "@/lib/pwa/install";
import { cn } from "@/lib/utils";

/**
 * Bouton « Installer l'application » : installation en un clic quand le navigateur le propose
 * (Chrome, Edge, Android), sinon guide pas à pas adapté à l'appareil (iPhone, iPad, Mac, Firefox,
 * navigateurs intégrés de WhatsApp, Facebook ou TikTok). Masqué dans l'application déjà installée.
 */

interface BeforeInstallPromptEvent extends Event {
  prompt(): Promise<void>;
  userChoice: Promise<{ outcome: "accepted" | "dismissed" }>;
}

type InstallState = "server" | "installed" | "prompt" | "manual";

let deferred: BeforeInstallPromptEvent | null = null;
let installedNow = false;
const listeners = new Set<() => void>();
const emit = () => listeners.forEach((l) => l());

if (typeof window !== "undefined") {
  // Événement gardé pour le clic sur « Installer » ; l'invite propre au navigateur reste possible.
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
  const standalone =
    window.matchMedia("(display-mode: standalone)").matches || (navigator as Navigator & { standalone?: boolean }).standalone === true;
  if (standalone || installedNow) return "installed";
  return deferred ? "prompt" : "manual";
}

function useInstallState() {
  return useSyncExternalStore(subscribe, snapshot, () => "server" as const);
}

const STEP_ICONS: Record<InstallStepIcon, typeof Share> = { share: Share, add: SquarePlus, menu: EllipsisVertical, install: MonitorDown };

type Variant = "bouton" | "icone" | "menu" | "lien";

export function InstallAppButton({ variant = "bouton", label, className }: { variant?: Variant; label?: string; className?: string }) {
  const state = useInstallState();
  const [guide, setGuide] = useState<InstallGuide | null>(null);
  const [busy, setBusy] = useState(false);

  if (state === "server" || state === "installed") return null;

  async function promptInstall() {
    const event = deferred;
    if (!event) return false;
    deferred = null;
    setBusy(true);
    try {
      await event.prompt();
      await event.userChoice;
      return true;
    } catch {
      return false;
    } finally {
      setBusy(false);
      emit();
    }
  }

  async function onClick() {
    if (state === "prompt" && (await promptInstall())) return;
    setGuide(installGuide(detectInstallPlatform(navigator.userAgent, navigator.maxTouchPoints)));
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
      <InstallDialog guide={guide} onClose={() => setGuide(null)} onPrompt={promptInstall} canPrompt={state === "prompt"} />
    </>
  );
}

function InstallDialog({
  guide,
  onClose,
  onPrompt,
  canPrompt,
}: {
  guide: InstallGuide | null;
  onClose: () => void;
  onPrompt: () => Promise<boolean>;
  canPrompt: boolean;
}) {
  return (
    <Dialog open={guide !== null} onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="sm:max-w-md">
        {guide && (
          <>
            <DialogHeader>
              <div className="flex items-center gap-3">
                <Image src="/icon-192.png" alt="" width={44} height={44} loading="eager" className="rounded-xl border" />
                <div>
                  <DialogTitle className="text-lg">{guide.title}</DialogTitle>
                  <p className="mt-1 text-xs text-muted-foreground">BRVM PILOT · www.brvmpilot.com</p>
                </div>
              </div>
              <DialogDescription>
                Ouvrez BRVM PILOT en un geste depuis votre écran d&apos;accueil, en plein écran, comme une application. Très léger, sans
                passer par un magasin d&apos;applications.
              </DialogDescription>
            </DialogHeader>
            {canPrompt && (
              <Button size="lg" className="w-full gap-2" onClick={async () => (await onPrompt()) && onClose()}>
                <Download className="size-4" aria-hidden /> Installer maintenant
              </Button>
            )}
            <ol className="space-y-3">
              {guide.steps.map((step, i) => {
                const Icon = step.icon ? STEP_ICONS[step.icon] : null;
                return (
                  <li key={i} className="flex gap-3">
                    <span className="flex size-7 shrink-0 items-center justify-center rounded-full bg-gold-soft text-xs font-semibold text-gold-text">
                      {i + 1}
                    </span>
                    <span className="flex-1 pt-0.5 leading-relaxed">
                      {step.text}
                      {Icon && <Icon className="ml-1.5 inline size-4 align-[-3px] text-gold-text" aria-hidden />}
                    </span>
                  </li>
                );
              })}
            </ol>
            {guide.note && <p className="rounded-lg bg-muted/60 p-3 text-xs leading-relaxed text-muted-foreground">{guide.note}</p>}
          </>
        )}
      </DialogContent>
    </Dialog>
  );
}
