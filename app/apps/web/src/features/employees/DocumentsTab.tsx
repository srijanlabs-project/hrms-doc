import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useRef, useState } from "react";
import { Badge } from "../../components/ui/Badge";
import { Card } from "../../components/ui/Card";
import { FileLink } from "../../components/FileLink";
import { uploadFile } from "../../lib/api/files";
import {
  addEmployeeDocument,
  addIdentityDocument,
  getCareer,
  getIdentityFinance,
  placeLegalHold,
  releaseLegalHold,
  revealSensitiveField,
  setDocumentAccessTier,
} from "../../lib/api/people-extras";
import { useAuth } from "../auth/AuthProvider";

const DOCUMENT_TYPES = ["OfferLetter", "Payslip", "Certificate", "IdProof", "Contract", "Other"];
const IDENTITY_TYPES = ["PAN", "Aadhaar", "Passport", "DrivingLicense", "VoterID", "NationalID", "Visa", "Other"];
const ACCESS_TIERS = ["Standard", "Restricted", "Confidential"] as const;
const ADMIN_ROLES = ["org_admin", "hr_ops"];

/** Consolidates employee documents and national identity/passport/visa/driving-license records, both backed by the File Storage engine. No digital-signature capability. */
export function DocumentsTab({ employeeId }: { employeeId: string }) {
  const { user } = useAuth();
  const isAdmin = ADMIN_ROLES.some((role) => user?.roles.includes(role));
  const queryClient = useQueryClient();
  const career = useQuery({ queryKey: ["career", employeeId], queryFn: () => getCareer(employeeId) });
  const identityFinance = useQuery({ queryKey: ["identity-finance", employeeId], queryFn: () => getIdentityFinance(employeeId) });

  const invalidateCareer = () => void queryClient.invalidateQueries({ queryKey: ["career", employeeId] });
  const accessTierMutation = useMutation({
    mutationFn: ({ documentId, accessTier }: { documentId: string; accessTier: string }) =>
      setDocumentAccessTier(employeeId, documentId, accessTier),
    onSuccess: invalidateCareer,
  });
  const [holdReason, setHoldReason] = useState<Record<string, string>>({});
  const placeHoldMutation = useMutation({
    mutationFn: ({ documentId, reason }: { documentId: string; reason: string }) => placeLegalHold(employeeId, documentId, reason),
    onSuccess: invalidateCareer,
  });
  const releaseHoldMutation = useMutation({
    mutationFn: (documentId: string) => releaseLegalHold(employeeId, documentId),
    onSuccess: invalidateCareer,
  });

  const [documentType, setDocumentType] = useState("Certificate");
  const [title, setTitle] = useState("");
  const [docFile, setDocFile] = useState<File | null>(null);
  const docFileInputRef = useRef<HTMLInputElement>(null);

  const [idType, setIdType] = useState("PAN");
  const [documentNumber, setDocumentNumber] = useState("");
  const [idFile, setIdFile] = useState<File | null>(null);
  const idFileInputRef = useRef<HTMLInputElement>(null);

  const [revealedIds, setRevealedIds] = useState<Record<string, string>>({});
  const revealMutation = useMutation({
    mutationFn: (recordId: string) => revealSensitiveField(employeeId, "IdentityDocument", recordId),
    onSuccess: (result, recordId) => setRevealedIds((prev) => ({ ...prev, [recordId]: result.value })),
  });

  const docMutation = useMutation({
    mutationFn: async () => {
      const fileId = docFile ? (await uploadFile(docFile)).id : undefined;
      return addEmployeeDocument(employeeId, { documentType, title, fileId });
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["career", employeeId] });
      setTitle("");
      setDocFile(null);
      if (docFileInputRef.current) docFileInputRef.current.value = "";
    },
  });

  const idMutation = useMutation({
    mutationFn: async () => {
      const fileId = idFile ? (await uploadFile(idFile)).id : undefined;
      return addIdentityDocument(employeeId, { documentType: idType, documentNumber, fileId });
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["identity-finance", employeeId] });
      setDocumentNumber("");
      setIdFile(null);
      if (idFileInputRef.current) idFileInputRef.current.value = "";
    },
  });

  return (
    <div className="space-y-4">
      <Card title="Employee Documents">
        <form
          className="mb-3 flex flex-wrap items-end gap-2"
          onSubmit={(e) => {
            e.preventDefault();
            docMutation.mutate();
          }}
        >
          <select value={documentType} onChange={(e) => setDocumentType(e.target.value)} className="input w-36">
            {DOCUMENT_TYPES.map((t) => (
              <option key={t} value={t}>
                {t}
              </option>
            ))}
          </select>
          <input required placeholder="Title" value={title} onChange={(e) => setTitle(e.target.value)} className="input flex-1 basis-40" />
          <input
            ref={docFileInputRef}
            type="file"
            onChange={(e) => setDocFile(e.target.files?.[0] ?? null)}
            className="input flex-1 basis-40"
          />
          <button
            type="submit"
            disabled={docMutation.isPending}
            className="rounded-lg border border-border px-3 py-1.5 text-xs font-semibold hover:bg-surface-hover"
          >
            {docMutation.isPending ? "Uploading…" : "Add Document"}
          </button>
        </form>
        <ul className="space-y-1">
          {career.data?.documents.map((d) => {
            const held = d.legalHold && !d.legalHold.releasedAt;
            return (
              <li key={d.id} className="rounded-lg border border-border p-2 text-sm">
                <div className="flex flex-wrap items-center gap-1.5">
                  <span className="font-medium">{d.title}</span> <Badge tone="neutral">{d.documentType}</Badge>{" "}
                  <Badge tone="positive">{d.status}</Badge>
                  <Badge tone={d.accessTier === "Confidential" ? "negative" : d.accessTier === "Restricted" ? "warning" : "neutral"}>
                    {d.accessTier}
                  </Badge>
                  {held && <Badge tone="negative">Legal Hold</Badge>}
                  {d.file && (
                    <>
                      <FileLink fileId={d.file.id} mimeType={d.file.mimeType} fileName={d.file.originalName} className="text-primary hover:underline">
                        {d.file.originalName}
                      </FileLink>
                    </>
                  )}
                </div>
                {isAdmin && (
                  <div className="mt-1.5 flex flex-wrap items-center gap-1.5">
                    <select
                      value={d.accessTier}
                      onChange={(e) => accessTierMutation.mutate({ documentId: d.id, accessTier: e.target.value })}
                      className="input h-7 py-0 text-xs"
                    >
                      {ACCESS_TIERS.map((tier) => (
                        <option key={tier} value={tier}>
                          {tier}
                        </option>
                      ))}
                    </select>
                    {held ? (
                      <button
                        type="button"
                        onClick={() => releaseHoldMutation.mutate(d.id)}
                        className="rounded-lg border border-border px-2 py-1 text-xs hover:bg-surface-hover"
                      >
                        Release Hold
                      </button>
                    ) : (
                      <>
                        <input
                          placeholder="Hold reason"
                          value={holdReason[d.id] ?? ""}
                          onChange={(e) => setHoldReason((prev) => ({ ...prev, [d.id]: e.target.value }))}
                          className="input h-7 w-40 py-0 text-xs"
                        />
                        <button
                          type="button"
                          disabled={!holdReason[d.id]}
                          onClick={() => placeHoldMutation.mutate({ documentId: d.id, reason: holdReason[d.id] })}
                          className="rounded-lg border border-border px-2 py-1 text-xs hover:bg-surface-hover disabled:opacity-50"
                        >
                          Place Legal Hold
                        </button>
                      </>
                    )}
                  </div>
                )}
              </li>
            );
          })}
          {career.data?.documents.length === 0 && <p className="text-xs text-ink-faint">No documents uploaded.</p>}
        </ul>
      </Card>

      <Card title="Identity Documents">
        <form
          className="mb-3 flex flex-wrap items-end gap-2"
          onSubmit={(e) => {
            e.preventDefault();
            idMutation.mutate();
          }}
        >
          <select value={idType} onChange={(e) => setIdType(e.target.value)} className="input w-36">
            {IDENTITY_TYPES.map((t) => (
              <option key={t} value={t}>
                {t}
              </option>
            ))}
          </select>
          <input required placeholder="Document Number" value={documentNumber} onChange={(e) => setDocumentNumber(e.target.value)} className="input" />
          <input
            ref={idFileInputRef}
            type="file"
            onChange={(e) => setIdFile(e.target.files?.[0] ?? null)}
            className="input flex-1 basis-40"
          />
          <button
            type="submit"
            disabled={idMutation.isPending}
            className="rounded-lg border border-border px-3 py-1.5 text-xs font-semibold hover:bg-surface-hover"
          >
            {idMutation.isPending ? "Uploading…" : "Add"}
          </button>
        </form>
        <ul className="space-y-1">
          {identityFinance.data?.identityDocuments.map((d) => (
            <li key={d.id} className="rounded-lg border border-border p-2 text-sm">
              {d.documentType}: <span className="font-mono">{revealedIds[d.id] ?? d.documentNumber}</span>{" "}
              {!revealedIds[d.id] && (
                <button
                  type="button"
                  onClick={() => revealMutation.mutate(d.id)}
                  className="text-xs text-primary hover:underline"
                >
                  Reveal
                </button>
              )}{" "}
              <Badge tone="warning">{d.status}</Badge>
              {d.file && (
                <>
                  {" · "}
                  <FileLink fileId={d.file.id} mimeType={d.file.mimeType} fileName={d.file.originalName} className="text-primary hover:underline">
                    {d.file.originalName}
                  </FileLink>
                </>
              )}
            </li>
          ))}
        </ul>
      </Card>
    </div>
  );
}
