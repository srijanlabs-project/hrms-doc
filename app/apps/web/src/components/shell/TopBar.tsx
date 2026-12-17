import { CalendarDays, ChevronDown, FileText, HelpCircle, Headset, Mail, Menu, Plane, Plus, Receipt } from "lucide-react";
import type { LucideIcon } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { Link } from "react-router-dom";
import { GlobalSearch } from "./GlobalSearch";
import { NotificationBell } from "./NotificationBell";
import { UserMenu } from "./UserMenu";

function IconLink({ icon: Icon, label, to }: { icon: LucideIcon; label: string; to: string }) {
  return (
    <Link to={to} aria-label={label} title={label} className="rounded-lg p-2 text-ink-muted hover:bg-canvas hover:text-ink">
      <Icon className="h-5 w-5" />
    </Link>
  );
}

const NEW_REQUEST_ITEMS: { label: string; to: string; icon: LucideIcon }[] = [
  { label: "Apply for leave", to: "/leave/apply", icon: CalendarDays },
  { label: "Submit an expense claim", to: "/expenses", icon: Receipt },
  { label: "Request travel", to: "/travel", icon: Plane },
  { label: "Raise a helpdesk ticket", to: "/helpdesk", icon: Headset },
  { label: "See my requests", to: "/requests", icon: FileText },
];

/** "New Request" quick-create menu: jumps to the page where each kind of request is raised. */
function NewRequestMenu() {
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    function onDown(e: MouseEvent) {
      if (ref.current && !ref.current.contains(e.target as Node)) setOpen(false);
    }
    function onKey(e: KeyboardEvent) {
      if (e.key === "Escape") setOpen(false);
    }
    document.addEventListener("mousedown", onDown);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("mousedown", onDown);
      document.removeEventListener("keydown", onKey);
    };
  }, [open]);

  return (
    <div ref={ref} className="relative shrink-0">
      <button
        type="button"
        aria-haspopup="menu"
        aria-expanded={open}
        aria-label="New Request"
        onClick={() => setOpen((v) => !v)}
        className="flex items-center gap-1.5 rounded-lg bg-primary px-3 py-2 font-semibold text-white hover:bg-primary-hover sm:px-4"
      >
        <Plus className="h-4 w-4" /> <span className="hidden sm:inline">New Request</span>
        <ChevronDown className="hidden h-4 w-4 sm:block" />
      </button>
      {open && (
        <div role="menu" className="absolute right-0 z-30 mt-2 w-60 rounded-(--radius-card) border border-border bg-surface p-2 shadow-(--shadow-raised)">
          {NEW_REQUEST_ITEMS.map((item) => (
            <Link
              key={item.to}
              to={item.to}
              role="menuitem"
              onClick={() => setOpen(false)}
              className="flex items-center gap-2 rounded-lg px-2 py-2 hover:bg-canvas"
            >
              <item.icon className="h-4 w-4 text-primary" /> {item.label}
            </Link>
          ))}
        </div>
      )}
    </div>
  );
}

/** Top command bar per board T-001: hamburger, logo, Ctrl/⌘K search (GlobalSearch), New Request, shortcuts, user. */
export function TopBar({ navOpen, onToggleNav }: { navOpen: boolean; onToggleNav: () => void }) {
  return (
    <header className="sticky top-0 z-20 border-b border-border bg-surface">
      <div className="mx-auto flex h-16 max-w-(--container-shell) items-center gap-2 px-3 sm:gap-3 sm:px-4">
        <button
          type="button"
          aria-label="Toggle navigation"
          aria-expanded={navOpen}
          onClick={onToggleNav}
          className="shrink-0 rounded-lg p-2 text-ink-muted hover:bg-canvas hover:text-ink"
        >
          <Menu className="h-5 w-5" />
        </button>

        <Link to="/home" className="flex shrink-0 items-center" aria-label="Staffsy home">
          <img src="/staffsy-logo.png" alt="Staffsy" className="hidden h-6 w-auto sm:block" />
          <img src="/staffsy-mark.png" alt="Staffsy" className="h-8 w-8 sm:hidden" />
        </Link>

        <GlobalSearch />

        <NewRequestMenu />

        <div className="flex shrink-0 items-center gap-1">
          <NotificationBell />
          <span className="hidden sm:contents">
            <IconLink icon={Mail} label="Announcements" to="/communications" />
            <IconLink icon={HelpCircle} label="Help & Support" to="/helpdesk" />
          </span>
        </div>

        <UserMenu />
      </div>
    </header>
  );
}
