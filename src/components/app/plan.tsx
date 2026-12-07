"use client";
import * as React from "react";
import { useRouter } from "next/navigation";
import { Crown } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { isSupabaseConfigured } from "@/lib/config";
import { useT } from "@/lib/i18n/provider";
import { getSupabaseBrowser } from "@/lib/supabase/client";

export interface PlanInfo {
  plan: "free" | "premium";
  premium_until: string | null;
  used: number;
  limit: number;
  pending_requests: number;
  is_admin: boolean;
  price_month: number;
  price_year: number;
  kaspi_phone: string;
  kaspi_name: string;
  kaspi_link: string;
  /** Demo mode (no Supabase): plans are shown but nothing is charged or limited. */
  demo: boolean;
  /** The subscription database part (migration 0005) isn't installed yet. */
  unavailable: boolean;
}

const DEMO_PLAN: PlanInfo = {
  plan: "free",
  premium_until: null,
  used: 0,
  limit: 60,
  pending_requests: 0,
  is_admin: false,
  price_month: 1990,
  price_year: 17990,
  kaspi_phone: "",
  kaspi_name: "",
  kaspi_link: "",
  demo: true,
  unavailable: false,
};

interface PlanCtx {
  plan: PlanInfo | null;
  refresh: () => Promise<void>;
  openUpgrade: () => void;
}
const Ctx = React.createContext<PlanCtx | null>(null);

export function PlanProvider({ children }: { children: React.ReactNode }) {
  const [plan, setPlan] = React.useState<PlanInfo | null>(isSupabaseConfigured ? null : DEMO_PLAN);
  const [upgradeOpen, setUpgradeOpen] = React.useState(false);

  const refresh = React.useCallback(async () => {
    if (!isSupabaseConfigured) return;
    const { data, error } = await getSupabaseBrowser().rpc("my_plan");
    if (error) {
      setPlan({ ...DEMO_PLAN, demo: false, unavailable: true });
      return;
    }
    setPlan({ ...(data as Omit<PlanInfo, "demo" | "unavailable">), demo: false, unavailable: false });
  }, []);

  React.useEffect(() => {
    refresh();
    const onUsed = () => refresh();
    const onLimit = () => {
      refresh();
      setUpgradeOpen(true);
    };
    window.addEventListener("dybysta:ai-used", onUsed);
    window.addEventListener("dybysta:limit-reached", onLimit);
    return () => {
      window.removeEventListener("dybysta:ai-used", onUsed);
      window.removeEventListener("dybysta:limit-reached", onLimit);
    };
  }, [refresh]);

  return (
    <Ctx.Provider value={{ plan, refresh, openUpgrade: () => setUpgradeOpen(true) }}>
      {children}
      <UpgradeDialog open={upgradeOpen} onOpenChange={setUpgradeOpen} plan={plan} />
    </Ctx.Provider>
  );
}

export function usePlan() {
  const v = React.useContext(Ctx);
  if (!v) throw new Error("usePlan must be used inside <PlanProvider>");
  return v;
}

/** Premium price in US dollars, shown next to the tenge price (payment is in tenge via Kaspi). */
export const PREMIUM_USD = "$3.99";

export function formatTenge(n: number) {
  return `${n.toLocaleString("ru-RU")} ₸`;
}

function UpgradeDialog({ open, onOpenChange, plan }: { open: boolean; onOpenChange: (o: boolean) => void; plan: PlanInfo | null }) {
  const { t } = useT();
  const router = useRouter();
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <span className="mb-1 inline-flex size-11 items-center justify-center rounded-2xl bg-accent text-sand-700">
            <Crown className="size-5" />
          </span>
          <DialogTitle>{t("You've reached the free limit")}</DialogTitle>
          <DialogDescription>
            {t("The free plan includes {n} AI actions a month. With Premium, voice and AI are unlimited.", { n: plan?.limit ?? 60 })}
          </DialogDescription>
        </DialogHeader>
        <p className="text-[15px]">
          {t("Premium: {month} per month.", { month: `${formatTenge(plan?.price_month ?? 1990)} (${PREMIUM_USD})` })}
        </p>
        <DialogFooter>
          <Button variant="outline" onClick={() => onOpenChange(false)}>
            {t("Later")}
          </Button>
          <Button
            onClick={() => {
              onOpenChange(false);
              router.push("/pricing");
            }}
          >
            <Crown /> {t("Get Premium")}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

/** Small badge for the sidebar: plan name, or free usage left. */
export function PlanBadge() {
  const { plan } = usePlan();
  const { t } = useT();
  if (!plan || plan.unavailable) return null;
  if (plan.plan === "premium")
    return (
      <span className="inline-flex items-center gap-1 rounded-md bg-sand-200 px-1.5 py-0.5 text-[12px] font-semibold text-sand-800">
        <Crown className="size-3" /> {t("Premium")}
      </span>
    );
  return <span className="text-[12px] text-muted-foreground">{t("Free · {used}/{limit} AI", { used: plan.used, limit: plan.limit })}</span>;
}
