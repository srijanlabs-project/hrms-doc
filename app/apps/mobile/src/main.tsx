import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { Capacitor } from "@capacitor/core";
import { SplashScreen } from "@capacitor/splash-screen";
import { StatusBar, Style } from "@capacitor/status-bar";
import App from "./App";
import { AuthProvider } from "@/lib/auth/AuthContext";
import { AppLockGate } from "@/lib/lock/AppLock";
import { ToastProvider } from "@/ui/kit";
import "./styles.css";

const queryClient = new QueryClient({
  defaultOptions: { queries: { retry: 1, refetchOnWindowFocus: false, staleTime: 15_000 } },
});

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <QueryClientProvider client={queryClient}>
      <ToastProvider>
        <AuthProvider>
          <AppLockGate>
            <App />
          </AppLockGate>
        </AuthProvider>
      </ToastProvider>
    </QueryClientProvider>
  </StrictMode>,
);

if (Capacitor.isNativePlatform()) {
  StatusBar.setStyle({ style: Style.Light }).catch(() => undefined);
  StatusBar.setBackgroundColor({ color: "#FFF9EF" }).catch(() => undefined);
  setTimeout(() => SplashScreen.hide().catch(() => undefined), 300);
}
