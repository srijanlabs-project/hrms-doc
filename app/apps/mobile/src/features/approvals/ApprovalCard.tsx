import { AlertTriangle, Check, X } from "lucide-react";
import { relativeTime } from "@/lib/format";
import { Avatar, Badge, Button, Card, Notice, StatusBadge } from "@/ui/kit";
import type { ApprovalItem } from "./approvals-model";
import type { Decision } from "./DecisionSheet";

export function ApprovalCard({ item, onDecide }: { item: ApprovalItem; onDecide: (decision: Decision) => void }) {
  return (
    <Card>
      <div className="flex items-center gap-3">
        <Avatar name={item.requesterName} size={40} />
        <div className="min-w-0 flex-1">
          <p className="truncate text-[15px] font-semibold leading-tight">{item.requesterName}</p>
          <p className="truncate text-[12px] text-muted">{item.requesterCode}</p>
        </div>
        <div className="flex shrink-0 flex-col items-end gap-1">
          <StatusBadge status="Pending" />
          <span className="text-[11px] text-muted">{relativeTime(item.submittedAt)}</span>
        </div>
      </div>

      <div className="mt-3 flex items-start justify-between gap-3">
        <p className="text-[16px] font-semibold leading-snug">{item.title}</p>
        {item.highlight && <p className="shrink-0 text-[16px] font-bold text-brand-800">{item.highlight}</p>}
      </div>
      {item.details.filter(Boolean).map((d) => (
        <p key={d} className="mt-0.5 text-[13px] text-ink/70">
          {d}
        </p>
      ))}
      {item.tags.length > 0 && (
        <div className="mt-2 flex flex-wrap gap-1.5">
          {item.tags.map((t) => (
            <Badge key={t.label} tone={t.tone}>
              {t.label}
            </Badge>
          ))}
        </div>
      )}
      {item.note && <p className="mt-2.5 rounded-xl bg-brand-50/80 px-3 py-2 text-[13px] italic leading-snug text-ink/80">“{item.note}”</p>}
      {item.alert && (
        <div className="mt-2.5">
          <Notice tone="amber" icon={<AlertTriangle size={16} />}>
            {item.alert}
          </Notice>
        </div>
      )}

      <div className="mt-4 grid grid-cols-2 gap-3">
        <Button variant="outline" onClick={() => onDecide("reject")}>
          <X size={18} />
          Reject
        </Button>
        <Button onClick={() => onDecide("approve")}>
          <Check size={18} />
          Approve
        </Button>
      </div>
    </Card>
  );
}
