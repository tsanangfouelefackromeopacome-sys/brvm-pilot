import { z } from "zod";

export const emailSchema = z
  .string({ error: "L'adresse e-mail est requise." })
  .trim()
  .toLowerCase()
  .email("Adresse e-mail invalide.")
  .max(254, "Adresse e-mail trop longue.");

export const passwordSchema = z
  .string({ error: "Le mot de passe est requis." })
  .min(8, "Au moins 8 caractères.")
  .max(72, "72 caractères maximum.")
  .regex(/[A-Za-z]/, "Au moins une lettre.")
  .regex(/[0-9]/, "Au moins un chiffre.");

export const signUpSchema = z
  .object({
    fullName: z.string().trim().min(2, "Indiquez votre nom (2 caractères minimum).").max(120),
    email: emailSchema,
    password: passwordSchema,
    confirmPassword: z.string(),
    acceptTerms: z.literal(true, { error: "Vous devez accepter les conditions d'utilisation." }),
  })
  .refine((d) => d.password === d.confirmPassword, {
    path: ["confirmPassword"],
    message: "Les mots de passe ne correspondent pas.",
  });

export const signInSchema = z.object({
  email: emailSchema,
  password: z.string().min(1, "Le mot de passe est requis.").max(72),
});

export const forgotPasswordSchema = z.object({ email: emailSchema });

export const resetPasswordSchema = z
  .object({ password: passwordSchema, confirmPassword: z.string() })
  .refine((d) => d.password === d.confirmPassword, {
    path: ["confirmPassword"],
    message: "Les mots de passe ne correspondent pas.",
  });

export type SignUpInput = z.infer<typeof signUpSchema>;
export type SignInInput = z.infer<typeof signInSchema>;
