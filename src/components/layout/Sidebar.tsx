"use client";

import React from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  BadgePercent,
  BarChart3,
  ChevronLeft,
  ChevronRight,
  CreditCard,
  Crown,
  Kanban,
  LayoutDashboard,
  Megaphone,
  MessageCircle,
  Palette,
  Settings,
  ShoppingBag,
  Sparkles,
  TrendingUp,
  Users,
  X,
} from "lucide-react";
import { SIDEBAR_MODULES, type SidebarNavItem } from "@/lib/constants";
import { cn } from "@/lib/utils";

const ICON_MAP: Record<string, React.ComponentType<{ className?: string }>> = {
  Sparkles,
  LayoutDashboard,
  MessageCircle,
  Users,
  Kanban,
  ShoppingBag,
  BarChart3,
  Palette,
  BadgePercent,
  Megaphone,
  TrendingUp,
  Crown,
  CreditCard,
  Settings,
};

const GROUPS: SidebarNavItem["group"][] = [
  "Overview",
  "Customer & Channels",
  "Sales & Studio",
  "Growth & Admin",
];

export function Sidebar({
  collapsed,
  onToggleCollapse,
  mobileOpen,
  onCloseMobile,
  unreadWhatsAppCount,
  pendingOrdersCount,
  brandName = "ARVEL",
  brandTagline = "Crafted Living",
}: {
  collapsed: boolean;
  onToggleCollapse: () => void;
  mobileOpen: boolean;
  onCloseMobile: () => void;
  unreadWhatsAppCount: number;
  pendingOrdersCount: number;
  brandName?: string;
  brandTagline?: string;
}) {
  const pathname = usePathname();

  const getBadgeCount = (badgeKey?: SidebarNavItem["badgeKey"]) => {
    if (badgeKey === "whatsapp_unread") return unreadWhatsAppCount;
    if (badgeKey === "pending_orders") return pendingOrdersCount;
    return 0;
  };

  const renderContent = (isMobile = false) => {
    const isCompact = collapsed && !isMobile;

    return (
      <div className="flex h-full flex-col rounded-3xl border border-purple-100/90 bg-white/95 backdrop-blur-xl shadow-[0_14px_45px_-15px_rgba(124,58,237,0.16)] overflow-hidden">
        {/* Brand Header */}
        <div className="flex items-center justify-between px-4 py-4 border-b border-purple-100/70 bg-gradient-to-r from-violet-50/80 via-purple-50/50 to-white">
          <Link href="/dashboard" className="flex items-center gap-3 min-w-0">
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl bg-gradient-to-br from-violet-600 via-purple-600 to-fuchsia-600 text-white font-extrabold text-base shadow-md shadow-purple-500/25">
              A
            </div>
            {!isCompact && (
              <div className="min-w-0">
                <p className="text-sm font-extrabold tracking-wide text-slate-900 truncate">
                  {brandName}
                </p>
                <p className="text-[11px] font-medium text-purple-600 truncate">
                  {brandTagline}
                </p>
              </div>
            )}
          </Link>

          {isMobile ? (
            <button
              type="button"
              onClick={onCloseMobile}
              className="rounded-xl p-1.5 text-slate-500 hover:bg-purple-100/70"
            >
              <X className="h-5 w-5" />
            </button>
          ) : (
            <button
              type="button"
              onClick={onToggleCollapse}
              title={collapsed ? "Expand sidebar" : "Collapse sidebar"}
              className="hidden lg:flex h-8 w-8 shrink-0 items-center justify-center rounded-xl border border-purple-100 bg-white text-purple-600 hover:bg-purple-50 transition-colors cursor-pointer"
            >
              {collapsed ? (
                <ChevronRight className="h-4 w-4" />
              ) : (
                <ChevronLeft className="h-4 w-4" />
              )}
            </button>
          )}
        </div>

        {/* Navigation Groups */}
        <nav className="flex-1 overflow-y-auto px-3 py-3 space-y-4">
          {GROUPS.map((group) => {
            const items = SIDEBAR_MODULES.filter((m) => m.group === group);
            return (
              <div key={group}>
                {!isCompact && (
                  <p className="px-3 mb-1.5 text-[10px] font-bold uppercase tracking-widest text-purple-400">
                    {group}
                  </p>
                )}
                <div className="space-y-1">
                  {items.map((item) => {
                    const Icon = ICON_MAP[item.icon] || LayoutDashboard;
                    const active = pathname === item.href || pathname.startsWith(`${item.href}/`);
                    const badgeCount = getBadgeCount(item.badgeKey);

                    return (
                      <Link
                        key={item.id}
                        href={item.href}
                        onClick={isMobile ? onCloseMobile : undefined}
                        title={isCompact ? item.label : undefined}
                        className={cn(
                          "group relative flex items-center gap-3 rounded-2xl px-3 py-2.5 text-sm font-medium transition-all duration-150",
                          isCompact && "justify-center px-2",
                          active
                            ? "bg-gradient-to-r from-violet-600 to-purple-600 text-white shadow-md shadow-purple-500/25"
                            : "text-slate-600 hover:bg-purple-50/90 hover:text-purple-700"
                        )}
                      >
                        <Icon
                          className={cn(
                            "h-[18px] w-[18px] shrink-0 transition-transform duration-150 group-hover:scale-105",
                            active ? "text-white" : "text-purple-600"
                          )}
                        />
                        {!isCompact && <span className="flex-1 truncate">{item.label}</span>}
                        {badgeCount > 0 && (
                          <span
                            className={cn(
                              "inline-flex items-center justify-center rounded-full text-[10px] font-bold px-1.5 min-w-[20px] h-5",
                              isCompact && "absolute -top-1 -right-1 px-1 h-4 min-w-[16px]",
                              active
                                ? "bg-white/25 text-white"
                                : "bg-purple-100 text-purple-700"
                            )}
                          >
                            {badgeCount > 99 ? "99+" : badgeCount}
                          </span>
                        )}
                      </Link>
                    );
                  })}
                </div>
              </div>
            );
          })}
        </nav>

        {/* Bottom Studio Badge */}
        {!isCompact && (
          <div className="p-3 border-t border-purple-100/70">
            <div className="rounded-2xl bg-gradient-to-br from-purple-50 via-violet-50 to-white border border-purple-100 p-3">
              <div className="flex items-center gap-2">
                <span className="h-2 w-2 rounded-full bg-emerald-500 animate-pulse" />
                <p className="text-xs font-bold text-slate-800">Resin Art Studio CRM</p>
              </div>
              <p className="mt-1 text-[11px] text-slate-500 leading-snug">
                Meta Cloud API & Coexistence Ready
              </p>
            </div>
          </div>
        )}
      </div>
    );
  };

  return (
    <>
      {/* Desktop Collapsible Rail */}
      <aside
        className={cn(
          "hidden lg:block shrink-0 transition-all duration-300 ease-in-out p-3 pr-0 h-screen sticky top-0",
          collapsed ? "w-[96px]" : "w-[276px]"
        )}
      >
        {renderContent(false)}
      </aside>

      {/* Mobile / Tablet Slide-Over Drawer */}
      {mobileOpen && (
        <div className="fixed inset-0 z-50 lg:hidden flex">
          <div
            className="fixed inset-0 bg-slate-950/35 backdrop-blur-xs"
            onClick={onCloseMobile}
          />
          <div className="relative z-10 w-[284px] max-w-[85vw] p-3 h-full">
            {renderContent(true)}
          </div>
        </div>
      )}
    </>
  );
}
