import { useEffect, useState } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { CheckCircle2, ExternalLink, FileSignature, FolderOpen, Share2 } from "lucide-react";
import { ApiError, apiPost } from "@/lib/api/client";
import { useAuth } from "@/lib/auth/AuthContext";
import { fmtDate } from "@/lib/format";
import { Badge, Button, Card, Field, Input, Notice, Sheet, useToast } from "@/ui/kit";
import { SelectInput } from "@/features/leave/fields";
import { AttachmentField, DetailRow, errorText, fieldErrorsOf } from "./support-kit";
import { DOC_TYPES, docTypeLabel, latestVersion, reviewLabel, reviewTone, safeLink, type CompanyDoc, type EmployeeDoc, type Signature, type SignedMap } from "./documents-model";
import { openStoredFile, uploadFile } from "./upload";
import type { StoredFile } from "@/features/expenses/types";

export const CAREER_KEY = (employeeId: string | undefined) => ["support", "career", employeeId] as const;

/** Opens a stored file via the share sheet, with a busy flag and friendly errors. */
export function useOpenFile() {
  const toast = useToast();
  const [busy, setBusy] = useState<string | null>(null);
  const open = async (fileId: string, title: string, original?: string) => {
    setBusy(fileId);
    try {
      await openStoredFile(fileId, title, original);
    } catch (e) {
      toast.error(errorText(e, "Couldn't open that file."));
    } finally {
      setBusy(null);
    }
  };
  return { busy, open };
}

/* ------------------------------ company document ------------------------------ */

export function CompanyDocSheet({ doc, onClose }: { doc: CompanyDoc | null; onClose: () => void }) {
  const { busy, open } = useOpenFile();
  if (!doc) return null;
  const versions = [...(doc.versions ?? [])].sort((a, b) => b.versionNumber - a.versionNumber);
  const latest = latestVersion(doc);
  return (
    <Sheet open onClose={onClose} title={doc.title}>
      <div className="flex flex-wrap items-center gap-1.5">
        <Badge tone="green">{doc.category}</Badge>
        {latest && <Badge tone="gray">Version {latest.versionNumber}</Badge>}
        {doc.employeeId && <Badge tone="blue">Shared with you</Badge>}
      </div>
      <div className="divide-y divide-line/70">
        <DetailRow label="Published">{fmtDate(doc.publishedAt ?? doc.createdAt)}</DetailRow>
        {latest?.notes && <DetailRow label="Notes">{latest.notes}</DetailRow>}
      </div>
      {latest ? (
        <Button block loading={busy === latest.fileId} onClick={() => void open(latest.fileId, doc.title)}><Share2 size={18} /> Open / save</Button>
      ) : (
        <Notice tone="amber">This document has no file attached yet.</Notice>
      )}
      {versions.length > 1 && (
        <div className="space-y-1">
          <p className="px-1 text-[13px] font-semibold text-ink/80">Earlier versions</p>
          <div className="glass divide-y divide-line/70 overflow-hidden rounded-2xl">
            {versions.slice(1).map((v) => (
              <button key={v.id} onClick={() => void open(v.fileId, `${doc.title} v${v.versionNumber}`)} className="flex min-h-12 w-full items-center justify-between px-4 py-2 text-left text-[14px] active:bg-brand-50/80">
                <span>Version {v.versionNumber} <span className="text-muted">· {fmtDate(v.createdAt)}</span></span>
                <span className="text-[13px] font-medium text-brand-700">{busy === v.fileId ? "Opening…" : "Open"}</span>
              </button>
            ))}
          </div>
        </div>
      )}
    </Sheet>
  );
}

/* ------------------------------ my document + e-sign ------------------------------ */

