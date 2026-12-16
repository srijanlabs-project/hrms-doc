import { useQuery } from "@tanstack/react-query";
import { Briefcase, Building2, LogOut, Mail, Phone } from "lucide-react";
import { apiGet } from "@/lib/api/client";
import { useAuth } from "@/lib/auth/AuthContext";
import { Avatar, Button, ErrorState, Screen, Skeleton } from "@/ui/kit";

interface OwnRecord {
  designation: string | null;
  phone: string | null;
}

/**
 * The signed-in person's OWN record: GET /people/employees/:id (their id comes from the bootstrap)
 * for mobileNumber + designationId, and GET /org/designations for the title. Only these two fields
 * are copied out; nothing else from the HR record is kept.
 */
async function loadOwn(employeeId: string): Promise<OwnRecord> {
  const [emp, designations] = await Promise.all([
    apiGet<{ mobileNumber: string | null; designationId: string | null }>(`/people/employees/${employeeId}`),
    apiGet<{ id: string; title: string }[]>("/org/designations").catch(() => []),
  ]);
  return {
    phone: emp.mobileNumber,
    designation: emp.designationId ? (designations.find((d) => d.id === emp.designationId)?.title ?? null) : null,
  };
}

function Row({ icon, label, value }: { icon: React.ReactNode; label: string; value: string | null | undefined }) {
  return (
    <div className="glass flex min-h-16 items-center gap-3.5 rounded-[22px] px-4 py-3">
      <span className="grid h-11 w-11 shrink-0 place-items-center rounded-xl bg-brand-100/70 text-brand-700">{icon}</span>
      <div className="min-w-0 flex-1">
        <p className="text-[12px] text-muted">{label}</p>
        <p className="truncate text-[15px] font-medium">{value || "—"}</p>
      </div>
    </div>
  );
}

export function ProfileScreen() {
  const { me, logout } = useAuth();
  const own = useQuery({
    queryKey: ["profile", me?.employee.id],
    queryFn: () => loadOwn(me!.employee.id),
    enabled: !!me,
    refetchOnMount: "always",
  });
  if (!me) return null;

  return (
    <Screen title="My Profile" back>
      <div className="flex flex-col items-center gap-1 pb-2 pt-2 text-center">
        <div className="rounded-full bg-white/70 p-1.5 shadow-[0_8px_28px_rgba(107,143,58,0.25)]">
          <Avatar name={me.employee.name} size={96} />
        </div>
        <h2 className="mt-2 text-[22px] font-bold tracking-tight">{me.employee.name}</h2>
        <p className="text-[14px] text-muted">{me.employee.code}</p>
      </div>

      <div className="space-y-2.5">
        <Row icon={<Building2 size={20} />} label="Department" value={me.employee.department} />
        {own.isLoading ? (
          <>
            <Skeleton className="h-16 !rounded-[22px]" />
            <Skeleton className="h-16 !rounded-[22px]" />
          </>
        ) : own.isError ? (
          <ErrorState message="Couldn't load your designation and phone." onRetry={() => void own.refetch()} />
        ) : (
          <Row icon={<Briefcase size={20} />} label="Designation" value={own.data?.designation} />
        )}
        <Row icon={<Mail size={20} />} label="Email" value={me.user.email} />
        {!own.isLoading && !own.isError && <Row icon={<Phone size={20} />} label="Phone" value={own.data?.phone} />}
      </div>

      <p className="px-2 text-center text-[12px] text-muted">To change these details, contact HR.</p>

      <Button block variant="outline" onClick={() => void logout()} className="mt-2">
        <LogOut size={18} /> Sign out
      </Button>
    </Screen>
  );
}
