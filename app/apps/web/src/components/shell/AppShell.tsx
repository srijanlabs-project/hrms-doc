import { useEffect, useState } from "react";
import { Outlet, useLocation } from "react-router-dom";
import { ExitPortalPage } from "../../features/auth/ExitPortalPage";
import { useAuth } from "../../features/auth/AuthProvider";
import { FooterBar } from "./FooterBar";
import { SideNav } from "./SideNav";
import { TopBar } from "./TopBar";

const RESTRICTED_STATUSES = ["Separated", "Archived"];
const DESKTOP_QUERY = "(min-width: 1024px)";

/**
 * Staffsy application shell — top command bar + fixed 240px sidebar + fluid
 * content area, per the shared layout spec on the template boards
 * (1440px max container, 12-column grid, 24px gutter). A Separated/Archived
 * employee never sees this shell at all, regardless of which route they hit
 * — the backend's ExitStatusGuard would 403 every API call the normal shell
 * makes anyway, so swapping the whole layout here avoids a shell full of
 * broken-looking cards.
 *
 * Below 1024px the sidebar becomes an overlay drawer (closed by default, closes on
 * navigation); on desktop the hamburger collapses/expands it.
 */
export function AppShell() {
  const { user } = useAuth();
  const location = useLocation();
  const [navOpen, setNavOpen] = useState(() => window.matchMedia(DESKTOP_QUERY).matches);

  useEffect(() => {
    if (!window.matchMedia(DESKTOP_QUERY).matches) setNavOpen(false);
  }, [location.pathname]);

  if (user && RESTRICTED_STATUSES.includes(user.employeeStatus ?? "")) {
    return <ExitPortalPage />;
  }

  return (
    <div className="min-h-screen">
      <TopBar navOpen={navOpen} onToggleNav={() => setNavOpen((v) => !v)} />
      <div className="mx-auto flex max-w-(--container-shell)">
        {navOpen && (
          <>
            <button
              type="button"
              aria-label="Close navigation"
              onClick={() => setNavOpen(false)}
              className="fixed inset-0 z-30 cursor-default bg-ink/40 lg:hidden"
            />
            <div className="fixed bottom-0 left-0 top-16 z-40 flex lg:static lg:z-auto">
              <SideNav />
            </div>
          </>
        )}
        <main className="min-w-0 flex-1 p-4 sm:p-6">
          <Outlet />
          <FooterBar />
        </main>
      </div>
    </div>
  );
}
