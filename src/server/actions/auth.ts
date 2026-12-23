"use server";

import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { clientKey, rateLimit, resetRateLimit } from "@/lib/rate-limit";
import { safeRedirectPath } from "@/lib/auth/routes";
import { authEmailsEnabled } from "@/lib/auth/emails";
import {
  forgotPasswordSchema,
  resetPasswordSchema,
  signInSchema,
  signUpSchema,
} from "@/lib/validation/auth";
import { zodFieldErrors, type ActionResult } from "./types";

function siteUrl() {
  return process.env.NEXT_PUBLIC_SITE_URL ?? "http://localhost:3000";
}

/** Traduit les erreurs Supabase Auth en messages français sans divulguer d'information sensible. */
function authErrorMessage(code: string | undefined, fallback: string) {
  switch (code) {
    case "invalid_credentials":
      return "Adresse e-mail ou mot de passe incorrect.";
    case "email_not_confirmed":
      return "Veuillez confirmer votre adresse e-mail avant de vous connecter (vérifiez votre boîte de réception).";
    case "weak_password":
      return "Mot de passe trop faible : au moins 8 caractères avec des lettres et des chiffres.";
    case "over_email_send_rate_limit":
    case "over_request_rate_limit":
      return "Trop de tentatives. Patientez quelques minutes avant de réessayer.";
    case "user_banned":
      return "Ce compte est suspendu. Pour toute question, écrivez-nous depuis la page Contact.";
    case "same_password":
      return "Le nouveau mot de passe doit être différent de l'ancien.";
    case "user_already_exists":
    case "email_exists":
      return "Si cette adresse n'est pas déjà utilisée, un e-mail de confirmation vient d'être envoyé.";
    default:
      return fallback;
  }
}

export async function signUpAction(input: unknown): Promise<ActionResult> {
  const limit = rateLimit(await clientKey("signup"), 5, 15 * 60_000);
  if (!limit.ok) return { ok: false, error: `Trop de tentatives. Réessayez dans ${Math.ceil(limit.retryAfterSec / 60)} min.` };

  const parsed = signUpSchema.safeParse(input);
  if (!parsed.success) {
    return { ok: false, error: "Vérifiez les champs du formulaire.", fieldErrors: zodFieldErrors(parsed.error.issues) };
  }
  const { email, password, fullName } = parsed.data;
  const supabase = await createClient();
  const { data, error } = await supabase.auth.signUp({
    email,
    password,
    options: {
      data: { full_name: fullName },
      emailRedirectTo: `${siteUrl()}/auth/confirm?next=/bienvenue`,
    },
  });
  const alreadyExists = error?.code === "user_already_exists" || error?.code === "email_exists";
  if (error && !alreadyExists) {
    return { ok: false, error: authErrorMessage(error.code, "Inscription impossible pour le moment. Réessayez plus tard.") };
  }

  const emails = authEmailsEnabled();
  // Confirmation d'inscription désactivée dans Supabase : la session s'ouvre tout de suite.
  if (data.session) redirect("/bienvenue");
  if (alreadyExists) {
    return {
      ok: false,
      error: emails
        ? "Un compte existe déjà avec cette adresse. Connectez-vous ; en cas d'oubli, utilisez « Mot de passe oublié »."
        : "Un compte existe déjà avec cette adresse. Connectez-vous ; en cas d'oubli du mot de passe, écrivez-nous depuis la page Contact.",
    };
  }
  // Confirmation demandée par Supabase. Avec les e-mails actifs, message identique que l'adresse
  // existe ou non (pas d'énumération des comptes) ; sans e-mails, ne rien promettre de faux.
  return emails
    ? { ok: true, message: "Un e-mail de confirmation vient de vous être envoyé : cliquez sur le lien pour activer votre compte." }
    : { ok: true, message: "Vous pouvez maintenant vous connecter." };
}

export async function signInAction(input: unknown, next?: string): Promise<ActionResult> {
  const parsed = signInSchema.safeParse(input);
  if (!parsed.success) {
    return { ok: false, error: "Vérifiez les champs du formulaire.", fieldErrors: zodFieldErrors(parsed.error.issues) };
  }
  // Limitation par IP et par adresse e-mail (protection contre la force brute)
  const ipKey = await clientKey("signin");
  const emailKey = `signin-email:${parsed.data.email.toLowerCase()}`;
  const ipLimit = rateLimit(ipKey, 20, 15 * 60_000);
  const emailLimit = rateLimit(emailKey, 8, 15 * 60_000);
  if (!ipLimit.ok || !emailLimit.ok) {
    const wait = Math.max(ipLimit.retryAfterSec, emailLimit.retryAfterSec);
    return { ok: false, error: `Trop de tentatives de connexion. Réessayez dans ${Math.ceil(wait / 60)} min.` };
  }

  const supabase = await createClient();
  const { error } = await supabase.auth.signInWithPassword(parsed.data);
  if (error) {
    return { ok: false, error: authErrorMessage(error.code, "Connexion impossible pour le moment.") };
  }
  // Seuls les échecs doivent compter : une connexion réussie remet les compteurs à zéro.
  resetRateLimit(emailKey);
  resetRateLimit(ipKey);
  redirect(safeRedirectPath(next));
}

export async function signOutAction() {
  const supabase = await createClient();
  await supabase.auth.signOut();
  redirect("/connexion?deconnecte=1");
}

const RESET_BY_EMAIL_UNAVAILABLE =
  "La réinitialisation par e-mail n'est pas disponible pendant la phase de test. Écrivez-nous depuis la page Contact : un administrateur vous donnera un mot de passe temporaire.";

export async function forgotPasswordAction(input: unknown): Promise<ActionResult> {
  const limit = rateLimit(await clientKey("forgot"), 5, 15 * 60_000);
  if (!limit.ok) return { ok: false, error: "Trop de demandes. Réessayez dans quelques minutes." };

  if (!authEmailsEnabled()) {
    return { ok: false, error: RESET_BY_EMAIL_UNAVAILABLE };
  }
  const parsed = forgotPasswordSchema.safeParse(input);
  if (!parsed.success) {
    return { ok: false, error: "Adresse e-mail invalide.", fieldErrors: zodFieldErrors(parsed.error.issues) };
  }
  const supabase = await createClient();
  await supabase.auth.resetPasswordForEmail(parsed.data.email, {
    redirectTo: `${siteUrl()}/auth/confirm?next=/reinitialiser-mot-de-passe`,
  });
  // Réponse identique dans tous les cas (pas d'énumération des comptes)
  return {
    ok: true,
    message: "Si un compte existe pour cette adresse, un lien de réinitialisation vient d'être envoyé.",
  };
}

export async function resetPasswordAction(input: unknown): Promise<ActionResult> {
  const parsed = resetPasswordSchema.safeParse(input);
  if (!parsed.success) {
    return { ok: false, error: "Vérifiez les champs du formulaire.", fieldErrors: zodFieldErrors(parsed.error.issues) };
  }
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) {
    return { ok: false, error: "Lien expiré ou invalide. Recommencez la procédure « Mot de passe oublié »." };
  }
  const { error } = await supabase.auth.updateUser({ password: parsed.data.password });
  if (error) return { ok: false, error: authErrorMessage(error.code, "Modification impossible pour le moment.") };
  return { ok: true, message: "Votre mot de passe a été modifié." };
}
