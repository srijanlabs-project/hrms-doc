import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { checkInViaQr } from "../../lib/api/attendance";
import { ApiError } from "../../lib/api/http";

/** Employee-facing QR check-in — token entry stands in for a camera scan (no barcode-scanning library in this build). */
export function QrCheckInBox() {
  const queryClient = useQueryClient();
  const [token, setToken] = useState("");

  const checkInMutation = useMutation({
    mutationFn: () => checkInViaQr(token),
    onSuccess: () => {
      setToken("");
      void queryClient.invalidateQueries({ queryKey: ["attendance-my"] });
    },
  });
  const errorMessage = checkInMutation.error instanceof ApiError ? checkInMutation.error.message : undefined;

  return (
    <form
      className="mb-3 flex flex-wrap items-center gap-2 border-b border-border pb-3"
      onSubmit={(e) => {
        e.preventDefault();
        checkInMutation.mutate();
      }}
    >
      <input
        required
        placeholder="Scan or enter kiosk QR code"
        value={token}
        onChange={(e) => setToken(e.target.value)}
        className="input flex-1"
      />
      <button
        type="submit"
        disabled={checkInMutation.isPending}
        className="rounded-lg border border-border px-3 py-2 text-xs font-semibold hover:border-primary disabled:opacity-60"
      >
        {checkInMutation.isPending ? "Checking in…" : "QR Check-In"}
      </button>
      {checkInMutation.isSuccess && <span className="text-xs text-positive">Checked in via QR.</span>}
      {errorMessage && <span className="text-xs text-negative">{errorMessage}</span>}
    </form>
  );
}
