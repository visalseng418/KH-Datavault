import { useState, useEffect, useRef } from "react";
import { X, Search, ChevronRight, AlertCircle } from "lucide-react";
import { datasetsApi } from "@/api/datasets";
import { darkToast } from "@/components/ui/dark-toast";

const MAX_TAGS = 5;

const TAG_CATEGORIES = [
  {
    name: "Data Type",
    tags: [
      "census",
      "survey",
      "geospatial",
      "time-series",
      "financial",
      "administrative",
      "satellite",
    ],
  },
  {
    name: "Subject",
    tags: [
      "population",
      "health",
      "education",
      "agriculture",
      "economy",
      "environment",
      "tourism",
      "finance",
      "transport",
      "energy",
      "housing",
      "government",
      "culture",
      "sport",
    ],
  },
  {
    name: "Geography And Places",
    tags: [
      "cambodia",
      "phnom-penh",
      "siem-reap",
      "battambang",
      "kampot",
      "kandal",
      "kampong-cham",
      "ratanakiri",
      "mondulkiri",
    ],
  },
  {
    name: "Audience",
    tags: [
      "researchers",
      "students",
      "journalists",
      "developers",
      "policymakers",
    ],
  },
  {
    name: "Technique",
    tags: [
      "machine-learning",
      "nlp",
      "computer-vision",
      "statistics",
      "visualization",
      "deep-learning",
    ],
  },
  {
    name: "Language",
    tags: ["khmer", "english", "french", "chinese"],
  },
];


function normalizeTagSearch(input: string): string {
  return input
    .toLowerCase()
    .trim()
    .replace(/[\s_]+/g, "-")
    .replace(/[^a-z0-9-]/g, "");
}

interface TagDrawerProps {
  open: boolean;
  onClose: () => void;
  value: string[];
  onChange: (tags: string[]) => void;
  datasetId?: string;
}

