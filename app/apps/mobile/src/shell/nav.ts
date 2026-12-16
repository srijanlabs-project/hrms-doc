import { CalendarDays, CheckSquare, Clock, Home, Menu, Wallet, type LucideIcon } from "lucide-react";
import type { Bootstrap } from "@/lib/api/types";

export interface TabDef {
  to: string;
  label: string;
  icon: LucideIcon;
  badge?: number;
}

/**
 * ONE app for every role. The server tells us what the person can do
 * (`capabilities`), and the bottom bar adapts: anyone who can approve
 * things gets an Approvals tab in place of Payslips (Payslips then lives
 * under More). Adding a role never needs an app release.
 */
export function tabsFor(me: Bootstrap): TabDef[] {
  const tabs: TabDef[] = [
    { to: "/", label: "Home", icon: Home },
    { to: "/attendance", label: "Attendance", icon: Clock },
    { to: "/leave", label: "Leave", icon: CalendarDays },
  ];
  tabs.push(
    me.capabilities.canApprove
      ? { to: "/approvals", label: "Approvals", icon: CheckSquare, badge: me.counts.pendingApprovals }
      : { to: "/payslips", label: "Payslips", icon: Wallet },
  );
  tabs.push({ to: "/more", label: "More", icon: Menu, badge: me.counts.unreadNotifications });
  return tabs;
}
