import { useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { Download, FileBadge } from "lucide-react";
import { apiGet, apiPost } from "@/lib/api/client";
import { openStoredFile } from "@/features/support/upload";
import { Async, errMsg, useGet } from "@/features/workplace/shared";
import { Button, Card, EmptyState, Notice, Screen, SectionTitle, useToast } from "@/ui/kit";

interface Year { financialYear: string; months: number }
interface Generated { id: string; fileId: string }

/** Annual tax documents: a Form 16 for every financial year in which the employee has approved payroll. */
export function TaxDocumentsScreen() {
  const toast = useToast();
  const qc = useQueryClient();
  const [busy, setBusy] = useState<string | null>(null);
  const years = useGet<Year[]>(["tax-documents", "years"], () => apiGet<Year[]>("/payroll/form16/my"));

  const download = async (fy: string) => {
    setBusy(fy);
    try {
      const doc = await apiPost<Generated>("/payroll/form16/my", { financialYear: fy });
      await openStoredFile(doc.fileId, `Form 16 ${fy}`, `Form16-${fy}.txt`);
      void qc.invalidateQueries({ queryKey: ["letters"] });
    } catch (e) {
      toast.error(errMsg(e));
    } finally {
      setBusy(null);
    }
  };

  return (
    <Screen title="Form 16 & tax documents" back>
      <Notice>Form 16 is generated from your approved payroll for the financial year. It's an estimate prepared by the system, not a statutory filing.</Notice>
      <SectionTitle>Available years</SectionTitle>
      <Async<Year[]>
        query={years}
        isEmpty={(d) => d.length === 0}
        empty={<Card><EmptyState icon={<FileBadge size={26} />} title="Nothing to download yet" hint="Once payroll is approved for a financial year, its Form 16 appears here." /></Card>}
      >
        {(rows) => (
          <div className="space-y-3">
            {rows.map((y) => (
              <Card key={y.financialYear}>
                <div className="flex items-center gap-3">
                  <span className="grid h-11 w-11 place-items-center rounded-2xl bg-brand-100/80 text-brand-700"><FileBadge size={22} /></span>
                  <div className="min-w-0 flex-1">
                    <p className="text-[15px] font-semibold">Form 16 · FY {y.financialYear}</p>
                    <p className="text-[12px] text-muted">{y.months} month{y.months === 1 ? "" : "s"} of payroll</p>
                  </div>
                  <Button size="sm" variant="secondary" loading={busy === y.financialYear} disabled={busy !== null} onClick={() => void download(y.financialYear)} aria-label={`Download Form 16 for ${y.financialYear}`}>
                    <Download size={15} /> Get
                  </Button>
                </div>
              </Card>
            ))}
          </div>
        )}
      </Async>
    </Screen>
  );
}
