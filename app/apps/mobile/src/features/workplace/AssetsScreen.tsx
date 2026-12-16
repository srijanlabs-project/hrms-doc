import { useState } from "react";
import { CardSim, Cpu, HardHat, IdCard, Keyboard, KeyRound, Laptop, LifeBuoy, Monitor, Package, Smartphone, type LucideIcon } from "lucide-react";
import { Link } from "react-router-dom";
import { fmtDate } from "@/lib/format";
import { Badge, Button, Card, EmptyState, ListCard, ListRow, Notice, Screen, SectionTitle } from "@/ui/kit";
import { Async, getPath, useGet } from "./shared";

interface AssetAssignment {
  id: string;
  status: string; // Assigned | Returned
  assignedAt: string;
  returnedAt: string | null;
  returnCondition: string | null;
  notes: string | null;
  asset: { id: string; assetTag: string; category: string; name: string };
}

interface LicenceAssignment {
  id: string;
  status: string; // Active | Revoked
  assignedAt: string;
  revokedAt: string | null;
  license: { id: string; name: string; vendor: string | null };
}

const ICONS: Record<string, LucideIcon> = {
  Laptop,
  Phone: Smartphone,
  Monitor,
  SimCard: CardSim,
  IdCard,
  Peripheral: Keyboard,
  PPE: HardHat,
  Other: Package,
};
const CATEGORY_LABEL: Record<string, string> = { SimCard: "SIM card", IdCard: "ID card", PPE: "Safety gear" };
const categoryLabel = (c: string) => CATEGORY_LABEL[c] ?? c;

function AssetCard({ a }: { a: AssetAssignment }) {
  const Icon = ICONS[a.asset.category] ?? Package;
  const returned = a.status === "Returned";
  return (
    <Card>
      <div className="flex items-start gap-3">
        <span className={`grid h-11 w-11 shrink-0 place-items-center rounded-2xl ${returned ? "bg-slate-100 text-muted" : "bg-brand-100/80 text-brand-700"}`}>
          <Icon size={22} />
        </span>
        <div className="min-w-0 flex-1">
          <p className="truncate text-[15px] font-semibold">{a.asset.name}</p>
          <p className="text-[13px] text-muted">{categoryLabel(a.asset.category)}</p>
          <div className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1 text-[12px] text-muted">
            <span className="rounded-md bg-brand-50 px-1.5 py-0.5 font-mono text-[12px] font-medium text-brand-800">{a.asset.assetTag}</span>
            <span>{returned ? `Returned ${fmtDate(a.returnedAt)}` : `Assigned ${fmtDate(a.assignedAt)}`}</span>
          </div>
          {returned && a.returnCondition && <p className="mt-1.5 text-[12px] text-muted">Condition on return: {a.returnCondition}</p>}
          {a.notes && <p className="mt-1.5 text-[12px] text-muted">{a.notes}</p>}
        </div>
        <Badge tone={returned ? "gray" : "green"}>{returned ? "Returned" : "In use"}</Badge>
      </div>
    </Card>
  );
}

export function AssetsScreen() {
  const [showHistory, setShowHistory] = useState(false);
  const assets = useGet(["workplace", "assets", "mine"], getPath<AssetAssignment[]>("/assets/assignments/my"));
  const licences = useGet(["workplace", "licences", "mine"], getPath<LicenceAssignment[]>("/assets/licenses/assignments/my"));

  const loaded = assets.isSuccess && licences.isSuccess;
  const nothing = loaded && assets.data.length === 0 && licences.data.length === 0;

  return (
    <Screen title="My assets" back>
      {nothing ? (
        <Card>
          <EmptyState icon={<Laptop size={26} />} title="No assets assigned" hint="Laptops, phones, access cards and software licences issued to you will show up here." />
        </Card>
      ) : (
        <>
          <SectionTitle>Assigned to me</SectionTitle>
          <Async<AssetAssignment[]>
            query={assets}
            isEmpty={(d) => d.filter((a) => a.status === "Assigned").length === 0}
            empty={
              <Card>
                <p className="text-center text-[13px] text-muted">You don't hold any equipment right now.</p>
              </Card>
            }
          >
            {(d) => (
              <div className="space-y-3">
                {d.filter((a) => a.status === "Assigned").map((a) => <AssetCard key={a.id} a={a} />)}
              </div>
            )}
          </Async>

          <SectionTitle>Software licences</SectionTitle>
          <Async<LicenceAssignment[]>
            query={licences}
            isEmpty={(d) => d.filter((l) => l.status === "Active").length === 0}
            empty={
              <Card>
                <p className="text-center text-[13px] text-muted">No software licences assigned.</p>
              </Card>
            }
          >
            {(d) => (
              <ListCard>
                {d
                  .filter((l) => l.status === "Active")
                  .map((l) => (
                    <ListRow
                      key={l.id}
                      icon={<KeyRound size={18} />}
                      title={l.license.name}
                      subtitle={`${l.license.vendor ? `${l.license.vendor} · ` : ""}Since ${fmtDate(l.assignedAt)}`}
                      meta={<Badge tone="green">Active</Badge>}
                    />
                  ))}
              </ListCard>
            )}
          </Async>

          {(() => {
            const past = [...(assets.data ?? []).filter((a) => a.status === "Returned")];
            const pastLic = (licences.data ?? []).filter((l) => l.status !== "Active");
            if (!past.length && !pastLic.length) return null;
            return (
              <>
                <Button block variant="ghost" onClick={() => setShowHistory((s) => !s)} aria-expanded={showHistory}>
                  {showHistory ? "Hide" : "Show"} previously assigned ({past.length + pastLic.length})
                </Button>
                {showHistory && (
                  <div className="space-y-3">
                    {past.map((a) => <AssetCard key={a.id} a={a} />)}
                    {pastLic.length > 0 && (
                      <ListCard>
                        {pastLic.map((l) => (
                          <ListRow key={l.id} icon={<Cpu size={18} />} title={l.license.name} subtitle={`Revoked ${fmtDate(l.revokedAt)}`} meta={<Badge tone="gray">Revoked</Badge>} />
                        ))}
                      </ListCard>
                    )}
                  </div>
                )}
              </>
            );
          })()}
        </>
      )}

      <Notice icon={<LifeBuoy size={16} />}>
        <p>Need a new asset, or something is broken or lost?</p>
        <Link to="/helpdesk" className="mt-1 inline-flex min-h-11 items-center font-semibold text-brand-800 underline underline-offset-4">
          To request an asset, raise a helpdesk ticket
        </Link>
      </Notice>

    </Screen>
  );
}
