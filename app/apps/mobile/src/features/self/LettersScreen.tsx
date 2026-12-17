import { useState } from "react";
import { FileText } from "lucide-react";
import { apiGet } from "@/lib/api/client";
import { useAuth } from "@/lib/auth/AuthContext";
import { fmtDate } from "@/lib/format";
import { openStoredFile } from "@/features/support/upload";
import { Async, errMsg, useGet } from "@/features/workplace/shared";
import { Card, EmptyState, ListCard, ListRow, Notice, Screen, Spinner, useToast } from "@/ui/kit";

interface GeneratedDoc {
  id: string;
  createdAt: string;
  template: { name: string; category: string | null };
  file: { id: string; originalName: string; mimeType: string };
}

/** The signed-in employee's own generated letters (offer, confirmation, Form 16…). The server allows self-or-HR only. */
export function LettersScreen() {
  const { me } = useAuth();
  const toast = useToast();
  const [opening, setOpening] = useState<string | null>(null);
  const employeeId = me?.employee.id;
  const docs = useGet<GeneratedDoc[]>(["letters", employeeId], () => apiGet<GeneratedDoc[]>(`/people/employees/${employeeId}/generated-documents`), { enabled: !!employeeId });

  const open = async (d: GeneratedDoc) => {
    setOpening(d.id);
    try {
      await openStoredFile(d.file.id, d.template.name, d.file.originalName);
    } catch (e) {
      toast.error(errMsg(e));
    } finally {
      setOpening(null);
    }
  };

  return (
    <Screen title="Letters" back>
      <Notice>Letters HR has generated for you. Only you and HR can see these.</Notice>
      <Async<GeneratedDoc[]>
        query={docs}
        isEmpty={(d) => d.length === 0}
        empty={<Card><EmptyState icon={<FileText size={26} />} title="No letters yet" hint="Offer, confirmation and other letters HR issues will appear here for download." /></Card>}
      >
        {(rows) => (
          <ListCard>
            {rows.map((d) => (
              <ListRow
                key={d.id}
                icon={opening === d.id ? <Spinner className="h-5 w-5" /> : <FileText size={18} />}
                title={d.template.name}
                subtitle={`${d.template.category ? `${d.template.category} · ` : ""}${fmtDate(d.createdAt)}`}
                onClick={() => void open(d)}
              />
            ))}
          </ListCard>
        )}
      </Async>
    </Screen>
  );
}