export function TagDrawer({
  open,
  onClose,
  value,
  onChange,
  datasetId,
}: TagDrawerProps) {
  const [draft, setDraft] = useState<string[]>([]);
  const [search, setSearch] = useState("");
  const [activeCategory, setActiveCategory] = useState<string>('Popular');
  const [popularTags, setPopularTags] = useState<
    { tag: string; count: number }[]
  >([]);
  const [isSaving, setIsSaving] = useState(false);
  const searchRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (open) {
      document.body.style.overflow = 'hidden';
      setDraft([...value]);
      setSearch("");
      setActiveCategory('Popular');
      datasetsApi
        .popularTags()
        .then(({ tags }) => setPopularTags(tags))
        .catch(() => {});
      setTimeout(() => searchRef.current?.focus(), 50);
    } else {
      document.body.style.overflow = '';
    }
    return () => { document.body.style.overflow = ''; };
  }, [open]); // eslint-disable-line react-hooks/exhaustive-deps

  const removeTag = (tag: string) =>
    setDraft((prev) => prev.filter((t) => t !== tag));

  const toggleTag = (tag: string) => {
    setDraft((prev) => {
      if (prev.includes(tag)) return prev.filter((t) => t !== tag);
      if (prev.length >= MAX_TAGS) return prev;
      return [...prev, tag];
    });
  };

  const handleApply = async () => {
    if (overLimit || isSaving) return;
    if (datasetId) {
      setIsSaving(true);
      try {
        await datasetsApi.update(datasetId, { tags: draft });
        onChange(draft);
        onClose();
        darkToast("Tags updated");
      } catch {
        darkToast("Failed to update tags");
      } finally {
        setIsSaving(false);
      }
    } else {
      onChange(draft);
      onClose();
    }
  };

  const q = search.trim().toLowerCase(); // raw query — display only
  const nq = normalizeTagSearch(search); // normalized — used for all matching
  const atMax = draft.length >= MAX_TAGS;
  const overLimit = draft.length > MAX_TAGS;
  const overBy = draft.length - MAX_TAGS;

  const allKnownTags = new Set([
    ...TAG_CATEGORIES.flatMap((c) => c.tags),
    ...popularTags.map((p) => p.tag),
  ]);

  const isValidNewTag = nq.length > 0 && /[a-z0-9]/.test(nq) && /^[a-z0-9-]+$/.test(nq) && !allKnownTags.has(nq);
  const showAddNew = isValidNewTag && !draft.includes(nq);
  const showAlreadyAdded = isValidNewTag && draft.includes(nq);

  const filteredCategories = nq
    ? TAG_CATEGORIES.filter((c) => c.tags.some((t) => normalizeTagSearch(t).includes(nq)))
    : TAG_CATEGORIES;

  const rightPanelTags = nq
    ? TAG_CATEGORIES.flatMap((c) => c.tags).filter((t) => normalizeTagSearch(t).includes(nq))
    : activeCategory === 'Popular'
      ? popularTags.map((p) => p.tag)
      : (TAG_CATEGORIES.find((c) => c.name === activeCategory)?.tags ?? []);

  const popularFiltered = nq
    ? popularTags.filter(
        (p) =>
          normalizeTagSearch(p.tag).includes(nq) &&
          !TAG_CATEGORIES.flatMap((c) => c.tags).includes(p.tag),
      )
    : [];

  const rightPanelAll = [
    ...new Set([...rightPanelTags, ...popularFiltered.map((p) => p.tag)]),
  ];

  return (
    <>
      {/* Backdrop */}
      <div
        className={`fixed inset-0 z-[60] bg-black/40 transition-opacity duration-300 ${open ? "opacity-100" : "pointer-events-none opacity-0"}`}
        onClick={onClose}
      />

      {/* Drawer */}
      <div
        style={{ width: "calc(21.5rem + max(0px, (100vw - 80rem) / 2))" }}
        className={`fixed right-0 top-0 z-[70] flex h-full flex-col bg-white shadow-2xl transition-transform duration-300 ease-in-out ${open ? "translate-x-0" : "translate-x-full"}`}
      >
        {/* Header */}
        <div className="flex shrink-0 items-center gap-3 border-b border-[#e5e7eb] px-5 py-4">
          <button
            onClick={onClose}
            className="text-[#6b7280] transition-colors hover:text-[#111827]"
          >
            <X className="size-5" />
          </button>
          <span className="text-base font-semibold text-[#111827]">
            Edit Tags
          </span>
        </div>

        {/* Search */}
        <div className="shrink-0 border-b border-[#e5e7eb] px-5 py-3">
          <div className="flex items-center gap-2.5">
            <Search className="size-4 shrink-0 text-[#9ca3af]" />
            <input
              ref={searchRef}
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search Tags"
              className="flex-1 bg-transparent text-sm text-[#111827] outline-none placeholder:text-[#9ca3af]"
            />
            {search && (
              <button
                onClick={() => setSearch("")}
                className="text-[#9ca3af] hover:text-[#374151]"
              >
                <X className="size-3.5" />
              </button>
            )}
          </div>
        </div>

        {/* Two-column body */}
        <div className="flex min-h-0 flex-1">
          {/* Left — category list */}
          <div className="w-[45%] shrink-0 overflow-y-auto border-r border-[#e5e7eb]">
            {(!nq || popularTags.some((p) => normalizeTagSearch(p.tag).includes(nq))) && (
              <button
                onClick={() => setActiveCategory('Popular')}
                className={`flex w-full items-center justify-between px-4 py-3 text-left text-sm transition-colors ${
                  activeCategory === 'Popular'
                    ? 'bg-[#f3f4f6] font-medium text-[#111827]'
                    : 'text-[#374151] hover:bg-[#f9fafb]'
                }`}
              >
                <span className="truncate">Popular</span>
                <ChevronRight className="size-4 shrink-0 text-[#9ca3af]" />
              </button>
            )}
            {filteredCategories.map((cat) => {
              const isActive = !q && activeCategory === cat.name;
              return (
                <button
                  key={cat.name}
                  onClick={() => setActiveCategory(cat.name)}
                  className={`flex w-full items-center justify-between px-4 py-3 text-left text-sm transition-colors ${
                    isActive
                      ? "bg-[#f3f4f6] font-medium text-[#111827]"
                      : "text-[#374151] hover:bg-[#f9fafb]"
                  }`}
                >
                  <span className="truncate">{cat.name}</span>
                  <ChevronRight className="size-4 shrink-0 text-[#9ca3af]" />
                </button>
              );
            })}
          </div>

          {/* Right — tag list */}
          <div className="flex-1 overflow-y-auto">
            {showAddNew && (
              <button
                onClick={() => { toggleTag(nq); setSearch(""); }}
                disabled={atMax}
                className="flex w-full items-center gap-2 px-4 py-2.5 text-left text-sm text-[#6b7280] transition-colors hover:bg-[#f9fafb] disabled:cursor-not-allowed disabled:opacity-40"
              >
                <span>+</span>
                Add &ldquo;{nq}&rdquo;
              </button>
            )}
            {showAlreadyAdded && (
              <p className="px-4 py-2.5 text-sm text-[#9ca3af]">
                &ldquo;{nq}&rdquo; is already added
              </p>
            )}
            {rightPanelAll.map((tag) => {
              const selected = draft.includes(tag);
              const disabled = !selected && atMax;
              return (
                <button
                  key={tag}
                  onClick={() => !disabled && toggleTag(tag)}
                  className={`flex w-full items-center px-4 py-2.5 text-left text-sm transition-colors ${
                    disabled
                      ? "cursor-not-allowed text-[#d1d5db]"
                      : selected
                        ? "bg-[#e5e7eb] text-[#111827] hover:bg-[#e5e7eb]"
                        : "text-[#374151] hover:bg-[#f9fafb]"
                  }`}
                >
                  {tag}
                </button>
              );
            })}
            {nq && rightPanelAll.length === 0 && !showAddNew && !showAlreadyAdded && (
              <p className="px-4 py-3 text-sm text-[#9ca3af]">
                No tags found for &ldquo;{q}&rdquo;
              </p>
            )}
          </div>
        </div>

        {/* Selected pills + warning — always visible */}
        <div className="shrink-0 border-t border-[#e5e7eb] px-5 py-4">
          <p className="mb-3 text-xs text-[#6b7280]">
            Apply up to 5 tags to help people find your dataset.
          </p>
          {draft.length > 0 && (
            <div className="mb-3 flex flex-wrap gap-2">
              {draft.map((tag) => (
                <span
                  key={tag}
                  className="inline-flex items-center gap-1.5 rounded-full border border-[#111827] bg-white px-3 py-1 text-sm font-semibold text-[#111827]"
                >
                  {tag}
                  <button
                    onClick={() => removeTag(tag)}
                    className="flex items-center text-[#6b7280] transition-colors hover:text-[#111827]"
                    aria-label={`Remove ${tag}`}
                  >
                    <X className="size-3.5" />
                  </button>
                </span>
              ))}
            </div>
          )}
          {overLimit && (
            <div className="flex items-center gap-2">
              <AlertCircle className="size-4 shrink-0 text-amber-500" />
              <span className="text-sm text-amber-700">
                You can only apply up to {MAX_TAGS} tags. Please remove{" "}
                {overBy === 1 ? "1 tag" : `${overBy} tags`} before applying.
              </span>
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="shrink-0 flex items-center justify-end px-5 py-4">
          <button
            onClick={handleApply}
            disabled={overLimit || isSaving}
            className={`rounded-full px-6 py-2 text-sm font-semibold text-white transition-colors ${
              overLimit || isSaving
                ? "cursor-not-allowed bg-[#9ca3af]"
                : "bg-[#111827] hover:bg-[#1f2937]"
            }`}
          >
            {isSaving ? "Saving…" : "Apply"}
          </button>
        </div>
      </div>
    </>
  );
}
