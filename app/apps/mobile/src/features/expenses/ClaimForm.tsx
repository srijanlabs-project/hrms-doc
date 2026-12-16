import { useEffect, useRef, useState } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { Camera, CheckCircle2, FileText, Paperclip, X } from "lucide-react";
import { api, ApiError } from "@/lib/api/client";
import { fmtMoney, todayIst } from "@/lib/format";
import { Button, Card, Field, Input, Notice, Select, Textarea } from "@/ui/kit";
import { CATEGORIES, categoryLabel, type Category, type Claim, type StoredFile } from "./types";
import { fmtBytes, MAX_RECEIPT_BYTES, prepareReceipt } from "./receipt";

interface FormState {
  category: Category;
  amount: string;
  expenseDate: string;
  merchant: string;
  businessPurpose: string;
  distanceKm: string;
  vehicleType: "" | "Car" | "Bike";
  gstAmount: string;
  gstNumber: string;
}

const blank = (): FormState => ({ category: "Meals", amount: "", expenseDate: todayIst(), merchant: "", businessPurpose: "", distanceKm: "", vehicleType: "", gstAmount: "", gstNumber: "" });

type Errors = Partial<Record<keyof FormState | "receipt", string>>;

function validate(f: FormState): Errors {
  const e: Errors = {};
  const amount = Number(f.amount);
  if (!f.amount.trim() || !Number.isFinite(amount) || amount <= 0) e.amount = "Enter an amount greater than 0.";
  if (!f.expenseDate) e.expenseDate = "Pick the date of the expense.";
  else if (f.expenseDate > todayIst()) e.expenseDate = "The expense date can't be in the future.";
  if (f.merchant.length > 120) e.merchant = "Keep this under 120 characters.";
  if (f.businessPurpose.length > 500) e.businessPurpose = "Keep this under 500 characters.";
  if (f.category === "Mileage") {
    if (f.distanceKm && !(Number(f.distanceKm) > 0)) e.distanceKm = "Distance must be greater than 0.";
    if (f.distanceKm && !f.vehicleType) e.vehicleType = "Choose the vehicle used.";
  }
  if (f.gstAmount && !(Number(f.gstAmount) >= 0)) e.gstAmount = "Enter a valid GST amount.";
  if (f.gstNumber.length > 20) e.gstNumber = "GSTIN is at most 20 characters.";
  return e;
}

/** Server field names that differ from our form keys. */
const FIELD_ALIASES: Record<string, keyof Errors> = { receiptFileId: "receipt" };

