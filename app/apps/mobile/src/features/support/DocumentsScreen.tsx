import { useEffect, useMemo, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { FileText, FolderOpen, Library, Plus, Search, Upload } from "lucide-react";
import { useSearchParams } from "react-router-dom";
import { apiGet } from "@/lib/api/client";
import { useAuth } from "@/lib/auth/AuthContext";
import { fmtDate } from "@/lib/format";
import { Badge, Button, EmptyState, ErrorState, ListCard, ListRow, LoadingList, Screen, Segmented, SectionTitle } from "@/ui/kit";
import { Chips, SearchField, asArray, errorText } from "./support-kit";
import { storeKey, usePersisted } from "./local-store";
import { purgeCachedDocs } from "./deliverFile";
import { docTypeLabel, latestVersion, reviewLabel, reviewTone, type Career, type CompanyDoc, type EmployeeDoc, type SignedMap } from "./documents-model";
import { CAREER_KEY, CompanyDocSheet, EmployeeDocSheet, UploadDocSheet } from "./DocumentSheets";

/**
 * Tabs: Company library | My documents.
 * There is deliberately NO "Letters" tab. GET /people/employees/:id/generated-documents has no self-or-HR check,
 * so any signed-in employee could list anyone's offer letters. Until the API enforces access, the app doesn't surface it.
 */
type Tab = "library" | "mine";

export function DocumentsScreen() {
  const { me } = useAuth();
  const employeeId = me?.employee.id;
  const [params, setParams] = useSearchParams();
  const tab: Tab = params.get("tab") === "mine" ? "mine" : "library";
  const setTab = (t: Tab) => setParams(t === "mine" ? { tab: "mine" } : {}, { replace: true });

  const [search, setSearch] = useState("");
  const [category, setCategory] = useState<"all" | string>("all");
  const [companyDoc, setCompanyDoc] = useState<CompanyDoc | null>(null);
  const [empDoc, setEmpDoc] = useState<EmployeeDoc | null>(null);
  const [uploadOpen, setUploadOpen] = useState(false);
  const signed = usePersisted<SignedMap>(storeKey(employeeId, "docSignatures"), {});

  useEffect(() => {
    void purgeCachedDocs();
  }, []);

  // GET /documents is HR-only; employees get their published set from /documents/mine.
  const library = useQuery({ queryKey: ["support", "documents"], queryFn: () => apiGet<CompanyDoc[]>("/documents/mine"), refetchOnMount: "always" });
  const career = useQuery({
    queryKey: CAREER_KEY(employeeId),
    queryFn: () => apiGet<Career>(`/people/employees/${employeeId}/career`),
    enabled: !!employeeId && tab === "mine",
    refetchOnMount: "always",
  });

  const published = useMemo(() => asArray(library.data).filter((d) => d.status === "Published"), [library.data]);
  const companyWide = useMemo(() => published.filter((d) => d.employeeId === null), [published]);
  const sharedWithMe = useMemo(() => published.filter((d) => d.employeeId !== null), [published]);
  const categories = useMemo(() => [...new Set(companyWide.map((d) => d.category))].sort(), [companyWide]);

  const shownLibrary = useMemo(() => {
    const term = search.trim().toLowerCase();
    return companyWide.filter((d) => (category === "all" || d.category === category) && (!term || d.title.toLowerCase().includes(term))).sort((a, b) => a.title.localeCompare(b.title));
  }, [companyWide, search, category]);

  const myDocs = useMemo(() => [...asArray(career.data?.documents)].sort((a, b) => b.createdAt.localeCompare(a.createdAt)), [career.data]);

  const docRow = (d: CompanyDoc) => {
    const v = latestVersion(d);
    return <ListRow key={d.id} icon={<FileText size={18} />} title={d.title} subtitle={`${d.category}${v ? ` · v${v.versionNumber}` : ""} · ${fmtDate(d.publishedAt ?? d.createdAt, { day: "numeric", month: "short", year: "numeric" })}`} onClick={() => setCompanyDoc(d)} />;
  };

  return (
    <Screen title="My documents" back>
      <Segmented<Tab>
        value={tab}
        onChange={setTab}
        options={[
          { value: "library", label: "Company library" },
          { value: "mine", label: "My documents" },
        ]}
      />

      {tab === "library" ? (
        <>
          <SearchField value={search} onChange={setSearch} placeholder="Search company documents" />
          {categories.length > 1 && <Chips value={category} onChange={setCategory} options={[{ value: "all", label: "All" }, ...categories.map((c) => ({ value: c, label: c }))]} />}
          {library.isLoading ? (
            <LoadingList rows={5} />
          ) : library.isError ? (
            <ErrorState message={errorText(library.error)} onRetry={() => void library.refetch()} />
          ) : shownLibrary.length === 0 ? (
            <EmptyState icon={search || category !== "all" ? <Search size={26} /> : <Library size={26} />} title={search || category !== "all" ? "No matching documents" : "Nothing in the library yet"} hint={search || category !== "all" ? "Try a different word or category." : "Handbooks, forms and other company documents will appear here once HR publishes them."} />
          ) : (
            <ListCard>{shownLibrary.map(docRow)}</ListCard>
          )}
        </>
      ) : (
        <>
          <Button block onClick={() => setUploadOpen(true)}><Plus size={18} /> Upload a document</Button>

          {sharedWithMe.length > 0 && (
            <>
              <SectionTitle>Shared with you by HR</SectionTitle>
              <ListCard>{sharedWithMe.map(docRow)}</ListCard>
            </>
          )}

          <SectionTitle>Your documents</SectionTitle>
          {career.isLoading || (!!employeeId && !signed.ready) ? (
            <LoadingList rows={3} />
          ) : career.isError ? (
            <ErrorState message={errorText(career.error)} onRetry={() => void career.refetch()} />
          ) : myDocs.length === 0 ? (
            <EmptyState icon={<FolderOpen size={26} />} title="No documents on file" hint="Upload certificates, ID proofs and other records. HR will review and verify them." action={<Button variant="secondary" size="sm" onClick={() => setUploadOpen(true)}><Upload size={16} /> Upload one</Button>} />
          ) : (
            <ListCard>
              {myDocs.map((d) => (
                <ListRow
                  key={d.id}
                  icon={<FileText size={18} />}
                  title={d.title}
                  subtitle={`${docTypeLabel(d.documentType)} · ${fmtDate(d.createdAt, { day: "numeric", month: "short", year: "numeric" })}`}
                  meta={
                    <div className="flex flex-col items-end gap-1">
                      <Badge tone={reviewTone(d.status)}>{reviewLabel(d.status)}</Badge>
                      {signed.value[d.id] && <span className="text-[11px] font-medium text-brand-700">Signed ✓</span>}
                    </div>
                  }
                  onClick={() => setEmpDoc(d)}
                />
              ))}
            </ListCard>
          )}
        </>
      )}

      <CompanyDocSheet doc={companyDoc} onClose={() => setCompanyDoc(null)} />
      <EmployeeDocSheet doc={empDoc} signed={empDoc ? signed.value[empDoc.id] : undefined} onClose={() => setEmpDoc(null)} onSigned={(id, s) => signed.update((m) => ({ ...m, [id]: s }))} />
      <UploadDocSheet open={uploadOpen} onClose={() => setUploadOpen(false)} />
    </Screen>
  );
}
