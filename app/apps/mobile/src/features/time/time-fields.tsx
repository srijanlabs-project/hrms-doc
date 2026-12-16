import { CalendarDays } from "lucide-react";
import { Input } from "@/ui/kit";

/** Date input with a trailing calendar icon; the native picker opens on a tap anywhere in the field. */
export function DateInput(p: React.InputHTMLAttributes<HTMLInputElement>) {
  return (
    <div className="relative">
      <Input
        {...p}
        type="date"
        className="relative pr-11 [&::-webkit-calendar-picker-indicator]:absolute [&::-webkit-calendar-picker-indicator]:inset-0 [&::-webkit-calendar-picker-indicator]:h-full [&::-webkit-calendar-picker-indicator]:w-full [&::-webkit-calendar-picker-indicator]:cursor-pointer [&::-webkit-calendar-picker-indicator]:opacity-0"
      />
      <CalendarDays size={20} className="pointer-events-none absolute right-3.5 top-1/2 -translate-y-1/2 text-brand-700" />
    </div>
  );
}
