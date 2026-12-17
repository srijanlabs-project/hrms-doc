import { useMutation, useQueryClient } from "@tanstack/react-query";
import { Lock } from "lucide-react";
import { apiGet } from "@/lib/api/client";
import { apiPut } from "@/lib/api/client";
import { Card, Notice, Screen, Switch, useToast } from "@/ui/kit";
import { Async, errMsg, useGet } from "@/features/workplace/shared";

interface Category { key: string; label: string; hint: string; critical: boolean; enabled: boolean }
const KEY = ["notification-preferences"];

/** Per-category notification switches. Approval requests and compliance notices are always on (the server enforces it). */
export function NotificationPrefsScreen() {
  const qc = useQueryClient();
  const toast = useToast();
  const prefs = useGet<Category[]>(KEY, () => apiGet<Category[]>("/notifications/preferences"));
  const set = useMutation({
    mutationFn: (b: { category: string; enabled: boolean }) => apiPut<Category[]>("/notifications/preferences", b),
    onMutate: async (b) => {
      await qc.cancelQueries({ queryKey: KEY });
      const prev = qc.getQueryData<Category[]>(KEY);
      qc.setQueryData<Category[]>(KEY, (old) => old?.map((c) => (c.key === b.category ? { ...c, enabled: b.enabled } : c)));
      return { prev };
    },
    onError: (e, _b, ctx) => {
      if (ctx?.prev) qc.setQueryData(KEY, ctx.prev);
      toast.error(errMsg(e));
    },
    onSuccess: (data) => qc.setQueryData(KEY, data),
  });

  return (
    <Screen title="Notification preferences" back>
      <Notice>Choose which updates reach you. Anything where someone is waiting on you stays on.</Notice>
      <Async<Category[]> query={prefs} rows={6}>
        {(rows) => (
          <Card className="divide-y divide-line/60 !p-0">
            {rows.map((c) => (
              <div key={c.key} className="flex items-center gap-3 px-4 py-3.5">
                <div className="min-w-0 flex-1">
                  <p className="flex items-center gap-1.5 text-[15px] font-medium">{c.label}{c.critical && <Lock size={13} className="text-muted" aria-label="Always on" />}</p>
                  <p className="text-[12px] text-muted">{c.hint}</p>
                </div>
                <Switch checked={c.enabled} disabled={c.critical} label={c.label} onChange={(v) => set.mutate({ category: c.key, enabled: v })} />
              </div>
            ))}
          </Card>
        )}
      </Async>
    </Screen>
  );
}
