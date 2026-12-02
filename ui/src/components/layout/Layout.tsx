// src/components/layout/Layout.tsx — Root layout with sidebar navigation
import { useState } from "react";
import { Outlet } from "react-router-dom";
import { Sidebar } from "./Header";
import { cn } from "@/lib/utils";

export function Layout() {
  const [sidebarOpen, setSidebarOpen] = useState(
    () => window.innerWidth >= 1024
  );

  return (
    <div className="relative flex h-screen overflow-hidden">
      {/* Skip navigation — WCAG 2.4.1 */}
      <a href="#main-content" className="skip-nav">
        Skip to main content
      </a>

      {/* Gradient background orbs */}
      <div className="fixed inset-0 -z-10 overflow-hidden pointer-events-none">
        <div className="bg-orb bg-orb-1" />
        <div className="bg-orb bg-orb-2" />
      </div>

      <Sidebar open={sidebarOpen} onToggle={() => setSidebarOpen((v) => !v)} />

      {/* Main content area — shifts right based on sidebar state */}
      <div
        className={cn(
          "flex flex-1 flex-col min-w-0 overflow-hidden transition-all duration-300",
          sidebarOpen ? "lg:ml-60" : "lg:ml-[4.5rem]"
        )}
      >
        {/* Mobile top bar with hamburger (only when sidebar closed) */}
        {!sidebarOpen && (
          <div className="shrink-0 z-[45] flex h-12 items-center border-b border-black/[0.06] dark:border-white/[0.08] bg-white/60 dark:bg-slate-900/60 backdrop-blur-xl px-4 pt-[env(safe-area-inset-top)] lg:hidden">
            <button
              className="flex items-center justify-center h-8 w-8 rounded-lg hover:bg-black/[0.06] dark:hover:bg-white/[0.08] transition-colors"
              onClick={() => setSidebarOpen(true)}
              aria-label="Open sidebar"
            >
              <img src="/favicon.svg" alt="One Blog" className="h-5 w-5 shrink-0 drop-shadow-sm" />
            </button>
          </div>
        )}

        <main id="main-content" className="flex-1 min-h-0 overflow-y-auto overflow-x-hidden">
          <div className="px-6 py-8 lg:px-10 lg:py-8">
            <Outlet />
          </div>
          <footer className="border-t border-black/[0.04] dark:border-white/[0.06] py-5 text-center text-xs text-muted-foreground/70 tracking-wide">
            OneBlog &copy; {new Date().getFullYear()}
          </footer>
        </main>
      </div>
    </div>
  );
}
