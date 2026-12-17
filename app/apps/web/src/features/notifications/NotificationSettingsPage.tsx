import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Lock } from "lucide-react";
import { ErrorBanner } from "../../components/FormBits";
import { Card } from "../../components/ui/Card";
import { listNotificationPreferences, setNotificationPreference, type NotificationPreference } from "../../lib/api/notification-preferences";

/** Per-category on/off switches for in-app notifications. Critical categories are shown but locked on. */
export function NotificationSettingsPage() {
  const queryClient = useQueryClient();
  const prefs = useQuery({ queryKey: ["notification-preferences"], queryFn: listNotificationPreferences });
  const toggle = useMutation({
    mutationFn: ({ key, enabled }: { key: string; enabled: boolean }) => setNotificationPreference(key, enabled),
    onMutate: async ({ key, enabled }) => {
      await queryClient.cancelQueries({ queryKey: ["notification-preferences"] });
      const previous = queryClient.getQueryData<NotificationPreference[]>(["notification-preferences"]);
      queryClient.setQueryData<NotificationPreference[]>(["notification-preferences"], (old) => old?.map((p) => (p.key === key ? { ...p, enabled } : p)));
      return { previous };
    },
    onError: (_e, _v, ctx) => queryClient.setQueryData(["notification-preferences"], ctx?.previous),
    onSuccess: (fresh) => queryClient.setQueryData(["notification-preferences"], fresh),
  });

  return (
    <div className="space-y-4">
      <header>
        <h1 className="text-2xl font-bold">Notification Settings</h1>
        <p className="text-ink-muted">Choose which updates reach your notification bell (and the mobile app). Important ones are always delivered.</p>
      </header>
      <Card>
        {prefs.isLoading && <p className="text-ink-faint">Loading…</p>}
        {prefs.isError && <ErrorBanner error={prefs.error} fallback="Could not load your notification settings." />}
        <ErrorBanner error={toggle.error} />
        <ul className="divide-y divide-border">
          {prefs.data?.map((p) => (
            <li key={p.key} className="flex items-center justify-between gap-4 py-3">
              <div className="min-w-0">
                <p className="font-medium">{p.label}</p>
                <p className="text-xs text-ink-muted">{p.hint}</p>
              </div>
              {p.critical ? (
                <span className="inline-flex shrink-0 items-center gap-1 text-xs text-ink-faint" title="Always on">
                  <Lock className="h-3.5 w-3.5" /> Always on
                </span>
              ) : (
                <button
                  type="button"
                  role="switch"
                  aria-checked={p.enabled}
                  aria-label={p.label}
                  onClick={() => toggle.mutate({ key: p.key, enabled: !p.enabled })}
                  className={`relative h-6 w-11 shrink-0 rounded-full transition-colors ${p.enabled ? "bg-primary" : "bg-border"}`}
                >
                  <span className={`absolute top-0.5 h-5 w-5 rounded-full bg-white shadow transition-all ${p.enabled ? "left-[22px]" : "left-0.5"}`} />
                </button>
              )}
            </li>
          ))}
        </ul>
      </Card>
    </div>
  );
}
