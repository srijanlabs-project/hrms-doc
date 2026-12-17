import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Trash2 } from "lucide-react";
import { useState } from "react";
import { ConfirmBody, DangerButton, ErrorBanner, SecondaryButton } from "../../../components/FormBits";
import { Card } from "../../../components/ui/Card";
import { Modal } from "../../../components/ui/Modal";
import {
  addMasterDataOption,
  deleteMasterDataSet,
  getMasterDataSet,
  removeMasterDataOption,
  updateMasterDataOption,
  type MasterDataOption,
  type MasterDataSetDetail as SetDetail,
} from "../../../lib/api/master-data";

/** One set: its values (inline label/order edit, add, remove) with rename and delete of the whole set. */
export function MasterDataSetDetail({ setKey, onRename, onDeleted }: { setKey: string; onRename: () => void; onDeleted: () => void }) {
  const queryClient = useQueryClient();
  const detail = useQuery({ queryKey: ["master-data-set", setKey], queryFn: () => getMasterDataSet(setKey) });
  const [confirmDelete, setConfirmDelete] = useState(false);
  const refresh = () => void queryClient.invalidateQueries({ queryKey: ["master-data-set", setKey] });
  const del = useMutation({
    mutationFn: (id: string) => deleteMasterDataSet(id),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ["master-data-sets"] });
      onDeleted();
    },
  });

  if (detail.isLoading) return <Card><p className="text-ink-faint">Loading values…</p></Card>;
  if (detail.isError || !detail.data) return <Card><ErrorBanner error={detail.error} fallback="Could not load this set." /></Card>;
  const set = detail.data;

  return (
    <div className="min-w-0 space-y-4">
      <Card
        title={set.label}
        action={
          <div className="flex gap-2">
            <SecondaryButton onClick={onRename}>Rename</SecondaryButton>
            <DangerButton onClick={() => setConfirmDelete(true)}>Delete set</DangerButton>
          </div>
        }
      >
        <p className="font-mono text-xs text-ink-faint">{set.key}</p>
        <p className="mt-1 text-ink-muted">{set.options.length} value(s)</p>
      </Card>

      <OptionsTable set={set} onChanged={refresh} />
      <AddOptionForm set={set} onAdded={refresh} />

      {confirmDelete && (
        <Modal title="Delete set" onClose={() => setConfirmDelete(false)}>
          <ConfirmBody
            confirmLabel="Delete set"
            busy={del.isPending}
            error={del.error}
            onCancel={() => setConfirmDelete(false)}
            onConfirm={() => del.mutate(set.id)}
            message={
              <>
                Delete <strong>{set.label}</strong> and its {set.options.length} value(s)? Anything that references the key{" "}
                <span className="font-mono">{set.key}</span> will stop finding it. This cannot be undone.
              </>
            }
          />
        </Modal>
      )}
    </div>
  );
}

function OptionsTable({ set, onChanged }: { set: SetDetail; onChanged: () => void }) {
  const remove = useMutation({ mutationFn: (optionId: string) => removeMasterDataOption(set.id, optionId), onSuccess: onChanged });
  return (
    <Card title="Values">
      <ErrorBanner error={remove.error} />
      {set.options.length === 0 && <p className="text-ink-faint">No values yet. Add the first one below.</p>}
      {set.options.length > 0 && (
        <div className="overflow-x-auto">
          <table className="w-full text-left">
            <thead className="border-b border-border text-xs uppercase text-ink-faint">
              <tr>
                <th className="px-3 py-2 font-medium">Order</th>
                <th className="px-3 py-2 font-medium">Code</th>
                <th className="px-3 py-2 font-medium">Label</th>
                <th className="px-3 py-2" />
              </tr>
            </thead>
            <tbody>
              {set.options.map((o) => (
                <OptionRow key={`${o.id}-${o.label}-${o.sortOrder}`} setId={set.id} option={o} onChanged={onChanged} onRemove={() => remove.mutate(o.id)} removing={remove.isPending} />
              ))}
            </tbody>
          </table>
        </div>
      )}
    </Card>
  );
}

