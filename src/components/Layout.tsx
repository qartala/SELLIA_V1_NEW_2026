import React, { useState, useEffect, useRef } from "react";
import { Link, useLocation, useNavigate } from "react-router-dom";
import { useAuth } from "@/lib/AuthContext";
import { usePreferences } from "@/lib/PreferencesContext";
import SelliaAssistant from "./SelliaAssistant";
import {
  LayoutDashboard,
  LineChart,
  Users,
  Columns3,
  CalendarDays,
  Send,
  FileText,
  Bot,
  AlarmClock,
  TrendingUp,
  Plug2,
  SlidersHorizontal,
  Settings,
  Bell,
  Search,
  User,
  CheckCircle2,
  MessageCircle,
  AlertTriangle,
  LogOut,
  Moon,
  Sun,
  Lock,
  Zap,
  X,
  ChevronLeft,
  ChevronRight,
  ChevronDown,
  Menu,
  GitBranch,
  ShoppingBag,
  Radio,
  Workflow,
} from "lucide-react";
import { cn } from "@/lib/utils";
import { getNotifications, loadNotifications, markAllAsRead, markNotificationRead, type Notification } from "@/lib/notifications";
import { api } from "@/lib/api";
import logo2Url from '../assets/logo2.webp';

// ─── Navigation groups with dropdowns ─────────────────────────────────────────

const NAV_GROUPS = [
  {
    key: "crm",
    label: "CRM",
    items: [
      { key: "dashboard",   href: "/",              icon: LayoutDashboard, featureFlag: "has_dashboard" },
      { key: "leads",       href: "/chats",          icon: Users,           featureFlag: "has_chats" },
      { key: "pipeline",    href: "/kanban",         icon: Columns3,        featureFlag: "has_chats" },
      { key: "calendar",    href: "/calendar",       icon: CalendarDays,    featureFlag: "has_calendar" },
    ],
  },
  {
    key: "comunicacion",
    label: "Comunicación",
    items: [
      { key: "broadcast",          href: "/broadcast",       icon: Send,        featureFlag: "has_chats" },
      { key: "templates",          href: "/templates",       icon: FileText,    featureFlag: "has_chats" },
      { key: "dripSequences",      href: "/drip",            icon: GitBranch,   featureFlag: "has_chats" },
      { key: "dormantAutomation",  href: "/automatizaciones",icon: Bot,         featureFlag: "has_reactivia" },
      { key: "bookingReminders",   href: "/recordatorios",   icon: AlarmClock,  featureFlag: "has_reminders" },
    ],
  },
  {
    key: "automatizacion",
    label: "Automatización",
    items: [
      { key: "pipelineRules",  href: "/pipeline-rules",  icon: Workflow,     featureFlag: "has_chats" },
      { key: "leadCapture",    href: "/lead-capture",    icon: Radio,        featureFlag: "has_chats" },
    ],
  },
  {
    key: "analisis",
    label: "Análisis",
    items: [
      { key: "analytics",  href: "/analytics",  icon: LineChart,   featureFlag: "has_dashboard" },
      { key: "anuncIA",    href: "/ads",         icon: TrendingUp,  featureFlag: "has_ads" },
    ],
  },
  {
    key: "sistema",
    label: "Sistema",
    items: [
      { key: "catalog",       href: "/catalog",        icon: ShoppingBag,       featureFlag: "has_chats" },
      { key: "integrations",  href: "/integrations",   icon: Plug2,             featureFlag: "has_integrations" },
      { key: "customFields",  href: "/custom-fields",  icon: SlidersHorizontal, featureFlag: "has_settings" },
      { key: "settings",      href: "/settings",       icon: Settings,          featureFlag: "has_settings" },
    ],
  },
];

const PLAN_LABELS: Record<string, string> = {
  Básico: "Plan Básico",
  Pro: "Plan Pro",
  Enterprise: "Plan Enterprise",
};

const MODULE_PLAN: Record<string, string> = {
  has_flows: "Pro",
  has_ads: "Enterprise",
};

// ─── Upgrade Modal ─────────────────────────────────────────────────────────────

