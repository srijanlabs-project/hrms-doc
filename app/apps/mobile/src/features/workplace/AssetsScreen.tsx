import { useState } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { CardSim, Cpu, HardHat, IdCard, Keyboard, KeyRound, Laptop, LifeBuoy, Monitor, Package, Smartphone, type LucideIcon } from "lucide-react";
import { Link } from "react-router-dom";
import { fmtDate } from "@/lib/format";
import { apiPost } from "@/lib/api/client";
import { Badge, Button, Card, EmptyState, Field, ListCard, ListRow, Notice, Screen, SectionTitle, Select, Sheet, Textarea, useToast } from "@/ui/kit";
import { Async, errMsg, getPath, useGet } from "./shared";

interface AssetRequest {
  id: string;
  kind: "Request" | "Return";
  category: string;
  description: string;
  status: "Pending" | "Approved" | "Rejected" | "Fulfilled" | "Cancelled" | string;
  assignmentId: string | null;
  decisionNote: string | null;
  createdAt: string;
}
const REQ_KEY = ["workplace", "asset-requests", "mine"];
const CATEGORIES = ["Laptop", "Phone", "Monitor", "SimCard", "IdCard", "Peripheral", "PPE", "Other"];
const REQ_TONE: Record<string, "amber" | "green" | "red" | "gray" | "blue"> = { Pending: "amber", Approved: "blue", Fulfilled: "green", Rejected: "red", Cancelled: "gray" };

function RequestSheet({ open, onClose, returning }: { open: boolean; onClose: () => void; returning: AssetAssignment | null }) {
  const qc = useQueryClient();
  const toast = useToast();
  const [category, setCategory] = useState("Laptop");
  const [description, setDescription] = useState("");
  const [why, setWhy] = useState("");
  const [error, setError] = useState<string | null>(null);

  const send = useMutation({
    mutationFn: () =>
      apiPost("/assets/requests", returning
        ? { kind: "Return", category: returning.asset.category, description: `${returning.asset.name} (${returning.asset.assetTag})`, justification: why.trim() || undefined, assignmentId: returning.id }
        : { kind: "Request", category, description: description.trim(), justification: why.trim() || undefined }),
    onSuccess: () => {
      toast.success(returning ? "Return request sent to the asset desk." : "Request sent to the asset desk.");
      void qc.invalidateQueries({ queryKey: REQ_KEY });
      setDescription("");
      setWhy("");
      onClose();
    },
    onError: (e) => setError(errMsg(e)),
  });

  return (
    <Sheet open={open} onClose={onClose} title={returning ? "Return an asset" : "Request an asset"}>
      {returning ? (
        <Notice>You're handing back <b>{returning.asset.name}</b> ({returning.asset.assetTag}). The asset desk will confirm how to drop it off.</Notice>
      ) : (
        <>
          <Field label="What do you need?">
            <Select value={category} onChange={(e) => setCategory(e.target.value)}>
              {CATEGORIES.map((c) => <option key={c} value={c}>{categoryLabel(c)}</option>)}
            </Select>
          </Field>
          <Field label="Details" hint="Model, specs or anything the asset desk should know.">
            <Textarea value={description} maxLength={300} onChange={(e) => setDescription(e.target.value)} placeholder="e.g. 16 GB laptop for design work" />
          </Field>
        </>
      )}
      <Field label={returning ? "Reason / condition (optional)" : "Why do you need it? (optional)"}>
        <Textarea value={why} maxLength={500} onChange={(e) => setWhy(e.target.value)} />
      </Field>
      {error && <Notice tone="red">{error}</Notice>}
      <Button block loading={send.isPending} disabled={!returning && description.trim().length < 3} onClick={() => { setError(null); send.mutate(); }}>
        {returning ? "Request return" : "Send request"}
      </Button>
    </Sheet>
  );
}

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

function AssetCard({ a, onReturn, returnPending }: { a: AssetAssignment; onReturn?: () => void; returnPending?: boolean }) {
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
          {!returned && onReturn && (returnPending ? <p className="mt-2 text-[12px] font-medium text-amber-700">Return requested</p> : <Button size="sm" variant="outline" className="mt-2" onClick={onReturn}>Return this asset</Button>)}
        </div>
        <Badge tone={returned ? "gray" : "green"}>{returned ? "Returned" : "In use"}</Badge>
      </div>
    </Card>
  );
}

export function AssetsScreen() {
  const [showHistory, setShowHistory] = useState(false);
  const [sheet, setSheet] = useState<{ returning: AssetAssignment | null } | null>(null);
  const reqs = useGet<AssetRequest[]>(REQ_KEY, getPath<AssetRequest[]>("/assets/requests/my"));
  const returnPending = new Set((reqs.data ?? []).filter((r) => r.kind === "Return" && (r.status === "Pending" || r.status === "Approved")).map((r) => r.assignmentId));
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
                {d.filter((a) => a.status === "Assigned").map((a) => <AssetCard key={a.id} a={a} onReturn={() => setSheet({ returning: a })} returnPending={returnPending.has(a.id)} />)}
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

      <Button block variant="secondary" onClick={() => setSheet({ returning: null })}>Request an asset</Button>

      <Async<AssetRequest[]> query={reqs} rows={1}>
        {(d) => d.length === 0 ? null : (
          <>
            <SectionTitle>My requests</SectionTitle>
            <ListCard>
              {d.slice(0, 10).map((r) => (
                <ListRow
                  key={r.id}
                  icon={<Package size={18} />}
                  title={`${r.kind === "Return" ? "Return" : "Request"} · ${categoryLabel(r.category)}`}
                  subtitle={r.decisionNote ? `${r.description} — ${r.decisionNote}` : r.description}
                  meta={<Badge tone={REQ_TONE[r.status] ?? "gray"}>{r.status}</Badge>}
                />
              ))}
            </ListCard>
          </>
        )}
      </Async>
      {sheet && <RequestSheet open onClose={() => setSheet(null)} returning={sheet.returning} />}

      <Notice icon={<LifeBuoy size={16} />}>
        <p>Something broken or lost?</p>
        <Link to="/helpdesk" className="mt-1 inline-flex min-h-11 items-center font-semibold text-brand-800 underline underline-offset-4">
          Raise a helpdesk ticket
        </Link>
      </Notice>

    </Screen>
  );
}
