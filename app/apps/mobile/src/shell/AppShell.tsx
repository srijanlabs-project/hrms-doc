import { Suspense } from "react";
import { NavLink, Outlet } from "react-router-dom";
import { useAuth } from "@/lib/auth/AuthContext";
import { ErrorState, Spinner } from "@/ui/kit";
import { tabsFor } from "./nav";

export function AppShell() {
  const { me, meLoading, meError, refetchMe, logout } = useAuth();

  if (meLoading || (!me && !meError)) {
    return (
      <div className="grid h-full place-items-center">
        <Spinner className="h-8 w-8" />
      </div>
    );
  }
  if (!me) {
    return (
      <div className="grid h-full place-items-center">
        <ErrorState message={meError?.message ?? "Couldn't load your profile."} onRetry={refetchMe} />
        <button onClick={() => void logout()} className="mt-2 text-sm text-brand-700 underline">
          Sign out
        </button>
      </div>
    );
  }

  const tabs = tabsFor(me);
  return (
    <div className="mx-auto flex h-full max-w-xl flex-col">
      <div className="min-h-0 flex-1">
        <Suspense fallback={<div className="grid h-full place-items-center"><Spinner className="h-7 w-7" /></div>}>
          <Outlet />
        </Suspense>
      </div>
      <nav className="glass pb-safe mx-2 mb-1 grid shrink-0 grid-cols-5 rounded-[26px] pt-1.5">
        {tabs.map(({ to, label, icon: Icon, badge }) => (
          <NavLink key={to} to={to} end={to === "/"} className={({ isActive }) => `relative flex flex-col items-center gap-0.5 py-1 text-[11px] font-medium ${isActive ? "text-brand-800" : "text-muted"}`}>
            {({ isActive }) => (
              <>
                <span className={`relative grid h-7 w-12 place-items-center rounded-full transition ${isActive ? "bg-brand-100" : ""}`}>
                  <Icon size={21} strokeWidth={isActive ? 2.4 : 2} />
                  {!!badge && <span className="absolute -right-0.5 -top-1 grid h-4 min-w-4 place-items-center rounded-full bg-red-500 px-1 text-[10px] font-bold text-white">{badge > 99 ? "99+" : badge}</span>}
                </span>
                {label}
              </>
            )}
          </NavLink>
        ))}
      </nav>
    </div>
  );
}
