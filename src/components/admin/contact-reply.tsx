"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { Eye, EyeOff, Loader2, Mail, Send, Sparkles } from "lucide-react";
import { useEffect, useId, useMemo, useRef, useState, useTransition } from "react";
import { useForm, useWatch } from "react-hook-form";
import { toast } from "sonner";
import { CheckboxField as Checkbox } from "@/components/forms/checkbox-field";
import { Field, FormAlert } from "@/components/forms/field";
import { NativeSelect } from "@/components/forms/native-select";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { buildReplyHtml, defaultReplyBody, defaultReplySubject, type ReplySignature } from "@/lib/contact/reply";
import { contactReplySchema, MAILBOXES, type ContactReplyInput, type ContactReplyValues, type Mailbox } from "@/lib/validation/contact";
import { replyContactMessageAction, suggestContactReplyAction } from "@/server/actions/admin/contact";

/**
 * Bouton « Répondre » d'un message de contact et formulaire de réponse intégré :
 * l'e-mail part du serveur (adresse support), sans dépendre d'une messagerie installée sur l'appareil.
 * Les autres actions du message sont passées en enfants pour rester sur la même ligne.
 */
export function ContactReply({
  message,
  subjectLabel,
  alreadyHandled,
  defaultMailbox,
  senders,
  ready,
  siteUrl,
  signatures,
  original,
  ai,
  children,
}: {
  message: { id: string; name: string; email: string };
  subjectLabel: string;
  alreadyHandled: boolean;
  /** Adresse proposée selon l'objet du message : support@ (assistance) ou contact@ (communication générale) */
  defaultMailbox: Mailbox;
  /** Expéditeur et adresse de réponse de chaque boîte */
  senders: Record<Mailbox, { from: string; address: string | null }>;
  /** Un envoi réel est possible (service d'e-mails configuré) */
  ready: boolean;
  /** Site officiel : liens et images de l'aperçu */
  siteUrl: string;
  /** Signature pré-remplie pour chaque adresse (celle de la dernière réponse envoyée depuis cette adresse) */
  signatures: Record<Mailbox, ReplySignature>;
  original: { dateLabel: string; message: string };
  /** Assistant IA : suggestion déjà rédigée à la réception du message, et disponibilité du service */
  ai: { suggestion: string | null; ready: boolean };
  children?: React.ReactNode;
}) {
  const uid = useId();
  const formId = `${uid}-reponse`;
  const [open, setOpen] = useState(false);
  const [preview, setPreview] = useState(false);
  const [serverError, setServerError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();
  const [suggesting, startSuggesting] = useTransition();
  /** Le texte affiché vient de l'assistant IA (et n'a pas encore été retouché) */
  const [fromAi, setFromAi] = useState(Boolean(ai.suggestion));
  const [aiNotice, setAiNotice] = useState<string | null>(null);
  const askedRef = useRef(false);
  const bodyRef = useRef<HTMLTextAreaElement | null>(null);

  const defaults: ContactReplyInput = {
    messageId: message.id,
    mailbox: defaultMailbox,
    subject: defaultReplySubject(subjectLabel),
    body: ai.suggestion ?? defaultReplyBody(message.name),
    signature: { name: signatures[defaultMailbox].name, title: signatures[defaultMailbox].title, phone: signatures[defaultMailbox].phone ?? "" },
    quoteOriginal: true,
    markHandled: !alreadyHandled,
  };
  const form = useForm<ContactReplyInput, unknown, ContactReplyValues>({ resolver: zodResolver(contactReplySchema), defaultValues: defaults });
  const { errors } = form.formState;
  const { ref: bodyRegisterRef, ...bodyField } = form.register("body");
  const watched = useWatch({ control: form.control });
  const mailbox: Mailbox = watched.mailbox === "contact" ? "contact" : watched.mailbox === "support" ? "support" : defaultMailbox;
  const sender = senders[mailbox];
  const { onChange: onMailboxChange, ...mailboxField } = form.register("mailbox");
  /** Changer d'adresse remplace la signature par celle de la nouvelle adresse, sauf si elle a été retouchée. */
  const changeMailbox = (e: React.ChangeEvent<HTMLSelectElement>) => {
    const next: Mailbox = e.target.value === "contact" ? "contact" : "support";
    const prev = signatures[next === "support" ? "contact" : "support"];
    const cur = form.getValues("signature");
    if (cur.name === prev.name && cur.title === prev.title && (cur.phone ?? "") === (prev.phone ?? "")) {
      form.setValue("signature", { name: signatures[next].name, title: signatures[next].title, phone: signatures[next].phone ?? "" });
    }
    void onMailboxChange(e);
  };
  // Aperçu fidèle : le même modèle que celui envoyé par le serveur
  const previewHtml = useMemo(
    () =>
      preview
        ? buildReplyHtml({
            subject: watched.subject ?? "",
            body: watched.body ?? "",
            signature: { name: watched.signature?.name ?? "", title: watched.signature?.title ?? "", phone: watched.signature?.phone ?? "" },
            brand: { siteUrl, contactEmail: sender.address },
            original: watched.quoteOriginal ? { name: message.name, ...original } : null,
          })
        : "",
    [preview, watched, siteUrl, sender.address, message.name, original],
  );

  // À l'ouverture : curseur placé juste après la formule d'appel, prêt à écrire
  useEffect(() => {
    if (!open || !bodyRef.current) return;
    const el = bodyRef.current;
    const at = el.value.indexOf("\n\n");
    el.focus();
    if (at >= 0) el.setSelectionRange(at + 2, at + 2);
  }, [open]);

  /** Demande une suggestion à l'assistant IA et la place dans le texte de la réponse. */
  const suggest = () => {
    setAiNotice(null);
    startSuggesting(async () => {
      const res = await suggestContactReplyAction(message.id);
      if (res.ok && res.data) {
        form.setValue("body", res.data.text, { shouldDirty: true, shouldValidate: form.formState.isSubmitted });
        setFromAi(true);
      } else if (!res.ok) setAiNotice(res.error);
    });
  };

  // Message sans suggestion (reçu avant la mise en service, ou rédaction automatique manquée) : on la demande à l'ouverture
  useEffect(() => {
    if (!open || ai.suggestion || !ai.ready || askedRef.current) return;
    askedRef.current = true;
    suggest();
    // eslint-disable-next-line react-hooks/exhaustive-deps -- une seule demande automatique par ouverture du formulaire
  }, [open]);

  const close = () => {
    setOpen(false);
    setPreview(false);
    setServerError(null);
  };

  const onSubmit = form.handleSubmit((values) => {
    setServerError(null);
    startTransition(async () => {
      const res = await replyContactMessageAction(values);
      if (res.ok) {
        toast.success(res.message ?? "Réponse envoyée.");
        form.reset({ ...defaults, mailbox: values.mailbox, signature: values.signature });
        setOpen(false);
        setPreview(false);
      } else {
        setServerError(res.error);
        if (res.fieldErrors) for (const [k, m] of Object.entries(res.fieldErrors)) form.setError(k as keyof ContactReplyInput, { message: m[0] });
      }
    });
  });

  return (
    <div className="mt-3 border-t pt-3">
      <div className="flex flex-wrap gap-2">
        <Button
          type="button"
          size="sm"
          variant={open ? "default" : "outline"}
          aria-expanded={open}
          aria-controls={formId}
          onClick={() => (open ? close() : setOpen(true))}
        >
          <Mail aria-hidden /> Répondre
        </Button>
        {children}
      </div>

      {open && (
        <form id={formId} onSubmit={onSubmit} noValidate className="mt-3 space-y-3 rounded-lg border bg-muted/30 p-3 sm:p-4" aria-label={`Réponse à ${message.name}`}>
          <Field
            id={`${uid}-adresse`}
            label="Envoyer depuis"
            error={errors.mailbox?.message}
            hint={`Proposée selon l'objet du message. ${sender.address ? `Ses réponses arriveront sur ${sender.address}.` : ""}`}
          >
            <NativeSelect id={`${uid}-adresse`} {...mailboxField} onChange={changeMailbox}>
              {(["support", "contact"] as const).map((box) => (
                <option key={box} value={box}>
                  {senders[box].from} · {MAILBOXES[box].label}
                </option>
              ))}
            </NativeSelect>
          </Field>
          <dl className="grid gap-x-3 gap-y-1 text-xs sm:grid-cols-[auto_1fr]">
            <dt className="text-muted-foreground">À</dt>
            <dd className="font-medium break-all">{message.email}</dd>
          </dl>

          {!ready && (
            <FormAlert kind="error">
              Le service d&apos;e-mails n&apos;est pas configuré sur ce serveur : la réponse ne pourra pas partir.
            </FormAlert>
          )}
          {serverError && <FormAlert kind="error">{serverError}</FormAlert>}

          <Field id={`${uid}-objet`} label="Objet" error={errors.subject?.message}>
            <Input id={`${uid}-objet`} className="h-10" maxLength={200} {...form.register("subject")} />
          </Field>
          <Field
            id={`${uid}-texte`}
            label="Votre réponse"
            error={errors.body?.message}
            hint={
              suggesting
                ? "L'assistant IA rédige une suggestion à partir du message…"
                : fromAi
                  ? "Suggestion rédigée par l'assistant IA d'après le message : relisez-la et modifiez-la si besoin avant d'envoyer."
                  : undefined
            }
          >
            <Textarea
              id={`${uid}-texte`}
              rows={9}
              maxLength={8000}
              className="text-sm leading-relaxed"
              {...bodyField}
              readOnly={suggesting}
              aria-busy={suggesting}
              onChange={(e) => {
                void bodyField.onChange(e);
                setFromAi(false);
              }}
              ref={(el) => {
                bodyRegisterRef(el);
                bodyRef.current = el;
              }}
            />
          </Field>
          {(ai.ready || aiNotice) && (
            <div className="-mt-1 flex flex-wrap items-center gap-2">
              {ai.ready && (
                <Button type="button" size="sm" variant="outline" onClick={suggest} disabled={suggesting || pending}>
                  {suggesting ? <Loader2 className="animate-spin" aria-hidden /> : <Sparkles aria-hidden />}
                  {suggesting ? "Rédaction…" : fromAi ? "Nouvelle suggestion" : "Suggestion de l'IA"}
                </Button>
              )}
              {aiNotice && (
                <p role="status" className="text-xs text-muted-foreground">
                  {aiNotice}
                </p>
              )}
            </div>
          )}
          <fieldset className="space-y-3 rounded-lg border bg-background/60 p-3">
            <legend className="px-1 text-sm font-medium">Signature</legend>
            <p className="-mt-1 text-xs text-muted-foreground">
              Signature de l&apos;équipe, ajoutée sous votre texte avec le logo, l&apos;adresse de contact, le site, la chaîne et le groupe WhatsApp, TikTok, YouTube et Facebook. Aucun nom de personne n&apos;apparaît. Modifiable à chaque envoi : la réponse suivante reprend la dernière utilisée depuis la même adresse.
            </p>
            <div className="grid gap-3 sm:grid-cols-3">
              <Field id={`${uid}-sig-nom`} label="Service" error={errors.signature?.name?.message}>
                <Input id={`${uid}-sig-nom`} className="h-10" maxLength={80} placeholder="Service client" {...form.register("signature.name")} />
              </Field>
              <Field id={`${uid}-sig-fonction`} label="Mention" optional error={errors.signature?.title?.message}>
                <Input id={`${uid}-sig-fonction`} className="h-10" maxLength={80} placeholder="L'équipe BRVM PILOT" {...form.register("signature.title")} />
              </Field>
              <Field id={`${uid}-sig-tel`} label="Téléphone / WhatsApp" optional error={errors.signature?.phone?.message}>
                <Input id={`${uid}-sig-tel`} className="h-10" maxLength={30} inputMode="tel" placeholder="Numéro du service" {...form.register("signature.phone")} />
              </Field>
            </div>
          </fieldset>
          <div className="space-y-2">
            <Checkbox id={`${uid}-citer`} label="Citer son message sous ma réponse" {...form.register("quoteOriginal")} />
            {!alreadyHandled && <Checkbox id={`${uid}-traite`} label="Marquer le message comme traité après l'envoi" {...form.register("markHandled")} />}
          </div>
          <div className="flex flex-wrap gap-2">
            <Button type="submit" disabled={pending}>
              <Send aria-hidden /> {pending ? "Envoi…" : "Envoyer la réponse"}
            </Button>
            <Button type="button" variant="outline" onClick={() => setPreview((v) => !v)} aria-expanded={preview}>
              {preview ? <EyeOff aria-hidden /> : <Eye aria-hidden />} {preview ? "Masquer l'aperçu" : "Aperçu de l'e-mail"}
            </Button>
            <Button type="button" variant="ghost" onClick={close} disabled={pending}>
              Annuler
            </Button>
          </div>
          {preview && (
            <iframe
              title="Aperçu de l'e-mail tel que le destinataire le recevra"
              srcDoc={previewHtml}
              sandbox=""
              className="h-[640px] w-full rounded-lg border bg-white"
            />
          )}
        </form>
      )}
    </div>
  );
}
