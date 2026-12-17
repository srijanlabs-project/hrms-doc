import { Link } from "react-router-dom";
import { useAuth } from "../../features/auth/AuthProvider";

/** Page footer per board T-001: signed-in identity left, copyright center, support link right. */
export function FooterBar() {
  const year = new Date().getFullYear();
  const { user } = useAuth();
  return (
    <footer className="mt-8 border-t border-border py-4 text-xs text-ink-faint">
      <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1">
        <span>{user ? `Signed in as ${user.email}` : ""}</span>
        <span>© {year} Staffsy. All rights reserved.</span>
        <Link to="/helpdesk" className="hover:text-primary">
          Support
        </Link>
      </div>
    </footer>
  );
}
