import { useEffect, useMemo, useState } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { CheckCircle2 } from "lucide-react";
import { ApiError, apiPost } from "@/lib/api/client";
import { todayIst } from "@/lib/format";
import { Button, Field, Notice, Segmented, Sheet, Textarea, useToast } from "@/ui/kit";
import { DateInput, SelectInput } from "./fields";
import { calendarDays, fmtDays, fmtRange, HALF_LABEL, leaveTypeLabel, LEAVE_TYPES, type CreateLeaveInput, type HalfDayPortion, type LeaveBalance, type LeaveRequest } from "./leave-utils";

const REASON_MAX = 500;

export function ApplyLeaveSheet({ open, onClose, balances }: { open: boolean; onClose: () => void; balances: LeaveBalance[] }) {
  const qc = useQueryClient();
  const toast = useToast();
  const today = todayIst();

  const [leaveType, setLeaveType] = useState<string>(LEAVE_TYPES[0]);
  const [startDate, setStartDate] = useState(today);
  const [endDate, setEndDate] = useState(today);
  const [half, setHalf] = useState<"Full" | HalfDayPortion>("Full");
  const [reason, setReason] = useState("");
  const [touched, setTouched] = useState(false);
  const [result, setResult] = useState<LeaveRequest | null>(null);

  // Fresh form every time the sheet is opened.
  useEffect(() => {
    if (!open) return;
    setLeaveType(LEAVE_TYPES[0]);
    setStartDate(todayIst());
    setEndDate(todayIst());
    setHalf("Full");
    setReason("");
    setTouched(false);
    setResult(null);
    create.reset();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);

  const sameDay = !!startDate && startDate === endDate;
  const rangeInvalid = !!startDate && !!endDate && endDate < startDate;
  const dateMissing = !startDate || !endDate;
  const balance = useMemo(() => balances.find((b) => b.leaveType === leaveType), [balances, leaveType]);

  const create = useMutation({
    mutationFn: (input: CreateLeaveInput) => apiPost<LeaveRequest>("/leave/requests", input),
    onSuccess: (req) => {
      qc.invalidateQueries({ queryKey: ["leave"] });
      qc.invalidateQueries({ queryKey: ["bootstrap"] });
      if (req.warning || req.lwpDays > 0 || req.status !== "Pending") {
        setResult(req); // something the user must read — keep the sheet open on a result view
      } else {
        toast.success("Leave request submitted");
        onClose();
      }
    },
  });

  const submit = () => {
    setTouched(true);
    if (dateMissing || rangeInvalid) return;
    create.mutate({
      leaveType,
      startDate,
      endDate,
      ...(sameDay && half !== "Full" ? { halfDayPortion: half } : {}),
      ...(reason.trim() ? { reason: reason.trim() } : {}),
    });
  };

  if (result) {
    return (
      <Sheet open={open} onClose={onClose} title="Request submitted">
        <div className="flex flex-col items-center gap-2 py-2 text-center">
          <span className="grid h-14 w-14 place-items-center rounded-full bg-brand-100 text-brand-700">
            <CheckCircle2 size={30} />
          </span>
          <p className="text-[15px] font-semibold">
            {result.leaveType} leave · {fmtDays(result.days)}
          </p>
          <p className="text-[13px] text-muted">{fmtRange(result.startDate, result.endDate)}</p>
        </div>
        {result.status === "Approved" && <Notice tone="green">This request was approved automatically.</Notice>}
        {result.lwpDays > 0 && (
          <Notice tone="amber">
            {fmtDays(result.lwpDays)} of this request exceed your available balance and will be treated as unpaid leave (LWP).
          </Notice>
        )}
        {result.warning && <Notice tone="amber">{result.warning}</Notice>}
        <Button block onClick={onClose}>
          Done
        </Button>
      </Sheet>
    );
  }

  const error = create.error instanceof ApiError ? create.error.friendly : create.error ? (create.error as Error).message : null;

  return (
    <Sheet open={open} onClose={onClose} title="Apply Leave">
      <Field label="Leave type">
        <SelectInput value={leaveType} onChange={(e) => setLeaveType(e.target.value)}>
          {LEAVE_TYPES.map((t) => (
            <option key={t} value={t}>
              {leaveTypeLabel(t)}
            </option>
          ))}
        </SelectInput>
      </Field>
      <p className="-mt-2 text-xs text-muted">
        {balance ? `${balance.available} ${balance.available === 1 ? "day" : "days"} available` : "No balance configured for this type — days may be treated as unpaid leave."}
      </p>

      <div className="grid grid-cols-2 gap-3">
        <Field label="From Date">
          <DateInput
            value={startDate}
            onChange={(e) => {
              const v = e.target.value;
              setStartDate(v);
              if (v && (!endDate || endDate < v)) setEndDate(v); // keep end >= start
              if (v !== endDate) setHalf("Full");
            }}
          />
        </Field>
        <Field label="To Date" error={touched && rangeInvalid ? "End date is before start date" : undefined}>
          <DateInput
            value={endDate}
            min={startDate || undefined}
            onChange={(e) => {
              setEndDate(e.target.value);
              if (e.target.value !== startDate) setHalf("Full");
            }}
          />
        </Field>
      </div>
      {touched && dateMissing && <p className="-mt-2 text-xs text-red-600">Choose both dates.</p>}

      {sameDay && (
        <div className="space-y-1.5">
          <span className="text-[13px] font-medium text-ink/80">Duration</span>
          <Segmented<"Full" | HalfDayPortion>
            value={half}
            onChange={setHalf}
            options={[
              { value: "Full", label: "Full day" },
              { value: "FirstHalf", label: HALF_LABEL.FirstHalf },
              { value: "SecondHalf", label: HALF_LABEL.SecondHalf },
            ]}
          />
        </div>
      )}

      {!dateMissing && !rangeInvalid && (
        <p className="text-xs text-muted">
          {sameDay && half !== "Full"
            ? "0.5 day"
            : `${calendarDays(startDate, endDate)} calendar ${calendarDays(startDate, endDate) === 1 ? "day" : "days"} — the days deducted are worked out from your work calendar (weekends and holidays).`}
        </p>
      )}

      <Field label="Reason" hint={`${reason.length}/${REASON_MAX}`}>
        <Textarea value={reason} maxLength={REASON_MAX} onChange={(e) => setReason(e.target.value)} placeholder="e.g. Family function" />
      </Field>

      {error && <Notice tone="red">{error}</Notice>}

      <Button block loading={create.isPending} onClick={submit}>
        Submit Request
      </Button>
    </Sheet>
  );
}
