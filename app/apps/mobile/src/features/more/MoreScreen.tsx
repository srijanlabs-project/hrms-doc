import { Bell, BookUser, ChevronRight, LogOut, Receipt, Settings, Users, Wallet } from "lucide-react";
import { useNavigate } from "react-router-dom";
import { useAuth } from "@/lib/auth/AuthContext";
import { FEATURES, GROUPS, canSee } from "@/shell/features";
import { Avatar, Badge, Button, Card, ListCard, ListRow, Screen, SectionTitle } from "@/ui/kit";

/** Everything that isn't a bottom tab. Menu contents come from shell/features.ts and are filtered by server-side capabilities. */
export function MoreScreen() {
  const { me, logout } = useAuth();
  const nav = useNavigate();
  if (!me) return null;
  const { capabilities: caps, counts } = me;

  return (
    <Screen title="More">
      <Card onClick={() => nav("/profile")}>
        <div className="flex items-center gap-3.5">
          <Avatar name={me.employee.name} size={56} />
          <div className="min-w-0 flex-1">
            <p className="truncate text-[17px] font-semibold">{me.employee.name}</p>
            <p className="truncate text-[13px] text-muted">{me.employee.code} · {me.employee.department ?? "—"}</p>
            <div className="mt-1.5 flex flex-wrap gap-1.5">
              {caps.isHr && <Badge tone="blue">HR</Badge>}
              {caps.isManager && <Badge tone="green">Manager · {caps.directReports}</Badge>}
            </div>
          </div>
          <ChevronRight size={18} className="text-slate-300" />
        </div>
      </Card>

      <SectionTitle>Essentials</SectionTitle>
      <ListCard>
        <ListRow icon={<Bell size={18} />} title="Notifications" meta={counts.unreadNotifications > 0 ? <Badge tone="red">{counts.unreadNotifications}</Badge> : undefined} onClick={() => nav("/notifications")} />
        {caps.canApprove && <ListRow icon={<Wallet size={18} />} title="Payslips" onClick={() => nav("/payslips")} />}
        <ListRow icon={<Receipt size={18} />} title="Reimbursement" subtitle="Claims & receipts" onClick={() => nav("/expenses")} />
        {caps.isManager && <ListRow icon={<Users size={18} />} title="My team" subtitle={`${caps.directReports} direct report${caps.directReports === 1 ? "" : "s"}`} onClick={() => nav("/team")} />}
        <ListRow icon={<BookUser size={18} />} title="Company directory" onClick={() => nav("/directory")} />
      </ListCard>

      {GROUPS.map((g) => {
        const items = FEATURES.filter((f) => f.group === g.key && !f.hidden && canSee(f.gate, caps));
        if (!items.length) return null;
        return (
          <div key={g.key} className="space-y-3">
            <SectionTitle>{g.title}</SectionTitle>
            <ListCard>
              {items.map((f) => (
                <ListRow key={f.to} icon={<f.icon size={18} />} title={f.title} subtitle={f.subtitle} onClick={() => nav(f.to)} />
              ))}
            </ListCard>
          </div>
        );
      })}

      <SectionTitle>App</SectionTitle>
      <ListCard>
        <ListRow icon={<Settings size={18} />} title="Settings & about" onClick={() => nav("/settings")} />
      </ListCard>

      <Button block variant="outline" onClick={() => void logout()} className="mt-2">
        <LogOut size={18} /> Sign out
      </Button>
      <p className="pt-1 text-center text-xs text-muted">Signed in as {me.user.email}</p>
    </Screen>
  );
}
