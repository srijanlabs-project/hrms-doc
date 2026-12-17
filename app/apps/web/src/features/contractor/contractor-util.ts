/** Contract/placement dates are calendar dates stored at UTC midnight — format them in UTC so they never shift a day. */
export function formatDate(iso: string): string {
  return new Date(iso).toLocaleDateString("en-IN", { timeZone: "UTC", day: "2-digit", month: "short", year: "numeric" });
}

export function formatInr(amount: number): string {
  return `₹${amount.toLocaleString("en-IN", { maximumFractionDigits: 2 })}`;
}

/** yyyy-mm-dd for a date input, from an ISO timestamp. */
export function toDateInput(iso: string): string {
  return iso.slice(0, 10);
}

export function todayInput(): string {
  const now = new Date();
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}-${String(now.getDate()).padStart(2, "0")}`;
}
