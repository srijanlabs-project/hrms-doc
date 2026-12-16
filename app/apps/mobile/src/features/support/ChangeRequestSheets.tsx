import { useEffect, useRef, useState } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { CheckCircle2, ShieldCheck } from "lucide-react";
import { apiPost } from "@/lib/api/client";
import { useAuth } from "@/lib/auth/AuthContext";
import { Button, Field, Input, Notice, Sheet } from "@/ui/kit";
import { SelectInput } from "@/features/leave/fields";
import { AttachmentField, errorText, fieldErrorsOf } from "./support-kit";
import { attachProof, idTypeLabel, type BankAcct, type FiledRequest, type IdentityDoc, type ProofCache } from "./identity-model";

export const IDENTITY_KEY = (employeeId: string | undefined) => ["support", "identity", employeeId] as const;

const PAN_RE = /^[A-Z]{5}[0-9]{4}[A-Z]$/;
const IFSC_RE = /^[A-Z]{4}0[A-Z0-9]{6}$/;

const Done = ({ what, onClose }: { what: string; onClose: () => void }) => (
  <>
    <div className="flex flex-col items-center gap-2 py-2 text-center">
      <span className="grid h-14 w-14 place-items-center rounded-full bg-brand-100 text-brand-700"><CheckCircle2 size={30} /></span>
      <p className="text-[17px] font-semibold">Request sent to HR</p>
      <p className="max-w-72 text-[13px] text-muted">HR will check your proof and approve or reject the {what}. Your current details stay in use until then. Your proof is saved under My documents.</p>
    </div>
    <Button block onClick={onClose}>Done</Button>
  </>
);

const MakerCheckerNote = () => (
  <Notice icon={<ShieldCheck size={16} />}>For your security, a second person at HR must approve this change before it takes effect.</Notice>
);

/* -------------------------- identity document number -------------------------- */

interface CreatedRequest { id: string; createdAt: string }

