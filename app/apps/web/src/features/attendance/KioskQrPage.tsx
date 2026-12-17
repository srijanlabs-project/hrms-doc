import { AdminGate } from "../../components/AdminGate";
import { QrTokenAdminPanel } from "./QrTokenAdminPanel";

/** Kiosk QR generator: create, print, download and rotate the QR codes employees scan to check in. */
export function KioskQrPage() {
  return (
    <AdminGate what="Kiosk QR codes">
      <div className="space-y-4">
        <header>
          <h1 className="text-2xl font-bold">Kiosk QR Codes</h1>
          <p className="text-ink-muted">
            Print a QR for each entrance or kiosk. Employees scan it in the Staffsy mobile app (or enter the code) to mark attendance. Rotate a code
            whenever a printed copy may have leaked.
          </p>
        </header>
        <QrTokenAdminPanel />
      </div>
    </AdminGate>
  );
}
