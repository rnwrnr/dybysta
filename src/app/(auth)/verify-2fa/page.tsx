import { VerifyTwoFactor } from "@/components/settings/two-factor";
import { getServerT } from "@/lib/i18n/server";

export async function generateMetadata() {
  const { t } = await getServerT();
  return { title: t("Two-factor verification") };
}

export default function Page() {
  return <VerifyTwoFactor />;
}