export function IdentityChangeSheet({ open, onClose, docs, preselect, onFiled }: { open: boolean; onClose: () => void; docs: IdentityDoc[]; preselect: string | null; onFiled: (r: FiledRequest) => void }) {
  const { me } = useAuth();
  const qc = useQueryClient();
  const proof = useRef<ProofCache | null>(null);
  const [docId, setDocId] = useState("");
  const [number, setNumber] = useState("");
  const [confirm, setConfirm] = useState("");
  const [file, setFile] = useState<File | null>(null);
  const [errors, setErrors] = useState<Record<string, string | undefined>>({});
  const [formError, setFormError] = useState<string | null>(null);
  const [sent, setSent] = useState(false);

  // Fresh form each time; nothing typed here survives the sheet closing.
  useEffect(() => {
    if (!open) return;
    setDocId(preselect ?? docs[0]?.id ?? "");
    setNumber("");
    setConfirm("");
    setFile(null);
    setErrors({});
    setFormError(null);
    setSent(false);
    proof.current = null;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, preselect]);

  const doc = docs.find((d) => d.id === docId);
  const clean = (v: string) => (doc?.documentType === "PAN" ? v.trim().toUpperCase() : doc?.documentType === "Aadhaar" ? v.replace(/\s+/g, "") : v.trim());

  const send = useMutation({
    mutationFn: async () => {
      await attachProof(me!.employee.id, file!, `Proof for ${idTypeLabel(doc!.documentType)} number change`, "IdProof", proof);
      return apiPost<CreatedRequest>(`/people/employees/${me!.employee.id}/identity-document-change-requests`, { identityDocumentId: doc!.id, documentNumber: clean(number) });
    },
    onSuccess: (r) => {
      void qc.invalidateQueries({ queryKey: IDENTITY_KEY(me?.employee.id) });
      void qc.invalidateQueries({ queryKey: ["support", "career"] });
      onFiled({ id: r.id, kind: "identity", label: `${idTypeLabel(doc!.documentType)} number`, targetId: doc!.id, at: r.createdAt });
      setNumber("");
      setConfirm("");
      setSent(true);
    },
    onError: (e) => {
      setErrors((p) => ({ ...p, ...fieldErrorsOf(e, { documentNumber: "number" }) }));
      setFormError(errorText(e, "Couldn't send the request. Nothing was changed."));
    },
  });

  const submit = () => {
    setFormError(null);
    const next: Record<string, string | undefined> = {};
    const v = clean(number);
    if (!doc) next.doc = "Choose which document to change.";
    else if (doc.documentType === "PAN" && !PAN_RE.test(v)) next.number = "A PAN looks like ABCDE1234F.";
    else if (doc.documentType === "Aadhaar" && !/^\d{12}$/.test(v)) next.number = "An Aadhaar number has 12 digits.";
    else if (v.length < 4 || v.length > 40) next.number = "Enter the full document number (4 to 40 characters).";
    if (!next.number && clean(confirm) !== v) next.confirm = "The two numbers don't match.";
    if (!file) next.file = "Attach a clear photo or scan of the document as proof.";
    setErrors(next);
    if (Object.keys(next).length) return;
    send.mutate();
  };

  return (
    <Sheet open={open} onClose={onClose} title="Change ID number">
      {sent ? (
        <Done what="change" onClose={onClose} />
      ) : (
        <>
          <MakerCheckerNote />
          {formError && <Notice tone="red">{formError}</Notice>}
          <Field label="Which document?" error={errors.doc}>
            <SelectInput value={docId} onChange={(e) => setDocId(e.target.value)}>
              {docs.map((d) => <option key={d.id} value={d.id}>{idTypeLabel(d.documentType)} ({d.documentNumber.slice(-4)})</option>)}
            </SelectInput>
          </Field>
          <Field label="Correct number" error={errors.number}>
            <Input autoComplete="off" autoCapitalize="characters" spellCheck={false} maxLength={40} value={number} onChange={(e) => { setNumber(e.target.value); setErrors((x) => ({ ...x, number: undefined })); }} placeholder="Type the new number" />
          </Field>
          <Field label="Re-enter to confirm" error={errors.confirm}>
            <Input autoComplete="off" autoCapitalize="characters" spellCheck={false} maxLength={40} value={confirm} onChange={(e) => { setConfirm(e.target.value); setErrors((x) => ({ ...x, confirm: undefined })); }} placeholder="Type it again" />
          </Field>
          <div className="space-y-1.5">
            <p className="text-[13px] font-medium text-ink/80">Proof</p>
            <AttachmentField file={file} onChange={(f) => { setFile(f); setErrors((x) => ({ ...x, file: undefined })); }} label="Attach document photo / scan" error={errors.file} />
          </div>
          <Button block loading={send.isPending} onClick={submit}>Send to HR for approval</Button>
        </>
      )}
    </Sheet>
  );
}

/* ------------------------------- bank account ------------------------------- */

