// src/pages/PapersPage.tsx — Papers section with Feed / Manage tabs
import { useState } from "react";
import { useSearchParams } from "react-router-dom";
import { cn } from "@/lib/utils";
import { PaperFeedTab } from "./tabs/PaperFeedTab";
import { PaperManageTab } from "./tabs/PaperManageTab";

const tabs = [
  { key: "feed", label: "Feed" },
  { key: "manage", label: "Manage" },
] as const;
type TabKey = (typeof tabs)[number]["key"];

export function PapersPage() {
  const [params, setParams] = useSearchParams();
  const initialTab = (params.get("tab") as TabKey) || "feed";
  const [activeTab, setActiveTab] = useState<TabKey>(initialTab);

  const switchTab = (key: TabKey) => {
    setActiveTab(key);
    setParams(key === "feed" ? {} : { tab: key }, { replace: true });
  };

  return (
    <div className="space-y-6">
      {/* Tab bar */}
      <div className="flex items-center gap-1 rounded-xl bg-black/[0.03] dark:bg-white/[0.04] p-1.5 w-fit" role="tablist" aria-label="Paper sections">
        {tabs.map((t) => (
          <button
            key={t.key}
            type="button"
            role="tab"
            aria-selected={activeTab === t.key}
            aria-controls={`tabpanel-${t.key}`}
            id={`tab-${t.key}`}
            onClick={() => switchTab(t.key)}
            className={cn(
              "px-5 py-2 text-sm font-medium transition-all duration-200 rounded-lg",
              activeTab === t.key
                ? "bg-white dark:bg-white/[0.1] text-foreground shadow-sm"
                : "text-muted-foreground hover:text-foreground"
            )}
          >
            {t.label}
          </button>
        ))}
      </div>

      {/* Tab content */}
      <div role="tabpanel" id={`tabpanel-${activeTab}`} aria-labelledby={`tab-${activeTab}`}>
        {activeTab === "feed" ? <PaperFeedTab /> : <PaperManageTab />}
      </div>
    </div>
  );
}