export function ClaimForm({ onViewClaims }: { onViewClaims: () => void }) {
  const qc = useQueryClient();
  const [form, setForm] = useState<FormState>(blank);
  const [errors, setErrors] = useState<Errors>({});
  const [formError, setFormError] = useState<string | null>(null);
  const [receipt, setReceipt] = useState<File | null>(null);
  const [preview, setPreview] = useState<string | null>(null);
  const [uploaded, setUploaded] = useState<{ file: File; id: string } | null>(null);
  const [done, setDone] = useState<Claim | null>(null);
  const camRef = useRef<HTMLInputElement>(null);
  const fileRef = useRef<HTMLInputElement>(null);

  const reset = () => {
    setForm(blank());
    setErrors({});
    setFormError(null);
    setReceipt(null);
    setUploaded(null);
    setDone(null);
  };

  useEffect(() => {
    if (!receipt || !receipt.type.startsWith("image/")) return setPreview(null);
    const url = URL.createObjectURL(receipt);
    setPreview(url);
    return () => URL.revokeObjectURL(url);
  }, [receipt]);

  const set = <K extends keyof FormState>(k: K, v: FormState[K]) => {
    setForm((f) => ({ ...f, [k]: v }));
    setErrors((e) => ({ ...e, [k]: undefined }));
  };

  const pick = async (file: File | undefined) => {
    if (!file) return;
    const ready = await prepareReceipt(file);
    if (ready.size > MAX_RECEIPT_BYTES) return setErrors((e) => ({ ...e, receipt: `That file is ${fmtBytes(ready.size)}; the limit is 10 MB.` }));
    setErrors((e) => ({ ...e, receipt: undefined }));
    setReceipt(ready);
  };

  const submit = useMutation({
    mutationFn: async () => {
      // Upload first (re-used if a previous attempt got this far but the claim itself was rejected).
      let receiptFileId: string | undefined;
      if (receipt) {
        if (uploaded?.file === receipt) receiptFileId = uploaded.id;
        else {
          const fd = new FormData();
          fd.append("file", receipt, receipt.name);
          const stored = await api<StoredFile>("/files", { method: "POST", body: fd });
          setUploaded({ file: receipt, id: stored.id });
          receiptFileId = stored.id;
        }
      }
      const mileage = form.category === "Mileage";
      return api<Claim>("/expense/claims", {
        method: "POST",
        body: JSON.stringify({
          category: form.category,
          amount: Number(form.amount),
          expenseDate: form.expenseDate,
          merchant: form.merchant.trim() || undefined,
          businessPurpose: form.businessPurpose.trim() || undefined,
          receiptFileId,
          distanceKm: mileage && form.distanceKm ? Number(form.distanceKm) : undefined,
          vehicleType: mileage && form.vehicleType ? form.vehicleType : undefined,
          gstAmount: form.gstAmount ? Number(form.gstAmount) : undefined,
          gstNumber: form.gstNumber.trim() || undefined,
        }),
      });
    },
    onSuccess: (claim) => {
      void qc.invalidateQueries({ queryKey: ["expenses"] });
      setDone(claim);
    },
    onError: (e) => {
      if (e instanceof ApiError && e.payload.fieldErrors?.length) {
        const next: Errors = {};
        for (const fe of e.payload.fieldErrors) {
          const key = (FIELD_ALIASES[fe.field] ?? fe.field) as keyof Errors;
          next[key] ??= fe.message;
        }
        setErrors(next);
      }
      // Server wording is shown verbatim (policy and validation messages are written for end users).
      setFormError(e instanceof ApiError ? e.friendly : e instanceof Error ? e.message : "Couldn't submit the claim. Try again.");
    },
  });

  const onSubmit = () => {
    setFormError(null);
    const v = validate(form);
    setErrors(v);
    if (Object.keys(v).length) return setFormError("Please fix the highlighted fields.");
    submit.mutate();
  };

  if (done) {
    const warning = done.warning ?? done.policyViolation;
    return (
      <Card>
        <div className="flex flex-col items-center gap-2 py-2 text-center">
          <span className="grid h-14 w-14 place-items-center rounded-full bg-brand-100 text-brand-700"><CheckCircle2 size={30} /></span>
          <p className="text-[17px] font-semibold">Claim submitted</p>
          <p className="text-[15px] font-medium tabular-nums">{fmtMoney(done.amount)} · {categoryLabel(done.category)}</p>
          <p className="text-[13px] text-muted">{done.status === "Approved" ? "It was approved automatically." : "Sent to your approver. You'll be notified when it's decided."}</p>
        </div>
        {warning && <div className="mt-3"><Notice tone="amber"><span className="font-semibold">Policy note: </span>{warning}</Notice></div>}
        <div className="mt-4 space-y-2">
          <Button block onClick={onViewClaims}>View my claims</Button>
          <Button block variant="outline" onClick={reset}>Submit another</Button>
        </div>
      </Card>
    );
  }

  const mileage = form.category === "Mileage";
  return (
    <div className="space-y-4">
      {formError && <Notice tone="red">{formError}</Notice>}

      <Field label="Claim Type" error={errors.category}>
        <Select value={form.category} onChange={(e) => set("category", e.target.value as Category)}>
          {CATEGORIES.map((c) => <option key={c.value} value={c.value}>{c.label}</option>)}
        </Select>
      </Field>

      {mileage && (
        <div className="grid grid-cols-2 gap-3">
          <Field label="Distance (km)" error={errors.distanceKm}>
            <Input type="number" inputMode="decimal" min="0" step="0.1" value={form.distanceKm} onChange={(e) => set("distanceKm", e.target.value)} placeholder="0" />
          </Field>
          <Field label="Vehicle" error={errors.vehicleType}>
            <Select value={form.vehicleType} onChange={(e) => set("vehicleType", e.target.value as FormState["vehicleType"])}>
              <option value="">Select…</option>
              <option value="Car">Car</option>
              <option value="Bike">Bike</option>
            </Select>
          </Field>
        </div>
      )}

      <div className="grid grid-cols-2 gap-3">
        <Field label="Amount (₹)" error={errors.amount} hint={mileage ? "Recalculated from the mileage rate if one is set." : undefined}>
          <Input type="number" inputMode="decimal" min="0" step="0.01" value={form.amount} onChange={(e) => set("amount", e.target.value)} placeholder="0.00" />
        </Field>
        <Field label="Date" error={errors.expenseDate}>
          <Input type="date" max={todayIst()} value={form.expenseDate} onChange={(e) => set("expenseDate", e.target.value)} />
        </Field>
      </div>

      <Field label="Merchant (optional)" error={errors.merchant}>
        <Input maxLength={120} value={form.merchant} onChange={(e) => set("merchant", e.target.value)} placeholder="e.g. Taj Hotel" />
      </Field>

      <Field label="Description" error={errors.businessPurpose} hint={`${form.businessPurpose.length}/500`}>
        <Textarea maxLength={500} value={form.businessPurpose} onChange={(e) => set("businessPurpose", e.target.value)} placeholder="What was this expense for?" />
      </Field>

      <div className="grid grid-cols-2 gap-3">
        <Field label="GST amount (optional)" error={errors.gstAmount}>
          <Input type="number" inputMode="decimal" min="0" step="0.01" value={form.gstAmount} onChange={(e) => set("gstAmount", e.target.value)} placeholder="0.00" />
        </Field>
        <Field label="GSTIN (optional)" error={errors.gstNumber}>
          <Input maxLength={20} autoCapitalize="characters" value={form.gstNumber} onChange={(e) => set("gstNumber", e.target.value.toUpperCase())} />
        </Field>
      </div>

      <div className="space-y-2">
        {receipt ? (
          <div className="glass flex items-center gap-3 rounded-2xl p-2.5">
            {preview ? <img src={preview} alt="Receipt preview" className="h-12 w-12 rounded-xl object-cover" /> : <span className="grid h-12 w-12 place-items-center rounded-xl bg-brand-100 text-brand-700"><FileText size={22} /></span>}
            <div className="min-w-0 flex-1">
              <p className="truncate text-[14px] font-medium">{receipt.name}</p>
              <p className="text-[12px] text-muted">{fmtBytes(receipt.size)}</p>
            </div>
            <button aria-label="Remove receipt" onClick={() => { setReceipt(null); setUploaded(null); }} className="grid h-11 w-11 place-items-center rounded-full text-muted active:bg-brand-100/70"><X size={20} /></button>
          </div>
        ) : (
          <div className="flex gap-2">
            <button onClick={() => fileRef.current?.click()} className="glass flex h-12 flex-1 items-center gap-2.5 rounded-2xl px-4 text-left text-[15px] font-medium text-brand-800 active:bg-white/90">
              <Paperclip size={18} /> Add Bill / Receipt
            </button>
            <button aria-label="Take a photo of the receipt" onClick={() => camRef.current?.click()} className="glass grid h-12 w-12 shrink-0 place-items-center rounded-2xl text-brand-800 active:bg-white/90">
              <Camera size={20} />
            </button>
          </div>
        )}
        {errors.receipt && <p className="text-xs text-red-600">{errors.receipt}</p>}
        <input ref={camRef} type="file" accept="image/*" capture="environment" hidden onChange={(e) => { void pick(e.target.files?.[0]); e.target.value = ""; }} />
        <input ref={fileRef} type="file" accept="image/*,application/pdf" hidden onChange={(e) => { void pick(e.target.files?.[0]); e.target.value = ""; }} />
      </div>

      <Button block loading={submit.isPending} onClick={onSubmit}>Submit Claim</Button>
    </div>
  );
}