export function EmployeeDocSheet({ doc, signed, onClose, onSigned }: { doc: EmployeeDoc | null; signed: SignedMap[string] | undefined; onClose: () => void; onSigned: (docId: string, s: SignedMap[string]) => void }) {
  const { me } = useAuth();
  const toast = useToast();
  const { busy, open } = useOpenFile();
  const [name, setName] = useState("");
  const [agree, setAgree] = useState(false);
  const id = doc?.id;

  useEffect(() => {
    setName("");
    setAgree(false);
  }, [id]);

  const sign = useMutation({
    mutationFn: () => apiPost<Signature>(`/people/employees/${me!.employee.id}/documents/${id}/sign`, { typedFullName: name.trim() }),
    onSuccess: (s) => {
      onSigned(id!, { name: s.typedFullName, at: s.signedAt });
      toast.success("Document signed");
    },
    onError: (e) => {
      if (e instanceof ApiError && e.payload.code === "PEOPLE-004") {
        onSigned(id!, { name: null, at: null }); // signed earlier (e.g. on the web app)
        toast.info("This document was already signed.");
      } else toast.error(errorText(e, "Couldn't sign the document."));
    },
  });

  if (!doc) return null;
  const link = safeLink(doc.referenceUrl);
  const rejected = doc.status === "Rejected";

  return (
    <Sheet open onClose={onClose} title={doc.title}>
      <div className="flex flex-wrap items-center gap-1.5">
        <Badge tone="gray">{docTypeLabel(doc.documentType)}</Badge>
        <Badge tone={reviewTone(doc.status)}>{reviewLabel(doc.status)}</Badge>
        {signed && <Badge tone="green">Signed ✓</Badge>}
      </div>
      {doc.status === "Rejected" && <Notice tone="red"><span className="font-semibold">HR couldn't accept this: </span>{doc.reviewNote || "No reason was given. Please upload a clearer copy."}</Notice>}
      {doc.status === "Uploaded" && <Notice>HR hasn't reviewed this yet. You'll see it marked Verified once they have.</Notice>}
      <div className="divide-y divide-line/70">
        <DetailRow label="Added">{fmtDate(doc.createdAt)}</DetailRow>
        {doc.file && <DetailRow label="File">{doc.file.originalName}</DetailRow>}
      </div>
      <div className="space-y-2">
        {doc.fileId && <Button block variant="secondary" loading={busy === doc.fileId} onClick={() => void open(doc.fileId!, doc.title, doc.file?.originalName)}><Share2 size={18} /> Open / save file</Button>}
        {link && <a href={link} target="_blank" rel="noopener noreferrer" className="flex h-12 w-full items-center justify-center gap-2 rounded-2xl bg-brand-100 text-[15px] font-semibold text-brand-800 active:bg-brand-200"><ExternalLink size={18} /> Open linked document</a>}
        {!doc.fileId && !link && <p className="text-center text-[13px] text-muted">No file is attached to this record.</p>}
      </div>

      {signed ? (
        <Notice tone="green" icon={<CheckCircle2 size={18} />}>
          <p className="font-semibold">Signed</p>
          <p className="mt-0.5">{signed.name && signed.at ? `Signed as ${signed.name} on ${fmtDate(signed.at)}.` : "You signed this earlier."}</p>
        </Notice>
      ) : (
        !rejected && (
          <Card className="space-y-3">
            <p className="flex items-center gap-2 text-[15px] font-semibold"><FileSignature size={18} className="text-brand-700" /> Sign / acknowledge</p>
            <p className="text-[13px] text-muted">Your typed name works as your electronic signature. It can't be changed once signed.</p>
            <label className="flex items-start gap-3 text-[14px] leading-snug">
              <input type="checkbox" checked={agree} onChange={(e) => setAgree(e.target.checked)} className="mt-0.5 h-5 w-5 shrink-0 accent-[#6B8F3A]" />
              <span>I have read this document and agree to its contents.</span>
            </label>
            <Field label="Type your full name" hint={me ? `As on your records: ${me.employee.name}` : undefined}>
              <Input maxLength={160} autoComplete="off" value={name} onChange={(e) => setName(e.target.value)} placeholder="Full name" />
            </Field>
            <Button block loading={sign.isPending} disabled={!agree || name.trim().length < 2} onClick={() => sign.mutate()}>Sign document</Button>
          </Card>
        )
      )}
    </Sheet>
  );
}

/* ------------------------------ upload ------------------------------ */

export function UploadDocSheet({ open, onClose }: { open: boolean; onClose: () => void }) {
  const { me } = useAuth();
  const qc = useQueryClient();
  const toast = useToast();
  const [type, setType] = useState<string>("Certificate");
  const [title, setTitle] = useState("");
  const [file, setFile] = useState<File | null>(null);
  const [uploaded, setUploaded] = useState<{ file: File; stored: StoredFile } | null>(null);
  const [errors, setErrors] = useState<{ title?: string; file?: string }>({});
  const [formError, setFormError] = useState<string | null>(null);

  useEffect(() => {
    if (open) return;
    setType("Certificate");
    setTitle("");
    setFile(null);
    setUploaded(null);
    setErrors({});
    setFormError(null);
  }, [open]);

  const save = useMutation({
    mutationFn: async () => {
      // Reuse the upload if an earlier attempt got that far but the record itself failed.
      const stored = uploaded && uploaded.file === file ? uploaded.stored : await uploadFile(file!);
      setUploaded({ file: file!, stored });
      return apiPost(`/people/employees/${me!.employee.id}/documents`, { documentType: type, title: title.trim(), fileId: stored.id });
    },
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: ["support", "career"] });
      toast.success("Document uploaded. HR will review it.");
      onClose();
    },
    onError: (e) => {
      setErrors((p) => ({ ...p, ...fieldErrorsOf(e) }));
      setFormError(errorText(e, "Couldn't upload the document. Try again."));
    },
  });

  const submit = () => {
    setFormError(null);
    const next: typeof errors = {};
    if (!title.trim()) next.title = "Give the document a name.";
    if (!file) next.file = "Choose a file or take a photo.";
    setErrors(next);
    if (Object.keys(next).length) return;
    save.mutate();
  };

  return (
    <Sheet open={open} onClose={onClose} title="Upload a document">
      {formError && <Notice tone="red">{formError}</Notice>}
      <Field label="Document type">
        <SelectInput value={type} onChange={(e) => setType(e.target.value)}>
          {DOC_TYPES.map((t) => <option key={t.value} value={t.value}>{t.label}</option>)}
        </SelectInput>
      </Field>
      <Field label="Name" error={errors.title}>
        <Input maxLength={160} value={title} onChange={(e) => { setTitle(e.target.value); setErrors((x) => ({ ...x, title: undefined })); }} placeholder="e.g. B.Tech degree certificate" />
      </Field>
      <div className="space-y-1.5">
        <p className="text-[13px] font-medium text-ink/80">File</p>
        <AttachmentField file={file} onChange={(f) => { setFile(f); setErrors((x) => ({ ...x, file: undefined })); }} accept="image/*,application/pdf,.doc,.docx" label="Choose a file" error={errors.file} />
      </div>
      <p className="px-1 text-xs text-muted">PDF, photo or Word file up to 10 MB. HR reviews every upload; you'll see its status here.</p>
      <Button block loading={save.isPending} onClick={submit}><FolderOpen size={18} /> Upload</Button>
    </Sheet>
  );
}
