import { useRef } from "react";

/**
 * "All upload across application should have a downloadable xlsx template
 * and xlsx upload" gap closure — shared across every bulk-import panel.
 * Holds no upload state itself; the parent owns what happens with the
 * selected File.
 */
export function ExcelUploadField({
  templateUrl,
  selectedFileName,
  onFileSelected,
  disabled,
  hint = "Fill in the downloaded template, then upload it here.",
}: {
  templateUrl: string;
  selectedFileName?: string;
  onFileSelected: (file: File) => void;
  disabled?: boolean;
  hint?: string;
}) {
  const inputRef = useRef<HTMLInputElement>(null);

  return (
    <div className="flex flex-wrap items-center gap-3">
      <a
        href={templateUrl}
        download
        className="rounded-lg border border-border px-3 py-2 text-xs font-semibold hover:bg-surface-hover"
      >
        Download Template (.xlsx)
      </a>
      <label className="inline-flex cursor-pointer items-center gap-2 rounded-lg border border-dashed border-border px-3 py-2 text-xs hover:bg-surface-hover">
        <input
          ref={inputRef}
          type="file"
          accept=".xlsx"
          disabled={disabled}
          className="hidden"
          onChange={(e) => {
            const file = e.target.files?.[0];
            if (file) onFileSelected(file);
            // Clear so re-selecting the same filename re-fires onChange.
            e.target.value = "";
          }}
        />
        <span>{selectedFileName ? `Selected: ${selectedFileName}` : "Choose .xlsx file…"}</span>
      </label>
      {hint && <p className="w-full text-xs text-ink-faint">{hint}</p>}
    </div>
  );
}
