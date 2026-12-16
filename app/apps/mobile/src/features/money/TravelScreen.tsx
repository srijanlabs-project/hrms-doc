import { useMemo, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { Plane, Plus } from "lucide-react";
import { useSearchParams } from "react-router-dom";
import { apiGet } from "@/lib/api/client";
import { fmtMoney } from "@/lib/format";
import { Button, EmptyState, ListCard, ListRow, LoadingList, Screen, Segmented } from "@/ui/kit";
import { NewTripSheet } from "./TripForms";
import { TripDetailSheet } from "./TripDetail";
import { fmtRange, LoadError, Status, tripTypeLabel, type Trip } from "./shared";

type Filter = "all" | "open" | "done";

/** My trips — request, plan the itinerary, track approval and see the advance/expense settlement. */
export function TravelScreen() {
  const [params, setParams] = useSearchParams();
  const [filter, setFilter] = useState<Filter>("all");
  const [creating, setCreating] = useState(params.get("new") === "1");
  const [selectedId, setSelectedId] = useState<string | null>(null);

  const q = useQuery({ queryKey: ["travel", "mine"], queryFn: () => apiGet<Trip[]>("/travel/requests/my"), refetchOnMount: "always" });

  const trips = useMemo(() => [...(q.data ?? [])].sort((a, b) => b.startDate.localeCompare(a.startDate)), [q.data]);
  const shown = trips.filter((t) => (filter === "all" ? true : filter === "open" ? t.status === "Pending" || t.status === "Approved" : t.status !== "Pending" && t.status !== "Approved"));
  const selected = trips.find((t) => t.id === selectedId) ?? null;
  const openCount = trips.filter((t) => t.status === "Pending" || t.status === "Approved").length;

  const closeNew = () => {
    setCreating(false);
    if (params.has("new")) setParams({}, { replace: true });
  };

  return (
    <Screen
      title="Travel"
      back
      right={
        <button aria-label="New trip request" onClick={() => setCreating(true)} className="mr-1 grid h-11 w-11 place-items-center rounded-full bg-brand-100 text-brand-800 active:bg-brand-200">
          <Plus size={22} />
        </button>
      }
    >
      {q.isLoading ? (
        <LoadingList rows={4} />
      ) : q.isError ? (
        <LoadError error={q.error} onRetry={() => void q.refetch()} />
      ) : trips.length === 0 ? (
        <EmptyState icon={<Plane size={26} />} title="No trips yet" hint="Planning work travel? Request a trip, build the itinerary and ask for an advance." action={<Button onClick={() => setCreating(true)}><Plus size={18} /> New trip request</Button>} />
      ) : (
        <>
          <Segmented<Filter>
            value={filter}
            onChange={setFilter}
            options={[
              { value: "all", label: "All" },
              { value: "open", label: "Open", badge: openCount },
              { value: "done", label: "Closed" },
            ]}
          />
          {shown.length === 0 ? (
            <EmptyState title="Nothing here" hint="No trips match this filter." />
          ) : (
            <ListCard>
              {shown.map((t) => (
                <ListRow
                  key={t.id}
                  icon={<Plane size={18} />}
                  title={`${t.origin} → ${t.destination}`}
                  subtitle={`${fmtRange(t.startDate, t.endDate)} · ${tripTypeLabel(t.tripType)}`}
                  meta={
                    <div className="flex flex-col items-end gap-1">
                      {t.estimatedCost != null && <span className="text-[13px] font-semibold tabular-nums">{fmtMoney(t.estimatedCost)}</span>}
                      <Status status={t.status} />
                    </div>
                  }
                  onClick={() => setSelectedId(t.id)}
                />
              ))}
            </ListCard>
          )}
        </>
      )}

      <NewTripSheet open={creating} onClose={closeNew} />
      <TripDetailSheet trip={selected} onClose={() => setSelectedId(null)} />
    </Screen>
  );
}