function OptionRow({
  setId,
  option,
  onChanged,
  onRemove,
  removing,
}: {
  setId: string;
  option: MasterDataOption;
  onChanged: () => void;
  onRemove: () => void;
  removing: boolean;
}) {
  const [label, setLabel] = useState(option.label);
  const [order, setOrder] = useState(String(option.sortOrder));
  const update = useMutation({
    mutationFn: (input: { label?: string; sortOrder?: number }) => updateMasterDataOption(setId, option.id, input),
    onSuccess: onChanged,
  });
  const orderNumber = Number(order);
  const orderValid = order.trim() !== "" && Number.isInteger(orderNumber) && orderNumber >= 0;

  return (
    <tr className="border-b border-border last:border-0">
      <td className="w-24 px-3 py-2">
        <input
          aria-label={`Order for ${option.value}`}
          inputMode="numeric"
          value={order}
          className={`input !py-1 ${orderValid ? "" : "!border-negative"}`}
          onChange={(e) => setOrder(e.target.value)}
          onBlur={() => {
            if (orderValid && orderNumber !== option.sortOrder) update.mutate({ sortOrder: orderNumber });
            else if (!orderValid) setOrder(String(option.sortOrder));
          }}
        />
      </td>
      <td className="px-3 py-2 font-mono text-xs">{option.value}</td>
      <td className="px-3 py-2">
        <input
          aria-label={`Label for ${option.value}`}
          maxLength={120}
          value={label}
          className="input !py-1"
          onChange={(e) => setLabel(e.target.value)}
          onBlur={() => {
            if (label.trim() && label.trim() !== option.label) update.mutate({ label: label.trim() });
            else setLabel(option.label);
          }}
        />
        {update.error && <ErrorBanner error={update.error} />}
      </td>
      <td className="px-3 py-2 text-right">
        <button type="button" aria-label={`Remove ${option.value}`} disabled={removing} onClick={onRemove} className="rounded-lg border border-border p-1.5 text-negative hover:bg-negative-soft disabled:opacity-40">
          <Trash2 className="h-4 w-4" />
        </button>
      </td>
    </tr>
  );
}

function AddOptionForm({ set, onAdded }: { set: SetDetail; onAdded: () => void }) {
  const [value, setValue] = useState("");
  const [label, setLabel] = useState("");
  const [labelTouched, setLabelTouched] = useState(false);
  const nextOrder = set.options.reduce((max, o) => Math.max(max, o.sortOrder), -1) + 1;
  const add = useMutation({
    mutationFn: () => addMasterDataOption(set.id, { value: value.trim(), label: label.trim(), sortOrder: nextOrder }),
    onSuccess: () => {
      setValue("");
      setLabel("");
      setLabelTouched(false);
      onAdded();
    },
  });
  const duplicate = set.options.some((o) => o.value === value.trim());

  return (
    <Card title="Add a value">
      <form
        className="grid gap-3 sm:grid-cols-[1fr_1fr_auto] sm:items-end"
        onSubmit={(e) => {
          e.preventDefault();
          add.mutate();
        }}
      >
        <label className="block">
          <span className="mb-1 block text-xs font-medium text-ink-muted">Code</span>
          <input
            required
            maxLength={120}
            value={value}
            onChange={(e) => {
              setValue(e.target.value);
              if (!labelTouched) setLabel(e.target.value);
            }}
            placeholder="O_POS"
            className="input font-mono"
          />
        </label>
        <label className="block">
          <span className="mb-1 block text-xs font-medium text-ink-muted">Label</span>
          <input
            required
            maxLength={120}
            value={label}
            onChange={(e) => {
              setLabel(e.target.value);
              setLabelTouched(true);
            }}
            placeholder="O positive"
            className="input"
          />
        </label>
        <button
          type="submit"
          disabled={!value.trim() || !label.trim() || duplicate || add.isPending}
          className="rounded-lg bg-primary px-4 py-2 font-semibold text-white hover:bg-primary-hover disabled:opacity-60"
        >
          {add.isPending ? "Adding…" : "Add"}
        </button>
      </form>
      {duplicate && <p className="mt-2 text-xs text-negative">This set already has a value with that code.</p>}
      <div className="mt-2">
        <ErrorBanner error={add.error} />
      </div>
    </Card>
  );
}
