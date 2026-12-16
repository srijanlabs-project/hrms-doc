import { CalendarDays, ChevronDown } from "lucide-react";
import { Input, Select } from "@/ui/kit";

/** Date input with a leading-style calendar icon (mockup #4). The native picker still opens on tap anywhere in the field. */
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

export function SelectInput(p: React.SelectHTMLAttributes<HTMLSelectElement>) {
  return (
    <div className="relative">
      <Select {...p} className="pr-11" />
      <ChevronDown size={20} className="pointer-events-none absolute right-3.5 top-1/2 -translate-y-1/2 text-muted" />
    </div>
  );
}
