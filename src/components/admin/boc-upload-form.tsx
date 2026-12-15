"use client";

import { useRef, useState, useTransition } from "react";
import { FileUp } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { createClient } from "@/lib/supabase/client";
import { importUploadedBocAction, prepareBocUploadAction } from "@/server/actions/admin/boc";

const MAX_BYTES = 20 * 1024 * 1024;
type Step = "envoi" | "lecture" | null;

/**
 * Import manuel du BOC : l'administrateur envoie le PDF officiel téléchargé sur brvm.org.
 * Le fichier part directement vers un stockage privé (lien signé délivré par le serveur),
 * puis le serveur le lit et le contrôle comme l'import automatique.
 */
export function BocUploadForm() {
  const inputRef = useRef<HTMLInputElement>(null);
  const [file, setFile] = useState<File | null>(null);
  const [step, setStep] = useState<Step>(null);
  const [pending, startTransition] = useTransition();
  const busy = pending || step !== null;

  function submit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (!file) {
      toast.error("Choisissez d'abord le fichier PDF du bulletin.");
      return;
    }
    const isPdf = file.type === "application/pdf" || (!file.type && /\.pdf$/i.test(file.name));
    if (!isPdf) {
      toast.error("Seuls les fichiers PDF sont acceptés.");
      return;
    }
    if (file.size > MAX_BYTES) {
      toast.error("Fichier trop volumineux (20 Mo au maximum).");
      return;
    }
    startTransition(async () => {
      try {
        setStep("envoi");
        const prepared = await prepareBocUploadAction({ size: file.size, type: file.type });
        if (!prepared.ok || !prepared.data) {
          toast.error(prepared.ok ? "Envoi impossible." : prepared.error);
          return;
        }
        const { path, token } = prepared.data;
        const { error } = await createClient().storage.from("boc-manuel").uploadToSignedUrl(path, token, file, { contentType: "application/pdf" });
        if (error) {
          toast.error("L'envoi du fichier a échoué. Vérifiez votre connexion puis réessayez.");
          return;
        }
        setStep("lecture");
        const res = await importUploadedBocAction({ path, fileName: file.name });
        if (res.ok) {
          toast.success(res.message ?? "Bulletin importé.");
          setFile(null);
          if (inputRef.current) inputRef.current.value = "";
        } else {
          toast.error(res.error);
        }
      } finally {
        setStep(null);
      }
    });
  }

  return (
    <form onSubmit={submit} className="space-y-2 rounded-lg border border-dashed p-3">
      <div className="space-y-1">
        <Label htmlFor="boc-fichier">Importer le BOC moi-même (fichier PDF)</Label>
        <p id="boc-fichier-aide" className="text-xs text-muted-foreground">
          Si le bulletin n&apos;est pas encore importé automatiquement, téléchargez le PDF officiel sur brvm.org (rubrique « Bulletins
          officiels de la cote ») puis envoyez-le ici. Mêmes contrôles que l&apos;import automatique : si un seul contrôle échoue, rien
          n&apos;est modifié. Une séance déjà importée n&apos;est pas remplacée. 20 Mo au maximum.
        </p>
      </div>
      <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
        <Input
          ref={inputRef}
          id="boc-fichier"
          type="file"
          accept="application/pdf,.pdf"
          aria-describedby="boc-fichier-aide"
          disabled={busy}
          onChange={(e) => setFile(e.currentTarget.files?.[0] ?? null)}
          className="h-9 sm:max-w-sm"
        />
        <Button type="submit" size="sm" disabled={busy || !file}>
          <FileUp className={busy ? "animate-pulse" : undefined} aria-hidden />
          {step === "envoi" ? "Envoi du fichier…" : step === "lecture" ? "Lecture et contrôles…" : "Importer ce fichier"}
        </Button>
      </div>
    </form>
  );
}
