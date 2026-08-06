import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { Card } from "../../components/ui/Card";
import { getTenantBranding, updateTenantBranding } from "../../lib/api/administration";
import { fileDownloadUrl, uploadFile } from "../../lib/api/files";
import { ApiError } from "../../lib/api/http";

/** Platform-level app-shell theming (logo/favicon/primary color) — distinct from a Company's own letterhead branding. */
export function TenantBrandingPanel() {
  const queryClient = useQueryClient();
  const branding = useQuery({ queryKey: ["tenant-branding"], queryFn: getTenantBranding });

  const [logoFile, setLogoFile] = useState<File | null>(null);
  const [primaryColor, setPrimaryColor] = useState("");

  const invalidate = () => queryClient.invalidateQueries({ queryKey: ["tenant-branding"] });

  const resolvedColor = primaryColor || branding.data?.primaryColor || "#4f46e5";
  const saveColor = useMutation({
    mutationFn: () => updateTenantBranding({ primaryColor: resolvedColor }),
    onSuccess: invalidate,
  });

  const uploadLogo = useMutation({
    mutationFn: async () => {
      if (!logoFile) return;
      const stored = await uploadFile(logoFile);
      return updateTenantBranding({ logoFileId: stored.id });
    },
    onSuccess: () => {
      setLogoFile(null);
      invalidate();
    },
  });

  const errorMessage = [saveColor, uploadLogo].map((m) => m.error).find((e) => e instanceof ApiError)?.message;

  return (
    <Card title="Tenant Branding">
      {errorMessage && <p className="mb-2 rounded-lg bg-negative-soft px-3 py-2 text-negative">{errorMessage}</p>}
      <p className="mb-4 text-xs text-ink-faint">
        App-shell theming — logo and primary color shown across the whole workspace, independent of any single Company's own branding.
      </p>

      <div className="mb-4 flex items-center gap-4 border-b border-border pb-4">
        {branding.data?.logoFile && (
          <img
            src={fileDownloadUrl(branding.data.logoFile.id)}
            alt="Current logo"
            className="h-10 w-10 rounded object-contain"
          />
        )}
        <input
          type="file"
          accept="image/*"
          onChange={(e) => setLogoFile(e.target.files?.[0] ?? null)}
          className="text-sm"
        />
        <button
          onClick={() => uploadLogo.mutate()}
          disabled={!logoFile || uploadLogo.isPending}
          className="rounded-lg bg-primary px-3 py-1.5 text-xs font-semibold text-white hover:bg-primary-hover disabled:opacity-60"
        >
          Upload Logo
        </button>
      </div>

      <form
        className="flex flex-wrap items-end gap-2"
        onSubmit={(e) => {
          e.preventDefault();
          saveColor.mutate();
        }}
      >
        <label className="flex flex-col text-xs text-ink-faint">
          Primary Color
          <input
            type="color"
            value={resolvedColor}
            onChange={(e) => setPrimaryColor(e.target.value)}
            className="h-9 w-16 rounded border border-border"
          />
        </label>
        <button type="submit" className="rounded-lg bg-primary px-3 py-2 text-xs font-semibold text-white hover:bg-primary-hover">
          Save Color
        </button>
        {branding.data?.primaryColor && <span className="text-xs text-ink-faint">Current: {branding.data.primaryColor}</span>}
      </form>
    </Card>
  );
}