export function BankChangeSheet({ open, onClose, accounts, onFiled }: { open: boolean; onClose: () => void; accounts: BankAcct[]; onFiled: (r: FiledRequest) => void }) {
  const { me } = useAuth();
  const qc = useQueryClient();
  const proof = useRef<ProofCache | null>(null);
  const [form, setForm] = useState({ holder: "", number: "", confirm: "", ifsc: "", bank: "", branch: "" });
  const [file, setFile] = useState<File | null>(null);
  const [errors, setErrors] = useState<Record<string, string | undefined>>({});
  const [formError, setFormError] = useState<string | null>(null);
  const [sent, setSent] = useState(false);

  useEffect(() => {
    if (!open) return;
    setForm({ holder: me?.employee.name ?? "", number: "", confirm: "", ifsc: "", bank: "", branch: "" });
    setFile(null);
    setErrors({});
    setFormError(null);
    setSent(false);
    proof.current = null;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);

  const set = (k: keyof typeof form, v: string) => {
    setForm((f) => ({ ...f, [k]: v }));
    setErrors((e) => ({ ...e, [k]: undefined }));
  };
  const acct = (v: string) => v.replace(/\s+/g, "");

  const send = useMutation({
    mutationFn: async () => {
      await attachProof(me!.employee.id, file!, "Proof for bank account change", "Other", proof);
      return apiPost<CreatedRequest>(`/people/employees/${me!.employee.id}/bank-account-change-requests`, {
        accountHolderName: form.holder.trim(),
        accountNumber: acct(form.number),
        ifscCode: form.ifsc.trim().toUpperCase(),
        bankName: form.bank.trim(),
        branchName: form.branch.trim() || undefined,
      });
    },
    onSuccess: (r) => {
      void qc.invalidateQueries({ queryKey: IDENTITY_KEY(me?.employee.id) });
      void qc.invalidateQueries({ queryKey: ["support", "career"] });
      onFiled({ id: r.id, kind: "bank", label: "Bank account", targetId: null, at: r.createdAt });
      setForm((f) => ({ ...f, number: "", confirm: "" }));
      setSent(true);
    },
    onError: (e) => {
      setErrors((p) => ({ ...p, ...fieldErrorsOf(e, { accountHolderName: "holder", accountNumber: "number", ifscCode: "ifsc", bankName: "bank", branchName: "branch" }) }));
      setFormError(errorText(e, "Couldn't send the request. Nothing was changed."));
    },
  });

  const submit = () => {
    setFormError(null);
    const next: Record<string, string | undefined> = {};
    if (!form.holder.trim()) next.holder = "Enter the name on the account.";
    if (!/^[A-Za-z0-9]{4,40}$/.test(acct(form.number))) next.number = "Enter the full account number (letters and digits only).";
    else if (acct(form.confirm) !== acct(form.number)) next.confirm = "The two account numbers don't match.";
    if (!IFSC_RE.test(form.ifsc.trim().toUpperCase())) next.ifsc = "IFSC has 11 characters, e.g. HDFC0001234.";
    if (!form.bank.trim()) next.bank = "Enter the bank's name.";
    if (!file) next.file = "Attach a cancelled cheque or passbook / statement first page.";
    setErrors(next);
    if (Object.keys(next).length) return;
    send.mutate();
  };

  const primary = accounts.find((a) => a.isPrimary) ?? accounts[0];
  return (
    <Sheet open={open} onClose={onClose} title={accounts.length ? "Change bank account" : "Add bank account"}>
      {sent ? (
        <Done what="bank account change" onClose={onClose} />
      ) : (
        <>
          <MakerCheckerNote />
          {primary && <p className="px-1 text-[13px] text-muted">Salary currently goes to {primary.bankName} {primary.accountNumber.slice(-4)}. It keeps going there until HR approves the new account.</p>}
          {formError && <Notice tone="red">{formError}</Notice>}
          <Field label="Name on the account" error={errors.holder}>
            <Input maxLength={120} autoComplete="off" value={form.holder} onChange={(e) => set("holder", e.target.value)} />
          </Field>
          <Field label="Account number" error={errors.number}>
            <Input inputMode="numeric" autoComplete="off" spellCheck={false} maxLength={44} value={form.number} onChange={(e) => set("number", e.target.value)} />
          </Field>
          <Field label="Re-enter account number" error={errors.confirm}>
            <Input inputMode="numeric" autoComplete="off" spellCheck={false} maxLength={44} value={form.confirm} onChange={(e) => set("confirm", e.target.value)} />
          </Field>
          <div className="grid grid-cols-2 gap-3">
            <Field label="IFSC" error={errors.ifsc}>
              <Input autoComplete="off" autoCapitalize="characters" spellCheck={false} maxLength={11} value={form.ifsc} onChange={(e) => set("ifsc", e.target.value.toUpperCase())} />
            </Field>
            <Field label="Bank name" error={errors.bank}>
              <Input maxLength={120} autoComplete="off" value={form.bank} onChange={(e) => set("bank", e.target.value)} />
            </Field>
          </div>
          <Field label="Branch (optional)" error={errors.branch}>
            <Input maxLength={120} autoComplete="off" value={form.branch} onChange={(e) => set("branch", e.target.value)} />
          </Field>
          <div className="space-y-1.5">
            <p className="text-[13px] font-medium text-ink/80">Proof</p>
            <AttachmentField file={file} onChange={(f) => { setFile(f); setErrors((x) => ({ ...x, file: undefined })); }} label="Cancelled cheque / passbook page" error={errors.file} />
          </div>
          <Button block loading={send.isPending} onClick={submit}>Send to HR for approval</Button>
        </>
      )}
    </Sheet>
  );
}
