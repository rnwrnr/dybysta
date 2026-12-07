import Link from "next/link";
import { Logo } from "@/components/app/logo";
import { LanguageSwitch } from "@/lib/i18n/provider";
import { getServerT } from "@/lib/i18n/server";

export default async function AuthLayout({ children }: { children: React.ReactNode }) {
  const { t } = await getServerT();
  return (
    <div className="relative flex min-h-dvh flex-col items-center justify-center px-4 py-12">
      <div className="absolute top-4 right-4">
        <LanguageSwitch />
      </div>
      <div className="pointer-events-none absolute inset-x-0 top-0 -z-10 mx-auto h-80 max-w-2xl rounded-full bg-gradient-to-b from-sand-200/50 to-transparent blur-3xl" />
      <Link href="/" className="mb-8">
        <Logo />
      </Link>
      <div className="w-full max-w-sm">{children}</div>
      <Link href="/help" className="mt-6 text-[14px] text-muted-foreground hover:text-foreground">
        {t("Help & contact")}
      </Link>
    </div>
  );
}
