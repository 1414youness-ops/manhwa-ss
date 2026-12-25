import { SlidersHorizontal } from "lucide-react";
import type { StudioTab } from "../types/studio";

interface HeaderProps {
  activeTab: StudioTab;
  onTabChange: (tab: StudioTab) => void;
  onOpenExport: () => void;
  onOpenProviders: () => void;
  activeProviderLabel: string;
}

const NAV_ITEMS: { id: StudioTab; label: string }[] = [
  { id: "story", label: "القصة" },
  { id: "refs", label: "المراجع" },
  { id: "chapter", label: "الفصل" },
  { id: "reader", label: "القارئ" },
];

export function Header({
  activeTab,
  onTabChange,
  onOpenExport,
  onOpenProviders,
}: HeaderProps) {
  const normalizedTab: StudioTab =
    activeTab === "overview"
      ? "story"
      : activeTab === "bible"
        ? "refs"
        : activeTab === "workspace"
          ? "chapter"
          : activeTab;

  return (
    <header className="sticky top-0 z-40 h-15 bg-sheet/95 backdrop-blur-sm border-b border-line px-4 md:px-8 flex items-center justify-between gap-4 md:gap-8">
      {/* Zone 1: Brand Wordmark */}
      <button
        type="button"
        onClick={() => onTabChange("story")}
        className="font-display text-2xl font-bold tracking-tight text-ink whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-2 focus-visible:outline-accent rounded"
      >
        سِفر
      </button>

      {/* Zone 2: Clean 4-Step Guided Navigation */}
      <nav
        aria-label="خطوات الاستوديو"
        className="flex items-center gap-5 md:gap-9 overflow-x-auto no-scrollbar py-1"
      >
        {NAV_ITEMS.map((item) => {
          const isActive = normalizedTab === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => onTabChange(item.id)}
              className={`relative py-2 text-sm font-medium whitespace-nowrap shrink-0 cursor-pointer transition-colors duration-150 focus-visible:outline-2 focus-visible:outline-accent rounded ${
                isActive ? "text-accent" : "text-muted hover:text-ink"
              }`}
            >
              {item.label}
              {isActive && (
                <span
                  aria-hidden="true"
                  className="absolute bottom-0 inset-x-0 h-[2px] bg-accent rounded-full"
                />
              )}
            </button>
          );
        })}
      </nav>

      {/* Zone 3: Single Primary Action + Providers Button */}
      <div className="shrink-0 flex items-center gap-2">
        <button
          type="button"
          onClick={onOpenProviders}
          title="إعدادات النماذج والمزودين"
          className="p-2 text-muted hover:text-ink hover:bg-subtle rounded-md transition-colors cursor-pointer shrink-0"
        >
          <SlidersHorizontal className="w-4 h-4" />
        </button>
        <button
          type="button"
          onClick={onOpenExport}
          className="px-4 py-2 text-xs md:text-sm font-medium bg-accent text-white dark:text-slate-950 rounded-md hover:bg-accent-hover transition-colors duration-150 whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent"
        >
          حفظ وتصدير
        </button>
      </div>
    </header>
  );
}
