import "server-only";

/**
 * Les e-mails d'authentification (confirmation d'inscription, réinitialisation du
 * mot de passe) sont-ils envoyés ? Tant qu'aucun service d'e-mail n'est branché à
 * Supabase, ils sont désactivés : l'inscription donne un accès immédiat et un
 * administrateur dépanne les mots de passe oubliés (mot de passe temporaire).
 */
export function authEmailsEnabled() {
  return process.env.AUTH_EMAILS !== "desactives";
}
