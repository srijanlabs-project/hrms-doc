import { useQuery } from "@tanstack/react-query";
import { Building2, Loader2, Megaphone, Search, User } from "lucide-react";
import type { LucideIcon } from "lucide-react";
import { useEffect, useId, useMemo, useRef, useState } from "react";
import { useNavigate } from "react-router-dom";
import { globalSearch, type SearchResult, type SearchResultType } from "../../lib/api/search";

const MIN_CHARS = 2;
const DEBOUNCE_MS = 250;

const GROUPS: { type: SearchResultType; label: string; icon: LucideIcon; href: (r: SearchResult) => string }[] = [
  { type: "Employee", label: "People", icon: User, href: (r) => `/people/employees/${r.id}` },
  { type: "Department", label: "Departments", icon: Building2, href: () => "/organization" },
  { type: "Announcement", label: "Announcements", icon: Megaphone, href: () => "/communications" },
];

const isMac = typeof navigator !== "undefined" && /Mac|iPhone|iPad/i.test(navigator.platform);

/** Top-bar search: debounced, grouped results, full keyboard support (Ctrl/⌘+K to focus, ↑/↓, Enter, Esc). The server enforces tenant scoping and permissions. */
export function GlobalSearch() {
  const navigate = useNavigate();
  const inputRef = useRef<HTMLInputElement>(null);
  const rootRef = useRef<HTMLDivElement>(null);
  const listId = useId();
  const [text, setText] = useState("");
  const [debounced, setDebounced] = useState("");
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(0);

  useEffect(() => {
    const t = window.setTimeout(() => setDebounced(text.trim()), DEBOUNCE_MS);
    return () => window.clearTimeout(t);
  }, [text]);

  // Ctrl/⌘+K focuses the box from anywhere.
  useEffect(() => {
    function onKey(e: KeyboardEvent) {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        inputRef.current?.focus();
        inputRef.current?.select();
        setOpen(true);
      }
    }
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  // Close when clicking outside.
  useEffect(() => {
    function onDown(e: MouseEvent) {
      if (rootRef.current && !rootRef.current.contains(e.target as Node)) setOpen(false);
    }
    document.addEventListener("mousedown", onDown);
    return () => document.removeEventListener("mousedown", onDown);
  }, []);

  const enabled = debounced.length >= MIN_CHARS;
  const query = useQuery({
    queryKey: ["global-search", debounced],
    queryFn: ({ signal }) => globalSearch(debounced, signal),
    enabled,
    staleTime: 30_000,
    retry: false,
  });

  const grouped = useMemo(
    () =>
      GROUPS.map((g) => ({ ...g, items: (query.data ?? []).filter((r) => r.type === g.type) })).filter((g) => g.items.length > 0),
    [query.data],
  );
  const flat = useMemo(() => grouped.flatMap((g) => g.items.map((item) => ({ item, href: g.href(item) }))), [grouped]);

  useEffect(() => setActive(0), [query.data, debounced]);

  function go(href: string) {
    setOpen(false);
    setText("");
    setDebounced("");
    inputRef.current?.blur();
    navigate(href);
  }

  function onKeyDown(e: React.KeyboardEvent<HTMLInputElement>) {
    if (e.key === "Escape") {
      setOpen(false);
      inputRef.current?.blur();
    } else if (e.key === "ArrowDown" && flat.length) {
      e.preventDefault();
      setOpen(true);
      setActive((i) => (i + 1) % flat.length);
    } else if (e.key === "ArrowUp" && flat.length) {
      e.preventDefault();
      setActive((i) => (i - 1 + flat.length) % flat.length);
    } else if (e.key === "Enter" && open && flat[active]) {
      e.preventDefault();
      go(flat[active].href);
    }
  }

  const typing = text.trim().length >= MIN_CHARS;
  const pending = typing && (debounced !== text.trim() || query.isFetching);
  const showPanel = open && text.trim().length > 0;
  let flatIndex = -1;

  return (
    <div ref={rootRef} className="relative mx-auto w-full min-w-0 max-w-xl flex-1">
      <div className="flex items-center gap-2 rounded-lg border border-border bg-canvas px-3 py-2 focus-within:border-primary">
        <Search className="h-4 w-4 shrink-0 text-ink-faint" />
        <input
          ref={inputRef}
          type="search"
          role="combobox"
          aria-expanded={showPanel}
          aria-controls={listId}
          aria-autocomplete="list"
          aria-activedescendant={flat[active] ? `${listId}-${active}` : undefined}
          aria-label="Search"
          autoComplete="off"
          value={text}
          onChange={(e) => {
            setText(e.target.value);
            setOpen(true);
          }}
          onFocus={() => setOpen(true)}
          onKeyDown={onKeyDown}
          placeholder="Search people, departments, announcements…"
          className="w-full min-w-0 bg-transparent outline-none placeholder:text-ink-faint"
        />
        {pending ? (
          <Loader2 className="h-4 w-4 shrink-0 animate-spin text-ink-faint" aria-label="Searching" />
        ) : (
          <kbd className="hidden shrink-0 rounded border border-border bg-surface px-1.5 py-0.5 text-[10px] font-semibold text-ink-faint sm:block">
            {isMac ? "⌘K" : "Ctrl K"}
          </kbd>
        )}
      </div>

      {showPanel && (
        <div
          id={listId}
          role="listbox"
          className="absolute left-0 right-0 top-full z-30 mt-1 max-h-96 overflow-y-auto rounded-(--radius-card) border border-border bg-surface p-2 shadow-(--shadow-raised)"
        >
          {!typing && <p className="px-3 py-2 text-ink-faint">Type at least {MIN_CHARS} characters to search.</p>}
          {typing && query.isError && (
            <p className="px-3 py-2 text-negative">{query.error instanceof Error ? query.error.message : "Search failed."} Try again.</p>
          )}
          {typing && !query.isError && !pending && flat.length === 0 && <p className="px-3 py-2 text-ink-faint">No results for “{debounced}”.</p>}
          {typing && !query.isError && pending && flat.length === 0 && <p className="px-3 py-2 text-ink-faint">Searching…</p>}
          {grouped.map((g) => (
            <div key={g.type} className="mb-1" role="group" aria-label={g.label}>
              <div className="px-3 py-1 text-[11px] font-semibold uppercase tracking-wide text-ink-faint">{g.label}</div>
              {g.items.map((item) => {
                flatIndex += 1;
                const index = flatIndex;
                const isActive = index === active;
                return (
                  <button
                    key={`${item.type}-${item.id}`}
                    id={`${listId}-${index}`}
                    type="button"
                    role="option"
                    aria-selected={isActive}
                    onMouseEnter={() => setActive(index)}
                    onClick={() => go(g.href(item))}
                    className={`flex w-full items-start gap-3 rounded-lg px-3 py-2 text-left ${isActive ? "bg-primary-soft" : ""}`}
                  >
                    <g.icon className="mt-0.5 h-4 w-4 shrink-0 text-primary" />
                    <span className="min-w-0">
                      <span className="block truncate font-medium">{item.label}</span>
                      <span className="block truncate text-xs text-ink-muted">{item.snippet}</span>
                    </span>
                  </button>
                );
              })}
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
