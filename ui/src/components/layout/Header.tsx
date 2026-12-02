// src/components/layout/Sidebar.tsx — Left sidebar navigation (Taskapp-inspired)
import { Link, useLocation } from "react-router-dom";
import {
  Sun,
  Moon,
  Settings,
  PanelLeftClose,
  GraduationCap,
  LogOut,
  Bookmark,
  LayoutDashboard,
  ChevronDown,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  Tooltip,
  TooltipTrigger,
  TooltipContent,
} from "@/components/ui/tooltip";
import { useTheme } from "@/hooks/use-theme";
import { useAuth } from "@/hooks/use-auth";
import { cn } from "@/lib/utils";
import { UserProfile } from "@/components/auth/UserProfile";

const menuItems = [
  { to: "/blogs", label: "Blogs", icon: LayoutDashboard },
  { to: "/papers", label: "Papers", icon: GraduationCap },
  { to: "/bookmarks", label: "Bookmarks", icon: Bookmark },
  { to: "/settings", label: "Settings", icon: Settings },
];

interface Props {
  open: boolean;
  onToggle: () => void;
}

export function Sidebar({ open, onToggle }: Props) {
  const { theme, toggle } = useTheme();
  const { user, logout } = useAuth();
  const { pathname } = useLocation();

  return (
    <>
      {/* Mobile overlay */}
      {open && (
        <div
          className="fixed inset-0 z-40 bg-black/40 backdrop-blur-sm lg:hidden"
          onClick={onToggle}
        />
      )}

      <aside
        className={cn(
          "sidebar-glass fixed left-0 top-0 z-50 flex h-full flex-col transition-all duration-300 ease-in-out",
          open ? "w-60" : "w-0 lg:w-[4.5rem]",
          !open && "overflow-hidden lg:overflow-visible"
        )}
        aria-label="Sidebar navigation"
      >
        {/* ── Gradient header band ── */}
        <div className="sidebar-header-gradient relative overflow-hidden pt-[env(safe-area-inset-top)]">
          <div
            className={cn(
              "relative z-10 flex items-center gap-3 px-4",
              open ? "h-16 justify-between" : "h-16 justify-center"
            )}
          >
            {open ? (
              <>
                <Link
                  to="/"
                  className="flex items-center gap-2.5 min-w-0"
                  title="One Blog"
                >
                  <img
                    src="/favicon.svg"
                    alt="One Blog"
                    className="h-8 w-8 shrink-0 drop-shadow-sm"
                  />
                  <span
                    className="text-lg font-semibold tracking-tight bg-gradient-to-r from-blue-500 via-indigo-500 to-purple-500 bg-clip-text text-transparent"
                    style={{ fontFamily: "'Playfair Display', Georgia, serif" }}
                  >
                    OneBlog
                  </span>
                </Link>

                <Button
                  variant="ghost"
                  size="icon"
                  className="h-8 w-8 shrink-0 rounded-lg hover:bg-black/[0.06] dark:hover:bg-white/[0.08]"
                  onClick={onToggle}
                  aria-label="Collapse sidebar"
                >
                  <PanelLeftClose className="h-4 w-4" />
                </Button>
              </>
            ) : (
              <button
                onClick={onToggle}
                className="flex items-center justify-center rounded-lg hover:bg-black/[0.06] dark:hover:bg-white/[0.08] transition-colors"
                aria-label="Expand sidebar"
                title="Expand sidebar"
              >
                <img
                  src="/favicon.svg"
                  alt="One Blog"
                  className="h-6 w-6 shrink-0 drop-shadow-sm"
                />
              </button>
            )}
          </div>
        </div>

        {/* ── Menu section ── */}
        <nav
          className="flex flex-1 flex-col px-3 pt-5 pb-2"
          aria-label="Main navigation"
        >
          <ul className="flex flex-col gap-1" role="list">
            {menuItems.map(({ to, label, icon: Icon }) => {
              const active =
                pathname === to || pathname.startsWith(to + "/");

              const link = (
                <li key={to}>
                  <Link
                    to={to}
                    onClick={() => {
                      // Close sidebar on mobile/tablet after navigation
                      if (window.innerWidth < 1024) onToggle();
                    }}
                    className={cn(
                      "sidebar-nav-item group flex items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-medium transition-all duration-200",
                      active
                        ? "sidebar-nav-active bg-primary/10 dark:bg-primary/15 text-primary dark:text-blue-400 shadow-sm shadow-primary/5"
                        : "text-muted-foreground hover:bg-black/[0.04] dark:hover:bg-white/[0.06] hover:text-foreground",
                      !open && "justify-center px-0"
                    )}
                    aria-label={label}
                    aria-current={active ? "page" : undefined}
                  >
                    <Icon
                      className={cn(
                        "h-[18px] w-[18px] shrink-0 transition-colors duration-200",
                        active
                          ? "text-primary dark:text-blue-400"
                          : "text-muted-foreground/70 group-hover:text-foreground"
                      )}
                    />
                    {open && <span className="truncate">{label}</span>}
                  </Link>
                </li>
              );

              if (!open) {
                return (
                  <Tooltip key={to}>
                    <TooltipTrigger asChild>{link}</TooltipTrigger>
                    <TooltipContent side="right">{label}</TooltipContent>
                  </Tooltip>
                );
              }
              return link;
            })}
          </ul>
        </nav>

        {/* ── Bottom: user, theme, logout ── */}
        <div className="mt-auto px-3 pb-4">
          {/* Divider */}
          <div className="mb-3 h-px bg-black/[0.06] dark:bg-white/[0.08]" />

          {/* User profile card */}
          {user && (
            <div
              className={cn(
                "sidebar-user-card mb-2 flex items-center gap-3 rounded-xl px-2 py-2 transition-colors hover:bg-black/[0.03] dark:hover:bg-white/[0.04]",
                !open && "justify-center"
              )}
              title={user.email}
            >
              <UserProfile showName={open}>
                {open && (
                  <ChevronDown className="ml-auto h-3.5 w-3.5 shrink-0 text-muted-foreground/50" />
                )}
              </UserProfile>
            </div>
          )}

          {/* Theme toggle */}
          {(() => {
            const themeBtn = (
              <button
                onClick={toggle}
                className={cn(
                  "flex items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-medium text-muted-foreground transition-all duration-200 hover:bg-black/[0.04] dark:hover:bg-white/[0.06] hover:text-foreground w-full",
                  !open && "justify-center px-0"
                )}
                aria-label="Toggle theme"
              >
                {theme === "dark" ? (
                  <Sun className="h-[18px] w-[18px] shrink-0" />
                ) : (
                  <Moon className="h-[18px] w-[18px] shrink-0" />
                )}
                {open && (
                  <span>
                    {theme === "dark" ? "Light mode" : "Dark mode"}
                  </span>
                )}
              </button>
            );
            if (!open) {
              return (
                <Tooltip>
                  <TooltipTrigger asChild>{themeBtn}</TooltipTrigger>
                  <TooltipContent side="right">
                    {theme === "dark" ? "Light mode" : "Dark mode"}
                  </TooltipContent>
                </Tooltip>
              );
            }
            return themeBtn;
          })()}

          {/* Sign out */}
          {(() => {
            const logoutBtn = (
              <button
                onClick={() => logout()}
                className={cn(
                  "flex items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-medium text-rose-500 dark:text-rose-400 transition-all duration-200 hover:bg-rose-500/[0.06] dark:hover:bg-rose-400/[0.08] w-full",
                  !open && "justify-center px-0"
                )}
                aria-label="Sign out"
              >
                <LogOut className="h-[18px] w-[18px] shrink-0" />
                {open && <span>Sign out</span>}
              </button>
            );
            if (!open) {
              return (
                <Tooltip>
                  <TooltipTrigger asChild>{logoutBtn}</TooltipTrigger>
                  <TooltipContent side="right">Sign out</TooltipContent>
                </Tooltip>
              );
            }
            return logoutBtn;
          })()}
        </div>
      </aside>
    </>
  );
}
