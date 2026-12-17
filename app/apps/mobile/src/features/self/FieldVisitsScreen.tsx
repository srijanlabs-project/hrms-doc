import { useState } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { Briefcase, MapPin, Play, Square } from "lucide-react";
import { apiGet, apiPost } from "@/lib/api/client";
import { useAuth } from "@/lib/auth/AuthContext";
import { fmtDate, fmtTime } from "@/lib/format";
import { getCurrentLocation, LocationError } from "@/lib/native";
import { Async, errMsg, useGet } from "@/features/workplace/shared";
import { Badge, Button, Card, EmptyState, Field, Input, Notice, Screen, Segmented, Sheet, Textarea, useToast } from "@/ui/kit";

interface Visit {
  id: string;
  clientName: string;
  place: string;
  notes: string | null;
  checkInAt: string;
  checkOutAt: string | null;
  inLatitude: number | null;
  inLongitude: number | null;
  mockLocation: boolean;
  employee?: { legalName: string; employeeCode: string } | null;
}
const MINE = ["field-visits", "mine"];
const TEAM = ["field-visits", "team"];

const duration = (a: string, b: string | null) => {
  const mins = Math.max(0, Math.round(((b ? new Date(b).getTime() : Date.now()) - new Date(a).getTime()) / 60_000));
  return mins >= 60 ? `${Math.floor(mins / 60)}h ${mins % 60}m` : `${mins}m`;
};

async function locate() {
  try {
    const loc = await getCurrentLocation(12_000);
    return { latitude: loc.latitude, longitude: loc.longitude, accuracyMeters: loc.accuracyMeters, mockLocation: loc.isMock };
  } catch (e) {
    if (e instanceof LocationError && (e.kind === "denied" || e.kind === "disabled")) throw e;
    return {}; // visit is still logged; location just isn't attached
  }
}

function StartSheet({ open, onClose }: { open: boolean; onClose: () => void }) {
  const qc = useQueryClient();
  const toast = useToast();
  const [client, setClient] = useState("");
  const [place, setPlace] = useState("");
  const [notes, setNotes] = useState("");
  const [error, setError] = useState<string | null>(null);
  const start = useMutation({
    mutationFn: async () => apiPost("/attendance/field-visits", { clientName: client.trim(), place: place.trim(), notes: notes.trim() || undefined, ...(await locate()) }),
    onSuccess: () => { toast.success("Visit started — location captured."); void qc.invalidateQueries({ queryKey: MINE }); setClient(""); setPlace(""); setNotes(""); onClose(); },
    onError: (e) => setError(e instanceof LocationError ? e.message : errMsg(e)),
  });
  return (
    <Sheet open={open} onClose={onClose} title="Start a field visit">
      <Field label="Client / customer"><Input value={client} onChange={(e) => setClient(e.target.value)} maxLength={120} placeholder="e.g. Acme Pvt Ltd" /></Field>
      <Field label="Place"><Input value={place} onChange={(e) => setPlace(e.target.value)} maxLength={200} placeholder="Address or area" /></Field>
      <Field label="Notes (optional)"><Textarea value={notes} onChange={(e) => setNotes(e.target.value)} maxLength={1000} /></Field>
      <Notice icon={<MapPin size={16} />}>Your current location is saved with the visit so your manager can see where you were.</Notice>
      {error && <Notice tone="red">{error}</Notice>}
      <Button block loading={start.isPending} disabled={client.trim().length < 2 || place.trim().length < 2} onClick={() => { setError(null); start.mutate(); }}>Check in</Button>
    </Sheet>
  );
}

