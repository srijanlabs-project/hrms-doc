import { NavLink } from "react-router-dom";

const LINKS = [
  { to: "/contractors", label: "Workers & Vendors", end: true },
  { to: "/contractors/agencies", label: "Agencies", end: false },
  { to: "/contractors/contracts", label: "Contracts", end: false },
];

/** Tab strip shared by the contractor pages so the three views read as one module. */
export function ContractorSubNav() {
  return (
    <nav aria-label="Contractor sections" className="flex gap-1 overflow-x-auto border-b border-border">
      {LINKS.map((l) => (
        <NavLink
          key={l.to}
          to={l.to}
          end={l.end}
          className={({ isActive }) =>
            isActive
              ? "whitespace-nowrap border-b-2 border-primary px-3 py-2 font-medium text-primary sm:px-4"
              : "whitespace-nowrap px-3 py-2 font-medium text-ink-muted hover:text-ink sm:px-4"
          }
        >
          {l.label}
        </NavLink>
      ))}
    </nav>
  );
}
