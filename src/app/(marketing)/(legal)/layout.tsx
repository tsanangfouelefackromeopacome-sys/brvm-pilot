import { SubNav } from "@/components/common/sub-nav";

const LEGAL_NAV = [
  { href: "/mentions-legales", label: "Mentions légales" },
  { href: "/confidentialite", label: "Confidentialité" },
  { href: "/conditions", label: "Conditions d'utilisation" },
  { href: "/contact", label: "Contact" },
] as const;

export default function LegalLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className="mx-auto w-full max-w-3xl px-4 py-10 sm:px-6 sm:py-14">
      <div className="mb-8">
        <SubNav items={LEGAL_NAV} label="Informations légales" />
      </div>
      {children}
    </div>
  );
}
