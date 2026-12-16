import { useSearchParams } from "react-router-dom";
import { Screen, Segmented } from "@/ui/kit";
import { PlansTab } from "./BenefitPlans";
import { LifeEventsTab } from "./BenefitLifeEvents";
import { InsuranceTab } from "./BenefitInsurance";
import { EquityTab } from "./BenefitEquity";

type Tab = "plans" | "life" | "insurance" | "equity";
const TABS: Tab[] = ["plans", "life", "insurance", "equity"];

/** Benefits hub: plans & flex basket, life events, group insurance (e-card + claims) and equity grants. */
export function BenefitsScreen() {
  const [params, setParams] = useSearchParams();
  const raw = params.get("tab") as Tab | null;
  const tab: Tab = raw && TABS.includes(raw) ? raw : "plans";
  const setTab = (t: Tab) => setParams(t === "plans" ? {} : { tab: t }, { replace: true });

  return (
    <Screen title="Benefits & insurance" back>
      <Segmented<Tab>
        value={tab}
        onChange={setTab}
        options={[
          { value: "plans", label: "Plans" },
          { value: "life", label: "Life events" },
          { value: "insurance", label: "Insurance" },
          { value: "equity", label: "Equity" },
        ]}
      />
      {tab === "plans" && <PlansTab />}
      {tab === "life" && <LifeEventsTab onGoToPlans={() => setTab("plans")} />}
      {tab === "insurance" && <InsuranceTab />}
      {tab === "equity" && <EquityTab />}
    </Screen>
  );
}