function VisitCard({ v, onEnd, ending }: { v: Visit; onEnd?: () => void; ending?: boolean }) {
  return (
    <Card>
      <div className="flex items-start justify-between gap-2">
        <div className="min-w-0">
          <p className="truncate text-[15px] font-semibold">{v.clientName}</p>
          <p className="flex items-center gap-1 truncate text-[13px] text-muted"><MapPin size={13} /> {v.place}</p>
        </div>
        <Badge tone={v.checkOutAt ? "gray" : "green"}>{v.checkOutAt ? "Done" : "In progress"}</Badge>
      </div>
      {v.employee && <p className="mt-1 text-[13px] font-medium">{v.employee.legalName} <span className="font-normal text-muted">· {v.employee.employeeCode}</span></p>}
      <p className="mt-2 text-[13px] text-ink/80">{fmtDate(v.checkInAt)} · {fmtTime(v.checkInAt)}{v.checkOutAt ? ` – ${fmtTime(v.checkOutAt)}` : ""} · {duration(v.checkInAt, v.checkOutAt)}</p>
      {v.notes && <p className="mt-1.5 whitespace-pre-line text-[12px] text-muted">{v.notes}</p>}
      <div className="mt-2 flex flex-wrap gap-1.5">
        {v.inLatitude == null && <Badge tone="amber">No location</Badge>}
        {v.mockLocation && <Badge tone="red">Mock GPS detected</Badge>}
      </div>
      {onEnd && <Button className="mt-3" block variant="outline" loading={ending} onClick={onEnd}><Square size={15} /> Check out</Button>}
    </Card>
  );
}

/** Field visit / on-duty log: employees log visits; managers (their reports) and HR (everyone) see today's visits. */
export function FieldVisitsScreen() {
  const { me } = useAuth();
  const qc = useQueryClient();
  const toast = useToast();
  const [tab, setTab] = useState<"mine" | "team">("mine");
  const [sheet, setSheet] = useState(false);
  const canSeeTeam = !!me && (me.capabilities.isManager || me.capabilities.isHr);
  const mine = useGet<Visit[]>(MINE, () => apiGet<Visit[]>("/attendance/field-visits/my"));
  const team = useGet<Visit[]>(TEAM, () => apiGet<Visit[]>("/attendance/field-visits/team"), { enabled: canSeeTeam && tab === "team" });
  const end = useMutation({
    mutationFn: async (id: string) => apiPost(`/attendance/field-visits/${id}/check-out`, await locate()),
    onSuccess: () => { toast.success("Visit completed."); void qc.invalidateQueries({ queryKey: MINE }); },
    onError: (e) => toast.error(e instanceof LocationError ? e.message : errMsg(e)),
  });
  const open = (mine.data ?? []).find((v) => !v.checkOutAt);

  return (
    <Screen title="Field visits" back right={!open && tab === "mine" ? <Button size="sm" className="mr-2" onClick={() => setSheet(true)}><Play size={15} /> Start</Button> : undefined}>
      {canSeeTeam && <Segmented value={tab} onChange={setTab} options={[{ value: "mine", label: "My visits" }, { value: "team", label: "Team today" }]} />}
      {tab === "mine" ? (
        <Async<Visit[]>
          query={mine}
          isEmpty={(d) => d.length === 0}
          empty={<Card><EmptyState icon={<Briefcase size={26} />} title="No visits logged" hint="Visiting a client or working off-site? Check in to log where you are." action={<Button onClick={() => setSheet(true)}>Start a visit</Button>} /></Card>}
        >
          {(rows) => <div className="space-y-3">{rows.map((v) => <VisitCard key={v.id} v={v} onEnd={!v.checkOutAt ? () => end.mutate(v.id) : undefined} ending={end.isPending && end.variables === v.id} />)}</div>}
        </Async>
      ) : (
        <Async<Visit[]> query={team} isEmpty={(d) => d.length === 0} empty={<Card><EmptyState icon={<Briefcase size={26} />} title="No visits today" hint="Visits your team logs today will appear here." /></Card>}>
          {(rows) => <div className="space-y-3">{rows.map((v) => <VisitCard key={v.id} v={v} />)}</div>}
        </Async>
      )}
      <StartSheet open={sheet} onClose={() => setSheet(false)} />
    </Screen>
  );
}
