import { HashRouter, Navigate, Route, Routes } from "react-router-dom";
import { useAuth } from "@/lib/auth/AuthContext";
import { AppShell } from "@/shell/AppShell";
import { FEATURES } from "@/shell/features";
import { Spinner } from "@/ui/kit";
import { ApprovalsScreen } from "@/features/approvals/ApprovalsScreen";
import { AttendanceScreen } from "@/features/attendance/AttendanceScreen";
import { LoginScreen } from "@/features/auth/LoginScreen";
import { ExpensesScreen } from "@/features/expenses/ExpensesScreen";
import { HomeScreen } from "@/features/home/HomeScreen";
import { LeaveScreen } from "@/features/leave/LeaveScreen";
import { DirectoryScreen } from "@/features/more/DirectoryScreen";
import { MoreScreen } from "@/features/more/MoreScreen";
import { NotificationsScreen } from "@/features/more/NotificationsScreen";
import { ProfileScreen } from "@/features/more/ProfileScreen";
import { MyRequestsScreen } from "@/features/requests/MyRequestsScreen";
import { SettingsScreen } from "@/features/more/SettingsScreen";
import { PayslipsScreen } from "@/features/payslips/PayslipsScreen";
import { TeamScreen } from "@/features/team/TeamScreen";

export default function App() {
  const { status } = useAuth();
  if (status === "loading") {
    return (
      <div className="grid h-full place-items-center">
        <Spinner className="h-8 w-8" />
      </div>
    );
  }
  if (status === "out") return <LoginScreen />;

  return (
    <HashRouter>
      <Routes>
        <Route element={<AppShell />}>
          <Route index element={<HomeScreen />} />
          <Route path="attendance" element={<AttendanceScreen />} />
          <Route path="leave" element={<LeaveScreen />} />
          <Route path="approvals" element={<ApprovalsScreen />} />
          <Route path="payslips" element={<PayslipsScreen />} />
          <Route path="more" element={<MoreScreen />} />
          <Route path="notifications" element={<NotificationsScreen />} />
          <Route path="directory" element={<DirectoryScreen />} />
          <Route path="expenses" element={<ExpensesScreen />} />
          <Route path="team" element={<TeamScreen />} />
          <Route path="settings" element={<SettingsScreen />} />
          <Route path="requests" element={<MyRequestsScreen />} />
          <Route path="profile" element={<ProfileScreen />} />
          {FEATURES.map(({ to, Component }) => (
            <Route key={to} path={to.slice(1)} element={<Component />} />
          ))}
          <Route path="*" element={<Navigate to="/" replace />} />
        </Route>
      </Routes>
    </HashRouter>
  );
}