function UpgradeModal({ feature, darkMode, onClose }: { feature: string; darkMode: boolean; onClose: () => void }) {
  const required = MODULE_PLAN[feature] || "Pro";
  const dm = darkMode;
  return (
    <div className="fixed inset-0 z-[60] flex items-center justify-center p-4 bg-black/60 backdrop-blur-sm">
      <div className={cn("w-full max-w-md rounded-2xl shadow-2xl overflow-hidden border", dm ? "bg-slate-900 border-slate-700" : "bg-white border-slate-200")}>
        <div className="relative p-8 text-center">
          <button onClick={onClose} className={cn("absolute top-4 right-4 p-1.5 rounded-lg transition-colors", dm ? "text-slate-400 hover:bg-slate-800" : "text-slate-400 hover:bg-slate-100")}>
            <X className="w-4 h-4" />
          </button>
          <div className="w-16 h-16 mx-auto mb-4 bg-gradient-to-br from-indigo-500 to-purple-600 rounded-2xl flex items-center justify-center shadow-lg">
            <Lock className="w-8 h-8 text-white" />
          </div>
          <h3 className={cn("text-xl font-bold mb-2", dm ? "text-white" : "text-slate-900")}>Módulo bloqueado</h3>
          <p className={cn("text-sm mb-6", dm ? "text-slate-400" : "text-slate-500")}>
            Este módulo requiere el <strong className="text-indigo-500">{PLAN_LABELS[required] || required}</strong> o superior.
          </p>
          <div className={cn("rounded-xl p-4 mb-6 text-left space-y-2 border", dm ? "bg-indigo-500/10 border-indigo-500/20" : "bg-indigo-50 border-indigo-100")}>
            <p className={cn("text-xs font-semibold uppercase tracking-wider mb-2", dm ? "text-indigo-300" : "text-indigo-600")}>Incluido en {PLAN_LABELS[required]}</p>
            {required === "Pro" && (<><Feature dm={dm} text="Automatizaciones de flujos ilimitadas" /><Feature dm={dm} text="Editor visual de flows con nodos IA" /><Feature dm={dm} text="Ejecución automática de secuencias" /></>)}
            {required === "Enterprise" && (<><Feature dm={dm} text="Panel AnuncIA con análisis de campañas" /><Feature dm={dm} text="IA para optimizar anuncios Meta & Google" /><Feature dm={dm} text="Alertas automáticas de rendimiento" /></>)}
          </div>
          <div className="flex gap-3">
            <button onClick={onClose} className={cn("flex-1 py-2.5 rounded-xl text-sm font-medium border transition-colors", dm ? "border-slate-700 text-slate-300 hover:bg-slate-800" : "border-slate-200 text-slate-600 hover:bg-slate-50")}>Ahora no</button>
            <button className="flex-1 py-2.5 bg-gradient-to-r from-indigo-600 to-purple-600 hover:from-indigo-500 hover:to-purple-500 text-white rounded-xl text-sm font-semibold flex items-center justify-center gap-2 shadow-lg transition-all">
              <Zap className="w-4 h-4" /> Actualizar plan
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}

function Feature({ dm, text }: { dm: boolean; text: string }) {
  return (
    <div className="flex items-center gap-2">
      <CheckCircle2 className="w-3.5 h-3.5 text-indigo-500 shrink-0" />
      <span className={cn("text-xs", dm ? "text-slate-300" : "text-slate-700")}>{text}</span>
    </div>
  );
}

// ─── Sidebar Nav ───────────────────────────────────────────────────────────────

function SidebarNav({
  collapsed,
  dm,
  user,
  location,
  t,
  hasFeature,
  setUpgradeModal,
  onLinkClick,
  leadsCount,
}: {
  collapsed: boolean;
  dm: boolean;
  user: any;
  location: any;
  t: (k: string) => string;
  hasFeature: (flag: string) => boolean;
  setUpgradeModal: (f: string) => void;
  onLinkClick?: () => void;
  leadsCount?: number;
}) {
  // Track which groups are open — default all open
  const [openGroups, setOpenGroups] = useState<Record<string, boolean>>(() => {
    try { return JSON.parse(localStorage.getItem("sidebar_groups") || "{}"); } catch { return {}; }
  });

  const isGroupOpen = (key: string) => openGroups[key] !== false; // default open

  const toggleGroup = (key: string) => {
    const next = { ...openGroups, [key]: !isGroupOpen(key) };
    setOpenGroups(next);
    localStorage.setItem("sidebar_groups", JSON.stringify(next));
  };

  const isActive = (href: string) =>
    location.pathname === href || (href !== "/" && location.pathname.startsWith(href));

  // Determine which group contains the active item
  const activeGroupKey = NAV_GROUPS.find(g => g.items.some(i => isActive(i.href)))?.key;

  return (
    <nav className="flex-1 overflow-y-auto overflow-x-hidden py-3 px-3 space-y-0.5">
      {NAV_GROUPS.map((group) => {
        const open = isGroupOpen(group.key);
        const hasActiveItem = group.key === activeGroupKey;

        return (
          <div key={group.key} className="mb-1">
            {/* Group header */}
            {!collapsed ? (
              <button
                onClick={() => toggleGroup(group.key)}
                className={cn(
                  "w-full flex items-center justify-between px-3 py-1.5 rounded-md text-[10px] font-semibold uppercase tracking-widest transition-colors select-none",
                  dm
                    ? hasActiveItem ? "text-slate-400" : "text-slate-600 hover:text-slate-400"
                    : hasActiveItem ? "text-slate-500" : "text-slate-400 hover:text-slate-500"
                )}
              >
                <span>{group.label}</span>
                <ChevronDown className={cn("w-3 h-3 transition-transform duration-200", !open && "-rotate-90")} />
              </button>
            ) : (
              <div className={cn("w-full h-px my-2", dm ? "bg-slate-800" : "bg-slate-200")} />
            )}

            {/* Group items */}
            {(open || collapsed) && group.items.map((item) => {
              const locked = !hasFeature(item.featureFlag);
              const active = isActive(item.href);
              const label = t(item.key);

              if (locked) {
                if ((user as any)?.is_sub_user) return null;
                return (
                  <button
                    key={item.key}
                    onClick={() => { setUpgradeModal(item.featureFlag); onLinkClick?.(); }}
                    title={collapsed ? label : undefined}
                    className={cn(
                      "w-full flex items-center rounded-lg text-sm transition-all duration-150 min-h-[34px] mb-0.5",
                      collapsed ? "justify-center p-2" : "gap-3 px-3 py-1.5",
                      dm ? "text-slate-700 hover:text-slate-500" : "text-slate-300 hover:text-slate-400"
                    )}
                  >
                    <item.icon className="w-[15px] h-[15px] shrink-0" />
                    {!collapsed && <span className="flex-1 text-left truncate font-medium">{label}</span>}
                    {!collapsed && <Lock className="w-3 h-3 shrink-0 opacity-40" />}
                  </button>
                );
              }

              return (
                <Link
                  key={item.key}
                  to={item.href}
                  onClick={onLinkClick}
                  title={collapsed ? label : undefined}
                  className={cn(
                    "flex items-center rounded-lg text-sm font-medium transition-all duration-150 min-h-[34px] mb-0.5",
                    collapsed ? "justify-center p-2" : "gap-3 px-3 py-1.5",
                    active
                      ? dm
                        ? "bg-indigo-500/15 text-indigo-300 border border-indigo-500/20"
                        : "bg-indigo-600 text-white shadow-sm shadow-indigo-200"
                      : dm
                        ? "text-slate-400 hover:bg-slate-800 hover:text-slate-200"
                        : "text-slate-600 hover:bg-slate-100 hover:text-slate-900"
                  )}
                >
                  <item.icon className={cn(
                    "w-[15px] h-[15px] shrink-0",
                    active ? (dm ? "text-indigo-400" : "text-white") : ""
                  )} />
                  {!collapsed && <span className="truncate flex-1">{label}</span>}
                  {!collapsed && item.key === "leads" && (leadsCount ?? 0) > 0 && (
                    <span className="ml-auto shrink-0 min-w-[18px] h-[18px] px-1 rounded-full bg-rose-500 text-white text-[10px] font-bold flex items-center justify-center leading-none">
                      {(leadsCount ?? 0) > 99 ? "99+" : leadsCount}
                    </span>
                  )}
                </Link>
              );
            })}
          </div>
        );
      })}
    </nav>
  );
}

// ─── Layout ────────────────────────────────────────────────────────────────────

export function Layout({ children }: { children: React.ReactNode }) {
  const location = useLocation();
  const navigate = useNavigate();
  const { user, logout } = useAuth();
  const { t, locale } = usePreferences();

  const [showNotifications, setShowNotifications] = useState(false);
  const [showProfileMenu, setShowProfileMenu] = useState(false);
  const [notifications, setNotifications] = useState<Notification[]>([]);
  const [darkMode, setDarkMode] = useState(() => localStorage.getItem("theme") === "dark");
  const [upgradeModal, setUpgradeModal] = useState<string | null>(null);
  const [sidebarCollapsed, setSidebarCollapsed] = useState(() => localStorage.getItem("sidebar_collapsed") === "true");
  const [mobileDrawerOpen, setMobileDrawerOpen] = useState(false);
  const [toasts, setToasts] = useState<(Notification & { toastId: number })[]>([]);
  const seenIdsRef = useRef<Set<number>>(new Set());
  const [leadsCount, setLeadsCount] = useState(0);

  const [searchQuery, setSearchQuery] = useState("");
  const [searchResults, setSearchResults] = useState<any[]>([]);
  const [showSearch, setShowSearch] = useState(false);
  const [searchLoading, setSearchLoading] = useState(false);

  const notifRef = useRef<HTMLDivElement>(null);
  const profileRef = useRef<HTMLDivElement>(null);
  const searchRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const syncNotifs = () => {
      const fresh = getNotifications();
      setNotifications(fresh);
      if (seenIdsRef.current.size > 0) {
        const newOnes = fresh.filter(n => !n.read && !seenIdsRef.current.has(n.id));
        for (const n of newOnes) {
          const toastId = Date.now() + Math.random();
          setToasts(prev => [...prev, { ...n, toastId }]);
          setTimeout(() => setToasts(prev => prev.filter(t => t.toastId !== toastId)), 6000);
        }
      }
      fresh.forEach(n => seenIdsRef.current.add(n.id));
    };
    loadNotifications().then(syncNotifs);
    window.addEventListener("notifications_updated", syncNotifs);
    const poll = setInterval(() => loadNotifications().then(syncNotifs), 15_000);
    return () => { window.removeEventListener("notifications_updated", syncNotifs); clearInterval(poll); };
  }, []);

  useEffect(() => {
    if (!searchQuery.trim()) { setSearchResults([]); setShowSearch(false); return; }
    const timer = setTimeout(async () => {
      setSearchLoading(true);
      try {
        const results = await api.getLeads({ search: searchQuery.trim() });
        setSearchResults(results.slice(0, 6));
        setShowSearch(true);
      } catch { setSearchResults([]); }
      finally { setSearchLoading(false); }
    }, 300);
    return () => clearTimeout(timer);
  }, [searchQuery]);

  useEffect(() => {
    function handleClickOutside(event: MouseEvent) {
      if (notifRef.current && !notifRef.current.contains(event.target as Node)) setShowNotifications(false);
      if (profileRef.current && !profileRef.current.contains(event.target as Node)) setShowProfileMenu(false);
      if (searchRef.current && !searchRef.current.contains(event.target as Node)) setShowSearch(false);
    }
    document.addEventListener("mousedown", handleClickOutside);
    return () => document.removeEventListener("mousedown", handleClickOutside);
  }, []);

  useEffect(() => {
    localStorage.setItem("theme", darkMode ? "dark" : "light");
    if (darkMode) document.documentElement.classList.add("dark");
    else document.documentElement.classList.remove("dark");
  }, [darkMode]);

  useEffect(() => { setMobileDrawerOpen(false); }, [location.pathname]);

  useEffect(() => {
    api.getLeads().then(leads => setLeadsCount(leads.length)).catch(() => {});
  }, []);

  const unreadCount = notifications.filter((n) => !n.read).length;
  const handleLogout = () => { logout(); navigate('/login'); };
  const dm = darkMode;

  const hasFeature = (flag: string) => {
    if (!flag || !user) return true;
    if (user.role === 'superadmin') return true;
    if (flag === 'has_calendar' || flag === 'has_reactivia' || flag === 'has_reminders') {
      const val = (user as any)[flag];
      if (val === undefined || val === null) return !!user['has_chats' as keyof typeof user];
      return !!val;
    }
    return !!user[flag as keyof typeof user];
  };

  // All nav items flat for active detection
  const allNavItems = NAV_GROUPS.flatMap(g => g.items);
  const currentNav = allNavItems.find(item =>
    item.href === location.pathname || (item.href !== "/" && location.pathname.startsWith(item.href))
  );
  const currentIsLocked = currentNav?.featureFlag ? !hasFeature(currentNav.featureFlag) : false;

  const sidebarProps = {
    collapsed: sidebarCollapsed,
    dm,
    user,
    location,
    t,
    hasFeature,
    setUpgradeModal,
    leadsCount,
  };

  // ── Sidebar content (used by both desktop and mobile) ──────────────────────

  const SidebarContent = ({ onLinkClick }: { onLinkClick?: () => void }) => (
    <>
      {/* Logo */}
      <div className={cn(
        "flex items-center border-b shrink-0 h-14",
        sidebarCollapsed && !onLinkClick ? "justify-center px-0" : "px-4 gap-3",
        dm ? "border-slate-800" : "border-slate-200"
      )}>
        <Link to="/" onClick={onLinkClick} className="flex items-center gap-3 min-w-0">
          <img src={logo2Url} alt="Sellia" className="h-8 w-8 object-contain shrink-0" />
          {(!sidebarCollapsed || onLinkClick) && (
            <div className="min-w-0">
              <p className={cn("text-sm font-bold leading-tight truncate", dm ? "text-white" : "text-slate-900")} title={user?.company || t('myCompany')}>
                {user?.company || t('myCompany')}
              </p>
              <p className={cn("text-[10px] leading-tight", dm ? "text-slate-500" : "text-slate-400")}>Sellia CRM</p>
            </div>
          )}
        </Link>
      </div>

      {/* Nav groups */}
      <SidebarNav {...sidebarProps} collapsed={onLinkClick ? false : sidebarCollapsed} onLinkClick={onLinkClick} />

      {/* User row */}
      <div className={cn("border-t shrink-0", dm ? "border-slate-800" : "border-slate-200")}>
        {(sidebarCollapsed && !onLinkClick) ? (
          <div className="flex justify-center py-3">
            <div className={cn("w-7 h-7 rounded-full flex items-center justify-center text-xs font-bold shrink-0 overflow-hidden", dm ? "bg-indigo-500/20 text-indigo-300" : "bg-indigo-100 text-indigo-700")}>
              {user?.avatar_url ? <img src={user.avatar_url} alt="Avatar" className="w-full h-full object-cover" /> : (user?.name ? user.name[0].toUpperCase() : "U")}
            </div>
          </div>
        ) : (
          <div className="flex items-center gap-2.5 px-3 py-3">
            <div className={cn("w-7 h-7 rounded-full flex items-center justify-center text-xs font-bold shrink-0 overflow-hidden", dm ? "bg-indigo-500/20 text-indigo-300" : "bg-indigo-100 text-indigo-700")}>
              {user?.avatar_url ? <img src={user.avatar_url} alt="Avatar" className="w-full h-full object-cover" /> : (user?.name ? user.name[0].toUpperCase() : "U")}
            </div>
            <div className="flex-1 min-w-0">
              <p className={cn("text-xs font-semibold truncate", dm ? "text-slate-200" : "text-slate-800")}>{user?.name || "Usuario"}</p>
              <p className={cn("text-[10px] truncate", dm ? "text-slate-500" : "text-slate-400")}>
                {(user as any)?.is_sub_user ? ((user as any)?.member_label || 'Usuario') : (user?.plan || 'Básico')}
              </p>
            </div>
          </div>
        )}
      </div>
    </>
  );

  return (
    <div className={cn("h-screen w-full flex overflow-hidden", dm ? "bg-[#080b10] text-slate-100" : "bg-slate-50 text-slate-900")}>

      {/* ── Mobile overlay ── */}
      {mobileDrawerOpen && (
        <div className="fixed inset-0 z-40 bg-black/50 backdrop-blur-sm md:hidden" onClick={() => setMobileDrawerOpen(false)} />
      )}

      {/* ── Mobile drawer ── */}
      <div className={cn(
        "fixed inset-y-0 left-0 z-50 w-64 flex flex-col transition-transform duration-300 border-r md:hidden",
        mobileDrawerOpen ? "translate-x-0" : "-translate-x-full",
        dm ? "bg-[#0f1117] border-slate-800" : "bg-white border-slate-200"
      )}>
        <button
          onClick={() => setMobileDrawerOpen(false)}
          className={cn("absolute top-3 right-3 p-1.5 rounded-lg z-10", dm ? "text-slate-400 hover:bg-slate-800" : "text-slate-400 hover:bg-slate-100")}
        >
          <X className="w-4 h-4" />
        </button>
        <SidebarContent onLinkClick={() => setMobileDrawerOpen(false)} />
      </div>

      {/* ── Desktop sidebar ── */}
      <div className={cn(
        "hidden md:flex flex-col shrink-0 transition-all duration-300 relative border-r z-10",
        sidebarCollapsed ? "w-[52px]" : "w-64",
        dm
          ? "bg-[#0c0f16] border-slate-800 [box-shadow:4px_0_16px_rgba(0,0,0,0.5)]"
          : "bg-white border-slate-200 [box-shadow:4px_0_16px_rgba(0,0,0,0.06)]"
      )}>
        <SidebarContent />

        {/* Collapse toggle */}
        <button
          onClick={() => {
            const next = !sidebarCollapsed;
            setSidebarCollapsed(next);
            localStorage.setItem("sidebar_collapsed", String(next));
          }}
          className={cn(
            "absolute -right-3 top-[70px] z-20 w-6 h-6 rounded-full flex items-center justify-center border transition-all duration-200",
            dm
              ? "bg-slate-800 border-slate-700 text-slate-400 hover:bg-slate-700 hover:text-indigo-300 hover:border-indigo-500 shadow-md"
              : "bg-white border-slate-200 text-slate-400 hover:text-indigo-600 hover:border-indigo-300 shadow-sm"
          )}
          title={sidebarCollapsed ? t('expandMenu') : t('collapseMenuTitle')}
        >
          {sidebarCollapsed ? <ChevronRight className="w-3 h-3" /> : <ChevronLeft className="w-3 h-3" />}
        </button>
      </div>

      {/* ── Main area ── */}
      <div className="flex-1 flex flex-col min-w-0 overflow-hidden">

        {/* Top header */}
        <header className={cn(
          "h-14 border-b flex items-center justify-between px-3 md:px-5 shrink-0 gap-2 md:gap-4",
          dm ? "bg-[#0c0f16] border-slate-800" : "bg-white border-slate-200 shadow-sm"
        )}>

          {/* Mobile hamburger */}
          <button
            onClick={() => setMobileDrawerOpen(true)}
            className={cn("md:hidden p-2 rounded-lg transition-colors shrink-0 min-h-[44px] min-w-[44px] flex items-center justify-center", dm ? "text-slate-400 hover:bg-slate-800" : "text-slate-500 hover:bg-slate-100")}
          >
            <Menu className="w-5 h-5" />
          </button>

          {/* Search */}
          <div ref={searchRef} className="relative flex-1 max-w-xs sm:max-w-sm md:max-w-md hidden sm:block">
            <Search className={cn("absolute left-3 top-1/2 -translate-y-1/2 w-3.5 h-3.5 pointer-events-none", dm ? "text-slate-500" : "text-slate-400")} />
            <input
              type="text"
              value={searchQuery}
              onChange={e => setSearchQuery(e.target.value)}
              onFocus={() => searchResults.length > 0 && setShowSearch(true)}
              placeholder={t('searchPlaceholder')}
              className={cn(
                "w-full pl-9 pr-4 py-2 rounded-lg text-sm border outline-none transition-all",
                dm
                  ? "bg-slate-800/60 border-slate-700 text-white placeholder:text-slate-500 focus:border-indigo-500/60 focus:bg-slate-800"
                  : "bg-slate-50 border-slate-200 text-slate-900 placeholder:text-slate-400 focus:bg-white focus:border-indigo-300 focus:ring-2 focus:ring-indigo-100"
              )}
            />
            {searchLoading && (
              <div className="absolute right-3 top-1/2 -translate-y-1/2 w-3.5 h-3.5 border-2 border-indigo-500 border-t-transparent rounded-full animate-spin" />
            )}
            {showSearch && searchResults.length > 0 && (
              <div className={cn("absolute top-full left-0 right-0 mt-1.5 rounded-xl shadow-xl border overflow-hidden z-50", dm ? "bg-slate-900 border-slate-700" : "bg-white border-slate-200")}>
                <div className={cn("px-3 py-2 border-b text-[10px] font-semibold uppercase tracking-wider", dm ? "border-slate-800 text-slate-500" : "border-slate-100 text-slate-400")}>
                  {t('leadsFound')} ({searchResults.length})
                </div>
                {searchResults.map(lead => (
                  <button
                    key={lead.id}
                    onClick={() => { setShowSearch(false); setSearchQuery(""); navigate(`/chats?lead=${lead.id}`); }}
                    className={cn("w-full flex items-center gap-3 px-3 py-2.5 text-left transition-colors border-b last:border-0", dm ? "border-slate-800 hover:bg-slate-800" : "border-slate-50 hover:bg-slate-50")}
                  >
                    <div className={cn("w-7 h-7 rounded-full flex items-center justify-center text-xs font-bold shrink-0", dm ? "bg-indigo-500/15 text-indigo-300" : "bg-indigo-100 text-indigo-700")}>
                      {(lead.name || "?")[0].toUpperCase()}
                    </div>
                    <div className="flex-1 min-w-0">
                      <p className={cn("text-sm font-medium truncate", dm ? "text-white" : "text-slate-900")}>{lead.name}</p>
                      <p className={cn("text-xs truncate", dm ? "text-slate-500" : "text-slate-500")}>{lead.channel} · {lead.status}</p>
                    </div>
                    <span className={cn("text-[10px] font-semibold px-1.5 py-0.5 rounded-full shrink-0",
                      lead.status === "Cerrado Ganado" ? "bg-emerald-100 text-emerald-700" :
                        lead.status === "En Negociación" ? "bg-purple-100 text-purple-700" :
                          dm ? "bg-slate-700 text-slate-400" : "bg-slate-100 text-slate-500"
                    )}>{lead.score}</span>
                  </button>
                ))}
              </div>
            )}
          </div>

          <div className="flex-1 sm:hidden" />

          <div className="flex items-center gap-1 md:gap-2 shrink-0">
            {/* Theme toggle */}
            <button
              onClick={() => setDarkMode(!dm)}
              className={cn("p-2 rounded-lg transition-colors", dm ? "text-slate-400 hover:bg-slate-800 hover:text-yellow-400" : "text-slate-400 hover:bg-slate-100 hover:text-slate-600")}
              title={dm ? t('lightMode') : t('darkMode')}
            >
              {dm ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
            </button>

            {/* Notifications */}
            <div ref={notifRef} className="relative">
              <button
                onClick={() => setShowNotifications(!showNotifications)}
                className={cn("relative p-2 rounded-lg transition-colors", dm ? "text-slate-400 hover:bg-slate-800 hover:text-slate-200" : "text-slate-400 hover:bg-slate-100 hover:text-slate-700")}
              >
                <Bell className="w-4 h-4" />
                {unreadCount > 0 && (
                  <span className="absolute -top-0.5 -right-0.5 min-w-[16px] h-4 px-1 bg-red-500 text-white text-[9px] font-bold rounded-full flex items-center justify-center border-2 border-white">
                    {unreadCount > 9 ? "9+" : unreadCount}
                  </span>
                )}
              </button>
              {showNotifications && (
                <div className={cn("absolute top-full right-0 mt-2 w-[calc(100vw-2rem)] max-w-xs sm:max-w-sm rounded-xl shadow-xl border overflow-hidden z-50", dm ? "bg-slate-900 border-slate-700" : "bg-white border-slate-200")}>
                  <div className={cn("px-4 py-3 border-b flex justify-between items-center", dm ? "border-slate-800 bg-slate-800/60" : "border-slate-100 bg-slate-50")}>
                    <div className="flex items-center gap-2">
                      <h3 className={cn("font-semibold text-sm", dm ? "text-white" : "text-slate-900")}>{t('notifications')}</h3>
                      {unreadCount > 0 && <span className="text-[10px] font-bold px-1.5 py-0.5 rounded-full bg-red-500 text-white">{unreadCount}</span>}
                    </div>
                    {unreadCount > 0 && <button onClick={markAllAsRead} className="text-xs text-indigo-500 font-medium hover:underline">{t('markAllRead')}</button>}
                  </div>
                  <div className="max-h-72 overflow-y-auto">
                    {notifications.length === 0 ? (
                      <div className={cn("px-4 py-8 text-center", dm ? "text-slate-500" : "text-slate-500")}>
                        <Bell className="w-6 h-6 mx-auto mb-2 opacity-40" />
                        <p className="text-sm">{t('noNotifications')}</p>
                      </div>
                    ) : notifications.map(notif => (
                      <button
                        key={notif.id}
                        onClick={() => {
                          markNotificationRead(notif.id);
                          setShowNotifications(false);
                          if (notif.type === 'success') navigate(notif.leadId ? `/kanban?lead=${notif.leadId}` : '/kanban');
                          else if (notif.leadId) navigate(`/chats?lead=${notif.leadId}`);
                        }}
                        className={cn(
                          "w-full text-left p-3 border-b last:border-0 transition-colors flex gap-3 items-start cursor-pointer",
                          dm ? "border-slate-800 hover:bg-slate-800/60" : "border-slate-50 hover:bg-slate-50",
                          !notif.read && (dm ? "bg-indigo-500/8" : "bg-indigo-50/50"),
                        )}
                      >
                        <div className={cn("w-7 h-7 rounded-full flex items-center justify-center shrink-0 mt-0.5",
                          notif.type === "success" ? "bg-emerald-100 text-emerald-600" :
                            notif.type === "alert" ? "bg-rose-100 text-rose-600" :
                              notif.type === "lead" ? "bg-blue-100 text-blue-600" :
                                "bg-indigo-100 text-indigo-600"
                        )}>
                          {notif.type === "success" && <CheckCircle2 className="w-3.5 h-3.5" />}
                          {notif.type === "alert" && <AlertTriangle className="w-3.5 h-3.5" />}
                          {notif.type === "lead" && <MessageCircle className="w-3.5 h-3.5" />}
                          {notif.type === "message" && <Bell className="w-3.5 h-3.5" />}
                        </div>
                        <div className="flex-1 min-w-0">
                          <div className="flex items-start justify-between gap-2">
                            <p className={cn("text-xs font-semibold leading-tight", dm ? "text-white" : "text-slate-900")}>{notif.title}</p>
                            {!notif.read && <span className="w-1.5 h-1.5 rounded-full bg-indigo-500 shrink-0 mt-1" />}
                          </div>
                          <p className={cn("text-xs mt-0.5 line-clamp-2", dm ? "text-slate-400" : "text-slate-500")}>{notif.message}</p>
                          <p className={cn("text-[10px] mt-1", dm ? "text-slate-600" : "text-slate-400")}>
                            {new Date(notif.time).toLocaleString(locale, { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" })}
                          </p>
                        </div>
                      </button>
                    ))}
                  </div>
                </div>
              )}
            </div>

            {/* Profile */}
            <div ref={profileRef} className="relative">
              <button
                onClick={() => setShowProfileMenu(!showProfileMenu)}
                className={cn(
                  "w-8 h-8 rounded-full flex items-center justify-center font-semibold text-sm border-2 cursor-pointer transition-colors overflow-hidden",
                  dm ? "bg-indigo-500/15 text-indigo-300 border-indigo-500/30 hover:bg-indigo-500/25" : "bg-indigo-100 text-indigo-700 border-indigo-200 hover:bg-indigo-200"
                )}
              >
                {user?.avatar_url ? <img src={user.avatar_url} alt="Avatar" className="w-full h-full object-cover" /> : (user?.name ? user.name[0].toUpperCase() : <User className="w-4 h-4" />)}
              </button>
              {showProfileMenu && (
                <div className={cn("absolute top-full right-0 mt-2 w-[calc(100vw-2rem)] max-w-[13rem] rounded-xl shadow-xl border overflow-hidden z-50", dm ? "bg-slate-900 border-slate-700" : "bg-white border-slate-200")}>
                  <div className={cn("p-3 border-b", dm ? "border-slate-800 bg-slate-800/60" : "border-slate-100 bg-slate-50")}>
                    <p className={cn("text-sm font-semibold", dm ? "text-white" : "text-slate-900")}>{user?.name || "Usuario"}</p>
                    <p className={cn("text-xs truncate mt-0.5", dm ? "text-slate-400" : "text-slate-500")}>{user?.email || ""}</p>
                    {((user as any)?.is_sub_user || user?.plan) && (
                      <span className={cn("inline-block mt-1.5 text-[10px] font-semibold px-1.5 py-0.5 rounded-full",
                        (user as any)?.is_sub_user ? (dm ? "bg-indigo-500/15 text-indigo-300" : "bg-indigo-100 text-indigo-700") :
                          user?.plan === "Enterprise" ? "bg-amber-100 text-amber-700" :
                            user?.plan === "Pro" ? "bg-indigo-100 text-indigo-700" :
                              dm ? "bg-slate-700 text-slate-300" : "bg-slate-200 text-slate-600"
                      )}>{(user as any)?.is_sub_user ? ((user as any)?.member_label || 'Usuario') : user?.plan}</span>
                    )}
                  </div>
                  <div className="p-1">
                    {!(user as any)?.is_sub_user && (
                      <button
                        onClick={() => { setShowProfileMenu(false); navigate("/settings"); }}
                        className={cn("w-full text-left px-3 py-2 text-sm rounded-lg transition-colors flex items-center gap-2", dm ? "text-slate-300 hover:bg-slate-800 hover:text-white" : "text-slate-700 hover:bg-slate-50 hover:text-indigo-600")}
                      >
                        <User className="w-4 h-4" /> {t('myAccount')}
                      </button>
                    )}
                    <button
                      onClick={handleLogout}
                      className={cn("w-full text-left px-3 py-2 text-sm rounded-lg transition-colors flex items-center gap-2", dm ? "text-rose-400 hover:bg-rose-500/10" : "text-rose-600 hover:bg-rose-50")}
                    >
                      <LogOut className="w-4 h-4" /> {t('logout')}
                    </button>
                  </div>
                </div>
              )}
            </div>
          </div>
        </header>

        {/* Page content */}
        <main className={cn("flex-1 overflow-auto relative p-4 md:p-6", dm ? "bg-[#080b10]" : "bg-slate-50")}>
          {currentIsLocked ? (
            <div className="relative h-full">
              <div className="blur-sm pointer-events-none select-none opacity-60">{children}</div>
              <div className="absolute inset-0 flex items-center justify-center z-10">
                <div className={cn("w-full max-w-md rounded-2xl shadow-2xl border p-8 text-center mx-4", dm ? "bg-slate-900 border-slate-700" : "bg-white border-slate-200")}>
                  <div className="w-16 h-16 mx-auto mb-4 bg-gradient-to-br from-indigo-500 to-purple-600 rounded-2xl flex items-center justify-center shadow-lg">
                    <Lock className="w-8 h-8 text-white" />
                  </div>
                  <h3 className={cn("text-xl font-bold mb-2", dm ? "text-white" : "text-slate-900")}>{t('moduleBlocked')}</h3>
                  <p className={cn("text-sm mb-6", dm ? "text-slate-400" : "text-slate-500")}>
                    {t('moduleRequiresPlan')}{" "}
                    <strong className="text-indigo-500">{PLAN_LABELS[MODULE_PLAN[currentNav?.featureFlag || ""] || "Pro"] || "Plan Pro"}</strong>.
                    {" "}{t('moduleOrHigher').split('o superior.')[1] || 'Actualiza tu plan para desbloquearlo.'}
                  </p>
                  <Link to="/settings" className="inline-flex items-center gap-2 px-6 py-3 bg-gradient-to-r from-indigo-600 to-purple-600 hover:from-indigo-500 hover:to-purple-500 text-white rounded-xl text-sm font-semibold shadow-lg transition-all">
                    <Zap className="w-4 h-4" /> {t('viewPlans')}
                  </Link>
                </div>
              </div>
            </div>
          ) : children}
        </main>
      </div>

      {/* Upgrade modal */}
      {upgradeModal && <UpgradeModal feature={upgradeModal} darkMode={dm} onClose={() => setUpgradeModal(null)} />}

      {/* Toast notifications */}
      <div className="fixed bottom-4 right-4 z-[100] flex flex-col gap-2 pointer-events-none">
        {toasts.map(toast => (
          <div
            key={toast.toastId}
            onClick={() => {
              markNotificationRead(toast.id);
              setToasts(prev => prev.filter(t => t.toastId !== toast.toastId));
              if (toast.leadId) navigate(`/chats?lead=${toast.leadId}`);
            }}
            className={cn(
              "pointer-events-auto flex items-start gap-3 w-80 rounded-xl shadow-xl border px-4 py-3 cursor-pointer",
              "animate-in slide-in-from-right-4 fade-in duration-300",
              dm ? "bg-slate-900 border-slate-700" : "bg-white border-slate-200"
            )}
          >
            <div className={cn("w-8 h-8 rounded-full flex items-center justify-center shrink-0 mt-0.5",
              toast.type === "success" ? "bg-emerald-100 text-emerald-600" :
                toast.type === "alert" ? "bg-rose-100 text-rose-600" :
                  toast.type === "lead" ? "bg-blue-100 text-blue-600" :
                    "bg-indigo-100 text-indigo-600"
            )}>
              {toast.type === "success" && <CheckCircle2 className="w-4 h-4" />}
              {toast.type === "alert" && <AlertTriangle className="w-4 h-4" />}
              {toast.type === "lead" && <MessageCircle className="w-4 h-4" />}
              {toast.type === "message" && <Bell className="w-4 h-4" />}
            </div>
            <div className="flex-1 min-w-0">
              <p className={cn("text-sm font-semibold leading-tight", dm ? "text-white" : "text-slate-900")}>{toast.title}</p>
              <p className={cn("text-xs mt-0.5 line-clamp-2", dm ? "text-slate-400" : "text-slate-500")}>{toast.message}</p>
              {toast.leadId && <p className="text-[10px] mt-1 text-indigo-500 font-medium">Toca para ver →</p>}
            </div>
            <button
              onClick={e => { e.stopPropagation(); setToasts(prev => prev.filter(t => t.toastId !== toast.toastId)); }}
              className={cn("shrink-0 p-0.5 rounded transition-colors", dm ? "text-slate-500 hover:text-slate-300" : "text-slate-400 hover:text-slate-600")}
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
        ))}
      </div>

      {/* Sellia Assistant */}
      <SelliaAssistant />
    </div>
  );
}
