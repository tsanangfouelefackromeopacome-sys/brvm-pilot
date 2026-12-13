import type { Metadata } from "next";
import { InvestorProfileQuiz } from "@/components/tools/investor-profile-quiz";
import { ToolShell } from "@/components/tools/tool-shell";
import { getCourseTitles } from "@/server/queries/tools";

export const metadata: Metadata = { title: "Mon profil d'investisseur" };

export default async function InvestorProfilePage() {
  const courseTitles = await getCourseTitles();
  return (
    <ToolShell slug="profil-investisseur">
      <InvestorProfileQuiz courseTitles={courseTitles} />
    </ToolShell>
  );
}
