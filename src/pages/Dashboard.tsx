import { useState, useEffect, useMemo, useCallback } from "react";
import { useNavigate } from "react-router-dom";
import { api } from "@/lib/api";
import {
  MessageCircle, TrendingUp, ArrowUpRight, ArrowDownRight,
  BrainCircuit, Target, CheckCircle2, Download, RefreshCw,
  X, Calendar, Bot, UserCheck, CalendarCheck,
  Users, Trophy, XCircle, Activity,
  Clock, Pencil, AlertTriangle, ChevronRight,
} from "lucide-react";
import {
  AreaChart, Area, XAxis, YAxis, CartesianGrid, Tooltip,
  ResponsiveContainer, BarChart, Bar, PieChart, Pie, Cell, Legend,
} from "recharts";
import { cn } from "@/lib/utils";
import { usePreferences } from "@/lib/PreferencesContext";
import { useAuth } from "@/lib/AuthContext";

const COLORS = ["#4f46e5", "#10b981", "#f59e0b", "#8b5cf6", "#ec4899"];

// ─── Date range helpers ────────────────────────────────────────────────────────

function getDateParams(range: string): { from?: string; to?: string } {
  const now = new Date();
  const todayStart = new Date(now.getFullYear(), now.getMonth(), now.getDate());

  switch (range) {
    case "Hoy":
      return { from: todayStart.toISOString(), to: now.toISOString() };
    case "Ayer": {
      const from = new Date(todayStart); from.setDate(from.getDate() - 1);
      const to = new Date(todayStart); to.setMilliseconds(-1);
      return { from: from.toISOString(), to: to.toISOString() };
    }
    case "Últimos 7 días": {
      const from = new Date(todayStart); from.setDate(from.getDate() - 7);
      return { from: from.toISOString(), to: now.toISOString() };
    }
    case "Últimos 30 días": {
      const from = new Date(todayStart); from.setDate(from.getDate() - 30);
      return { from: from.toISOString(), to: now.toISOString() };
    }
    case "Este mes": {
      const from = new Date(now.getFullYear(), now.getMonth(), 1);
      return { from: from.toISOString(), to: now.toISOString() };
    }
    default:
      return {};
  }
}

function formatDateLabel(range: string, locale = "es-CL"): string {
  const now = new Date();
  switch (range) {
    case "Hoy": return now.toLocaleDateString(locale, { weekday: "long", day: "numeric", month: "long" });
    case "Ayer": {
      const y = new Date(now); y.setDate(y.getDate() - 1);
      return y.toLocaleDateString(locale, { weekday: "long", day: "numeric", month: "long" });
    }
    case "Últimos 7 días": return "Últimos 7 días";
    case "Últimos 30 días": return "Últimos 30 días";
    case "Este mes": return now.toLocaleDateString(locale, { month: "long", year: "numeric" });
    default: return "Todo el tiempo";
  }
}

// ─── Stat Card ─────────────────────────────────────────────────────────────────

type CardVariant = "default" | "primary" | "success" | "warning" | "danger" | "purple";

const variantMap: Record<CardVariant, { card: string; iconBg: string; valueColor: string }> = {
  default:  { card: "border-slate-200 bg-white shadow-[0_2px_8px_rgba(0,0,0,0.06)]", iconBg: "bg-slate-100 text-slate-600 shadow-sm", valueColor: "text-slate-900" },
  primary:  { card: "border-indigo-200/70 bg-gradient-to-br from-indigo-50 via-white to-white shadow-[0_4px_16px_rgba(79,70,229,0.12)]", iconBg: "bg-indigo-600 text-white shadow-lg shadow-indigo-500/30", valueColor: "text-indigo-700" },
  success:  { card: "border-emerald-200/70 bg-gradient-to-br from-emerald-50 via-white to-white shadow-[0_4px_16px_rgba(16,185,129,0.12)]", iconBg: "bg-emerald-600 text-white shadow-lg shadow-emerald-500/30", valueColor: "text-emerald-700" },
  warning:  { card: "border-amber-200/70 bg-gradient-to-br from-amber-50 via-white to-white shadow-[0_4px_16px_rgba(245,158,11,0.12)]", iconBg: "bg-amber-500 text-white shadow-lg shadow-amber-400/30", valueColor: "text-amber-700" },
  danger:   { card: "border-rose-200/70 bg-gradient-to-br from-rose-50 via-white to-white shadow-[0_4px_16px_rgba(239,68,68,0.12)]", iconBg: "bg-rose-600 text-white shadow-lg shadow-rose-500/30", valueColor: "text-rose-700" },
  purple:   { card: "border-purple-200/70 bg-gradient-to-br from-purple-50 via-white to-white shadow-[0_4px_16px_rgba(147,51,234,0.12)]", iconBg: "bg-purple-600 text-white shadow-lg shadow-purple-500/30", valueColor: "text-purple-700" },
};

const variantMapDark: Record<CardVariant, { card: string; iconBg: string; valueColor: string }> = {
  default:  { card: "border-slate-800/60 bg-slate-900/80", iconBg: "bg-slate-700 text-slate-300", valueColor: "text-white" },
  primary:  { card: "border-indigo-500/20 bg-gradient-to-br from-indigo-950/60 to-slate-900/80 shadow-[0_4px_16px_rgba(79,70,229,0.15)]", iconBg: "bg-indigo-500 text-white shadow-lg shadow-indigo-500/30", valueColor: "text-indigo-300" },
  success:  { card: "border-emerald-500/20 bg-gradient-to-br from-emerald-950/50 to-slate-900/80 shadow-[0_4px_16px_rgba(16,185,129,0.12)]", iconBg: "bg-emerald-500 text-white shadow-lg shadow-emerald-500/30", valueColor: "text-emerald-300" },
  warning:  { card: "border-amber-500/20 bg-gradient-to-br from-amber-950/50 to-slate-900/80 shadow-[0_4px_16px_rgba(245,158,11,0.12)]", iconBg: "bg-amber-500 text-white shadow-lg shadow-amber-400/30", valueColor: "text-amber-300" },
  danger:   { card: "border-rose-500/20 bg-gradient-to-br from-rose-950/50 to-slate-900/80 shadow-[0_4px_16px_rgba(239,68,68,0.12)]", iconBg: "bg-rose-500 text-white shadow-lg shadow-rose-500/30", valueColor: "text-rose-300" },
  purple:   { card: "border-purple-500/20 bg-gradient-to-br from-purple-950/50 to-slate-900/80 shadow-[0_4px_16px_rgba(147,51,234,0.12)]", iconBg: "bg-purple-500 text-white shadow-lg shadow-purple-500/30", valueColor: "text-purple-300" },
};

function StatCard({
  title, value, change, trend, icon: Icon, onClick, darkMode,
  variant = "default", subtitle, editableTitle,
}: {
  title: string; value: string | number; change?: string; trend?: "up" | "down";
  icon: any; onClick?: () => void; darkMode: boolean; variant?: CardVariant; subtitle?: string;
  editableTitle?: React.ReactNode;
}) {
  const v = darkMode ? variantMapDark[variant] : variantMap[variant];
  const hasChange = change && change !== "0%" && change !== "-";
  const isUp = trend === "up";

  return (
    <div
      onClick={onClick}
      className={cn(
        "p-5 rounded-2xl border cursor-pointer transition-all duration-200 hover:shadow-xl hover:-translate-y-1 group",
        v.card
      )}
    >
      <div className="flex justify-between items-start mb-4">
        <div className={cn("w-11 h-11 rounded-xl flex items-center justify-center transition-all duration-200 group-hover:scale-110 group-hover:rotate-3", v.iconBg)}>
          <Icon className="w-5 h-5" />
        </div>
        {hasChange && (
          <span className={cn(
            "flex items-center gap-0.5 text-[11px] font-bold px-2 py-1 rounded-full",
            isUp
              ? darkMode ? "bg-emerald-500/20 text-emerald-400 ring-1 ring-emerald-500/30" : "bg-emerald-100 text-emerald-700 ring-1 ring-emerald-200"
              : darkMode ? "bg-rose-500/20 text-rose-400 ring-1 ring-rose-500/30" : "bg-rose-100 text-rose-700 ring-1 ring-rose-200"
          )}>
            {isUp ? <ArrowUpRight className="w-3 h-3" /> : <ArrowDownRight className="w-3 h-3" />}
            {change}
          </span>
        )}
      </div>
      <div className={cn("text-3xl font-bold tracking-tight", v.valueColor || (darkMode ? "text-white" : "text-slate-900"))}>
        {value}
      </div>
      {editableTitle ? (
        <div className="mt-1.5">{editableTitle}</div>
      ) : (
        <div className={cn("text-xs font-medium mt-1.5", darkMode ? "text-slate-400" : "text-slate-500")}>{title}</div>
      )}
      {subtitle && (
        <div className={cn("text-[11px] mt-1 font-medium", darkMode ? "text-slate-600" : "text-slate-400")}>{subtitle}</div>
      )}
    </div>
  );
}

// ─── Status badge ──────────────────────────────────────────────────────────────
function StatusBadge({ status }: { status: string }) {
  const s: Record<string, string> = {
    "Cerrado Ganado": "bg-emerald-100 text-emerald-700",
    "En Negociación": "bg-purple-100 text-purple-700",
    "Calificado": "bg-amber-100 text-amber-700",
    "Cerrado Perdido": "bg-rose-100 text-rose-700",
    "Nuevo": "bg-blue-100 text-blue-700",
  };
  return (
    <span className={cn("px-2.5 py-0.5 rounded-full text-xs font-medium", s[status] || "bg-slate-100 text-slate-600")}>
      {status}
    </span>
  );
}

// ─── Score bar ─────────────────────────────────────────────────────────────────
function ScoreBar({ score }: { score: number }) {
  const color = score > 80 ? "bg-emerald-500" : score > 50 ? "bg-amber-500" : "bg-rose-500";
  return (
    <div className="flex items-center gap-2">
      <div className="w-16 h-1.5 rounded-full bg-slate-200 overflow-hidden">
        <div className={cn("h-full rounded-full transition-all", color)} style={{ width: `${score}%` }} />
      </div>
      <span className="text-xs font-semibold text-slate-500 tabular-nums">{score}</span>
    </div>
  );
}

// ─── Main Dashboard ────────────────────────────────────────────────────────────

export default function Dashboard() {
  const navigate = useNavigate();
  const { locale, formatDate } = usePreferences();
  const { user } = useAuth();
  const canEditGoals = !user?.is_sub_user || !!user?.has_edit_goals;
  const canShowStats = !user?.is_sub_user || user?.has_show_stats !== 0;
  const canShowGoals = !user?.is_sub_user || user?.has_show_goals !== 0;
  const canShowLeadStatus = !user?.is_sub_user || user?.has_show_lead_status !== 0;
  const canShowCharts = !user?.is_sub_user || user?.has_show_charts !== 0;
  const canShowInsights = !user?.is_sub_user || user?.has_show_insights !== 0;
  const canShowRecentLeads = !user?.is_sub_user || user?.has_show_recent_leads !== 0;
  const [selectedStat, setSelectedStat] = useState<string | null>(null);
  const [allChats, setAllChats] = useState<any[]>([]);
  const [leads, setLeads] = useState<any[]>([]);
  const [channelChartData, setChannelChartData] = useState([{ name: "Sin datos", value: 1 }]);
  const [darkMode, setDarkMode] = useState(false);
  const [isRefreshing, setIsRefreshing] = useState(false);
  const [dateRange, setDateRange] = useState("Últimos 7 días");

  const [stats, setStats] = useState({
    activeChats: 0, resolvedByAI: 0, handedToHuman: 0,
    conversionRate: "0.0", automations: 0, wonLeads: 0, totalLeads: 0,
  });
  const [statusCounts, setStatusCounts] = useState<Record<string, number>>({});
  const [recentLeads, setRecentLeads] = useState<any[]>([]);
  const [calendarEvents, setCalendarEvents] = useState<any[]>([]);
  const [funnelData, setFunnelData] = useState<any[]>([]);

  // New feature states
  const [goals, setGoals] = useState<any[]>([]);
  const [editingGoals, setEditingGoals] = useState(false);
  const [goalDraft, setGoalDraft] = useState<Record<string, { target: number; label: string; icon: string }>>({});
  const [goalSaving, setGoalSaving] = useState(false);
  const [lossReasons, setLossReasons] = useState<any[]>([]);
  const [dormantLeads, setDormantLeads] = useState<any[]>([]);
  const [dormantDays, setDormantDays] = useState(3);
  const [dormantExpanded, setDormantExpanded] = useState(false);

  // Custom card labels
  const [customLabels, setCustomLabels] = useState<Record<string, string>>({});
  const [editingLabel, setEditingLabel] = useState<string | null>(null);
  const [editingLabelValue, setEditingLabelValue] = useState("");

  const [insights, setInsights] = useState({
    demographics: "Cargando datos...",
    interests: ["-", "-"], painPoints: ["-", "-"],
    needs: ["-", "-"], opportunities: ["-", "-"],
    buyingIntent: "Media",
    platformParams: { meta: "-", google: "-", linkedin: "-" },
  });

  // Sync dark mode from DOM
  useEffect(() => {
    const sync = () => setDarkMode(
      localStorage.getItem("theme") === "dark" ||
      document.documentElement.classList.contains("dark")
    );
    sync();
    window.addEventListener("storage", sync);
    const obs = new MutationObserver(sync);
    obs.observe(document.documentElement, { attributes: true, attributeFilter: ["class"] });
    const t = setInterval(sync, 500);
    return () => { window.removeEventListener("storage", sync); obs.disconnect(); clearInterval(t); };
  }, []);

  const loadData = useCallback(async () => {
    setIsRefreshing(true);
    try {
      const now = new Date();
      const month = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}`;
      const dateParams = getDateParams(dateRange);

      const [dashData, leadsData, calData] = await Promise.all([
        api.getDashboardStats(dateParams),
        api.getLeads(),
        api.getCalendarEvents({ month }).catch(() => []),
      ]);

      setStats(dashData.stats);
      setStatusCounts(dashData.statusCounts || {});
      setRecentLeads(dashData.recentLeads || []);
      if (dashData.insights) setInsights(dashData.insights);
      if (dashData.chartData) setAllChats(dashData.chartData);
      if (dashData.channelData) setChannelChartData(dashData.channelData);
      if (dashData.funnelData) setFunnelData(dashData.funnelData);
      setLeads(leadsData);
      setCalendarEvents(calData);

      // Load new feature data (non-blocking)
      api.getDashboardGoals().then(g => {
        setGoals(g);
        setGoalDraft(Object.fromEntries(g.map(x => [x.goal_type, { target: x.target, label: x.label, icon: x.icon }])));
      }).catch(() => { });
      api.getLossReasons(8).then(setLossReasons).catch(() => { });
      api.getDormantLeads().then(setDormantLeads).catch(() => { });
      api.getDormantSettings().then(s => setDormantDays(s.inactive_days)).catch(() => { });
      api.getDashboardLabels().then(setCustomLabels).catch(() => { });
    } catch (err) {
      console.error("Error loading dashboard:", err);
    } finally {
      setIsRefreshing(false);
    }
  }, [dateRange]);

  // Reload when date range changes
  useEffect(() => { loadData(); }, [loadData]);

  const handleExport = () => {
    const rows = [
      ["Métrica", "Valor"],
      ["Total Leads", stats.totalLeads],
      ["Ventas Cerradas", stats.wonLeads],
      ["Tasa de Conversión (%)", stats.conversionRate],
      ["Resueltos por Sellia", stats.resolvedByAI],
      ["Derivados a Humano", stats.handedToHuman],
      ["Automatizaciones", stats.automations],
      [],
      ["Lead", "Canal", "Score", "Estado"],
      ...recentLeads.map((l) => [l.name, l.channel, l.score, l.status]),
    ];
    const blob = new Blob([rows.map((r) => r.join(",")).join("\n")], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url; a.download = `sellia-${new Date().toISOString().split("T")[0]}.csv`;
    a.click(); URL.revokeObjectURL(url);
  };

  const chartData = useMemo(() => {
    if (Array.isArray(allChats) && allChats.length > 0 && allChats[0]?.name) return allChats;
    return [{ name: "Lun", conv: 0, leads: 0 }, { name: "Mar", conv: 0, leads: 0 },
    { name: "Mié", conv: 0, leads: 0 }, { name: "Jue", conv: 0, leads: 0 },
    { name: "Vie", conv: 0, leads: 0 }, { name: "Sáb", conv: 0, leads: 0 },
    { name: "Dom", conv: 0, leads: 0 }];
  }, [allChats]);

  const dm = darkMode;
  const card = cn("p-4 md:p-6 rounded-2xl border", dm ? "bg-slate-900/80 border-slate-800/80 shadow-[0_2px_8px_rgba(0,0,0,0.4)]" : "bg-white border-slate-200 shadow-[0_2px_8px_rgba(0,0,0,0.05)]");
  const chartGrid = dm ? "#334155" : "#e2e8f0";
  const chartText = dm ? "#94a3b8" : "#64748b";
  const tooltipStyle = {
    borderRadius: "8px", border: dm ? "1px solid #334155" : "1px solid #e2e8f0",
    backgroundColor: dm ? "#0f172a" : "#ffffff", color: dm ? "#f8fafc" : "#0f172a",
    boxShadow: "0 4px 12px rgba(0,0,0,0.15)",
  };

  // Computed secondary stats
  const newLeads = statusCounts["Nuevo"] || 0;
  const inNegotiation = statusCounts["En Negociación"] || 0;
  const lostLeads = statusCounts["Cerrado Perdido"] || 0;
  const qualified = statusCounts["Calificado"] || 0;

  const dateLabel = formatDateLabel(dateRange, locale);

  return (
    <div className="space-y-4 md:space-y-6">

      {/* ── Header ── */}
      <div className="flex flex-col sm:flex-row sm:justify-between sm:items-end gap-3 sm:gap-4">
        <div>
          <h1 className={cn("text-xl md:text-2xl font-bold tracking-tight", dm ? "text-white" : "text-slate-900")}>
            Panel de Control
          </h1>
          <p className={cn("mt-0.5 text-xs md:text-sm", dm ? "text-slate-400" : "text-slate-500")}>
            {dateLabel} · Datos en tiempo real
          </p>
        </div>

        <div className="flex items-center gap-2 flex-wrap w-full sm:w-auto">
          {/* Date range selector */}
          <div className="relative flex-1 sm:flex-none min-w-[130px]">
            <Calendar className={cn("absolute left-3 top-1/2 -translate-y-1/2 w-3.5 h-3.5 pointer-events-none", dm ? "text-slate-500" : "text-slate-400")} />
            <select
              value={dateRange}
              onChange={(e) => setDateRange(e.target.value)}
              className={cn(
                "w-full text-sm font-medium rounded-xl pl-8 pr-7 py-2 outline-none focus:ring-2 focus:ring-indigo-500/50 appearance-none cursor-pointer border transition-colors",
                dm ? "bg-white/5 border-white/10 text-slate-200 hover:bg-white/8"
                  : "bg-white border-slate-200 text-slate-700 hover:bg-slate-50"
              )}
            >
              <option>Hoy</option>
              <option>Ayer</option>
              <option>Últimos 7 días</option>
              <option>Últimos 30 días</option>
              <option>Este mes</option>
            </select>
          </div>

          {/* Refresh */}
          <button
            onClick={loadData}
            disabled={isRefreshing}
            className={cn(
              "flex items-center gap-2 px-3 md:px-4 py-2 rounded-lg text-sm font-medium border transition-colors disabled:opacity-50",
              dm ? "bg-slate-800 border-slate-700 text-slate-300 hover:bg-slate-700"
                : "bg-white border-slate-200 text-slate-600 hover:bg-slate-50"
            )}
          >
            <RefreshCw className={cn("w-4 h-4", isRefreshing && "animate-spin")} />
            <span className="hidden sm:inline">{isRefreshing ? "Actualizando..." : "Actualizar"}</span>
          </button>

          {/* Export */}
          <button
            onClick={handleExport}
            className="flex items-center gap-2 px-3 md:px-4 py-2 bg-indigo-600 hover:bg-indigo-700 text-white rounded-lg text-sm font-medium transition-colors shadow-sm"
          >
            <Download className="w-4 h-4" />
            <span className="hidden sm:inline">Exportar CSV</span>
          </button>
        </div>
      </div>

      {/* ── Primary KPI Grid (editable labels) ── */}
      {canShowStats && (() => {
        const defaultLabels: Record<string, string> = {
          totalLeads: "Total Leads",
          wonLeads: "Ventas Cerradas",
          conversionRate: "Tasa de Conversión",
          resolvedByAI: "Resueltas por Sellia",
          newLeads: "Nuevos",
          inNegotiation: "En Negociación",
          handedToHuman: "Derivadas a Humano",
          lostLeads: "Cerrado Perdido",
        };
        const lbl = (key: string) => customLabels[key] || defaultLabels[key] || key;

        const saveLabel = async (key: string, name: string) => {
          const trimmed = name.trim();
          if (!trimmed) { setEditingLabel(null); return; }
          const updated = { ...customLabels, [key]: trimmed };
          setCustomLabels(updated);
          setEditingLabel(null);
          try { await api.setDashboardLabels({ [key]: trimmed }); } catch (e) { console.error(e); }
        };

        const EditableTitle = ({ labelKey, className: cls }: { labelKey: string; className?: string }) => {
          if (editingLabel === labelKey) {
            return (
              <input
                autoFocus
                value={editingLabelValue}
                onChange={e => setEditingLabelValue(e.target.value)}
                onBlur={() => saveLabel(labelKey, editingLabelValue)}
                onKeyDown={e => { if (e.key === "Enter") saveLabel(labelKey, editingLabelValue); if (e.key === "Escape") setEditingLabel(null); }}
                className={cn("text-xs font-medium bg-transparent border-b-2 outline-none w-full", dm ? "border-indigo-400 text-white" : "border-indigo-500 text-slate-900")}
              />
            );
          }
          return (
            <div
              className={cn("inline-flex items-center gap-1.5 cursor-pointer rounded-md px-1.5 py-0.5 -ml-1.5 transition-colors group/lbl",
                dm ? "hover:bg-white/10" : "hover:bg-black/5"
              )}
              onClick={e => { e.stopPropagation(); setEditingLabel(labelKey); setEditingLabelValue(lbl(labelKey)); }}
              title="Haz clic para renombrar"
            >
              <span className={cls}>{lbl(labelKey)}</span>
              <Pencil className={cn("w-2.5 h-2.5 shrink-0 transition-colors", dm ? "text-slate-500 group-hover/lbl:text-indigo-400" : "text-slate-300 group-hover/lbl:text-indigo-500")} />
            </div>
          );
        };

        return (
          <>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 md:gap-4">
              <StatCard
                title={lbl("totalLeads")} value={stats.totalLeads} icon={Users}
                change={stats.totalLeads > 0 ? `+${stats.totalLeads}` : "0"} trend="up"
                variant="primary" darkMode={dm} onClick={() => setSelectedStat("chats")}
                subtitle={dateRange} editableTitle={<EditableTitle labelKey="totalLeads" className={cn("text-xs font-medium mt-1", dm ? "text-slate-400" : "text-slate-500")} />}
              />
              <StatCard
                title={lbl("wonLeads")} value={stats.wonLeads} icon={Trophy}
                change={stats.wonLeads > 0 ? `+${stats.wonLeads}` : undefined} trend="up"
                variant="success" darkMode={dm} onClick={() => setSelectedStat("won")}
                subtitle={`${stats.conversionRate}% conversión`} editableTitle={<EditableTitle labelKey="wonLeads" className={cn("text-xs font-medium mt-1", dm ? "text-slate-400" : "text-slate-500")} />}
              />
              <StatCard
                title={lbl("conversionRate")} value={`${stats.conversionRate}%`} icon={TrendingUp}
                change={Number(stats.conversionRate) > 0 ? `${stats.conversionRate}%` : undefined} trend="up"
                variant={Number(stats.conversionRate) >= 20 ? "success" : "warning"} darkMode={dm}
                onClick={() => setSelectedStat("conversion")} subtitle="Leads → Ventas" editableTitle={<EditableTitle labelKey="conversionRate" className={cn("text-xs font-medium mt-1", dm ? "text-slate-400" : "text-slate-500")} />}
              />
              <StatCard
                title={lbl("resolvedByAI")} value={stats.resolvedByAI} icon={Bot}
                change={stats.resolvedByAI > 0 ? `${stats.totalLeads > 0 ? Math.round((stats.resolvedByAI / stats.totalLeads) * 100) : 0}%` : undefined}
                trend="up" variant="purple" darkMode={dm} onClick={() => setSelectedStat("resolved")}
                subtitle="Atendidas por IA" editableTitle={<EditableTitle labelKey="resolvedByAI" className={cn("text-xs font-medium mt-1", dm ? "text-slate-400" : "text-slate-500")} />}
              />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 md:gap-4">
              <StatCard
                title={lbl("newLeads")} value={newLeads} icon={MessageCircle}
                variant="default" darkMode={dm} onClick={() => setSelectedStat("new")}
                subtitle="Sin calificar aún" editableTitle={<EditableTitle labelKey="newLeads" className={cn("text-xs font-medium mt-1", dm ? "text-slate-400" : "text-slate-500")} />}
              />
              <StatCard
                title={lbl("inNegotiation")} value={inNegotiation} icon={Activity}
                variant="warning" darkMode={dm} onClick={() => setSelectedStat("negotiation")}
                subtitle="Conversaciones activas" editableTitle={<EditableTitle labelKey="inNegotiation" className={cn("text-xs font-medium mt-1", dm ? "text-slate-400" : "text-slate-500")} />}
              />
              <StatCard
                title={lbl("handedToHuman")} value={stats.handedToHuman} icon={UserCheck}
                change={stats.handedToHuman > 0 ? `${stats.handedToHuman}` : undefined} trend="down"
                variant={stats.handedToHuman > 0 ? "danger" : "default"} darkMode={dm}
                onClick={() => setSelectedStat("handed")} subtitle="Requieren atención" editableTitle={<EditableTitle labelKey="handedToHuman" className={cn("text-xs font-medium mt-1", dm ? "text-slate-400" : "text-slate-500")} />}
              />
              <StatCard
                title={lbl("lostLeads")} value={lostLeads} icon={XCircle}
                variant={lostLeads > 0 ? "danger" : "default"} darkMode={dm}
                onClick={() => setSelectedStat("lost")} subtitle="Oportunidades perdidas" editableTitle={<EditableTitle labelKey="lostLeads" className={cn("text-xs font-medium mt-1", dm ? "text-slate-400" : "text-slate-500")} />}
              />
            </div>
          </>
        );
      })()}

      {/* ── Dormant Leads Alert Banner ── */}
      {dormantLeads.length > 0 && (
        <div className={cn("rounded-xl border p-3 md:p-4", dm ? "bg-amber-500/10 border-amber-500/20" : "bg-amber-50 border-amber-200")}>
          <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
            <div className="flex items-center gap-3">
              <div className={cn("w-9 h-9 rounded-lg flex items-center justify-center shrink-0", dm ? "bg-amber-500/20 text-amber-400" : "bg-amber-100 text-amber-600")}>
                <Clock className="w-5 h-5" />
              </div>
              <div>
                <p className={cn("font-semibold text-sm", dm ? "text-amber-300" : "text-amber-800")}>
                  {dormantLeads.length} lead{dormantLeads.length !== 1 ? "s" : ""} sin actividad hace +{dormantDays} días
                </p>
                <p className={cn("text-xs mt-0.5", dm ? "text-amber-400/70" : "text-amber-600")}>
                  {dormantLeads.slice(0, 3).map(l => l.name).join(", ")}{dormantLeads.length > 3 ? ` y ${dormantLeads.length - 3} más` : ""}
                </p>
              </div>
            </div>
            <div className="flex items-center gap-2 shrink-0">
              <button onClick={() => setDormantExpanded(v => !v)} className={cn("text-xs font-medium px-3 py-1.5 rounded-lg border transition-colors", dm ? "border-amber-500/30 text-amber-300 hover:bg-amber-500/10" : "border-amber-300 text-amber-700 hover:bg-amber-100")}>
                {dormantExpanded ? "Ocultar" : "Ver todos"}
              </button>
              <button onClick={() => navigate(dormantLeads.length === 1 ? `/chats?lead=${dormantLeads[0].id}` : "/chats")} className={cn("flex items-center gap-1 text-xs font-semibold px-3 py-1.5 rounded-lg transition-colors", dm ? "bg-amber-500/20 text-amber-300 hover:bg-amber-500/30" : "bg-amber-500 text-white hover:bg-amber-600")}>
                Ir a Leads <ChevronRight className="w-3 h-3" />
              </button>
            </div>
          </div>
          {dormantExpanded && (
            <div className="mt-3 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2">
              {dormantLeads.map(l => (
                <div key={l.id} onClick={() => navigate(`/chats?lead=${l.id}`)} className={cn("flex items-center gap-2 p-2 rounded-lg cursor-pointer border transition-colors", dm ? "bg-slate-800 border-slate-700 hover:bg-slate-700" : "bg-white border-amber-200 hover:bg-amber-50")}>
                  <div className={cn("w-7 h-7 rounded-full flex items-center justify-center text-xs font-bold shrink-0", dm ? "bg-amber-500/20 text-amber-300" : "bg-amber-100 text-amber-700")}>{(l.name || "?")[0].toUpperCase()}</div>
                  <div className="flex-1 min-w-0">
                    <p className={cn("text-xs font-medium truncate", dm ? "text-white" : "text-slate-900")}>{l.name}</p>
                    <p className={cn("text-[10px]", dm ? "text-slate-500" : "text-slate-400")}>{l.days_inactive}d · {l.status}</p>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* ── Goals + Calendario / Estado de Leads + Loss Reasons ── */}
      {(() => {
        const today = new Date(); today.setHours(0, 0, 0, 0);
        const upcoming = calendarEvents
          .filter(e => { const d = new Date(e.start_datetime); d.setHours(0, 0, 0, 0); return d >= today; })
          .sort((a, b) => new Date(a.start_datetime).getTime() - new Date(b.start_datetime).getTime());
        const todayEvents = upcoming.filter(e => {
          const d = new Date(e.start_datetime); d.setHours(0, 0, 0, 0);
          return d.getTime() === today.getTime();
        });
        const nextEvent = upcoming[0];
        const calLbl = cn("text-xs font-medium", dm ? "text-slate-400" : "text-slate-500");
        const calVal = cn("text-xl font-bold mt-0.5", dm ? "text-white" : "text-slate-900");
        const calSub = cn("text-xs mt-1", dm ? "text-slate-500" : "text-slate-400");

        const total = stats.totalLeads || 1;
        const statusBreakdown = [
          { label: "Nuevo", count: statusCounts["Nuevo"] || 0, color: "bg-blue-500", text: dm ? "text-blue-400" : "text-blue-600" },
          { label: "Calificado", count: statusCounts["Calificado"] || 0, color: "bg-amber-500", text: dm ? "text-amber-400" : "text-amber-600" },
          { label: "En Negociación", count: statusCounts["En Negociación"] || 0, color: "bg-purple-500", text: dm ? "text-purple-400" : "text-purple-600" },
          { label: "Cerrado Ganado", count: statusCounts["Cerrado Ganado"] || 0, color: "bg-emerald-500", text: dm ? "text-emerald-400" : "text-emerald-600" },
          { label: "Cerrado Perdido", count: statusCounts["Cerrado Perdido"] || 0, color: "bg-rose-500", text: dm ? "text-rose-400" : "text-rose-600" },
        ];

        return (
          <>
      {/* Grid 1: Goals + Calendario */}
      {canShowGoals && <div className="grid grid-cols-1 lg:grid-cols-2 gap-4 md:gap-6">
        {/* Goals Panel — fully editable names, icons, and targets */}
        <div className={card}>
          <div className="flex items-center justify-between mb-5">
            <div className="flex items-center gap-2">
              <div className={cn("w-8 h-8 rounded-lg flex items-center justify-center", dm ? "bg-indigo-500/15 text-indigo-400" : "bg-indigo-50 text-indigo-600")}>
                <Target className="w-4 h-4" />
              </div>
              <span className={cn("font-semibold text-sm", dm ? "text-white" : "text-slate-900")}>Objetivos del Mes</span>
            </div>
            {canEditGoals && (
              <button onClick={() => { setEditingGoals(v => !v); }} className={cn("flex items-center gap-1.5 text-xs font-medium px-3 py-1.5 rounded-lg border transition-colors", editingGoals ? (dm ? "bg-indigo-500/20 border-indigo-500/30 text-indigo-300" : "bg-indigo-50 border-indigo-200 text-indigo-600") : (dm ? "border-slate-700 text-slate-400 hover:bg-slate-800" : "border-slate-200 text-slate-500 hover:bg-slate-50"))}>
                <Pencil className="w-3 h-3" /> {editingGoals ? "Editando..." : "Editar"}
              </button>
            )}
          </div>
          <div className="space-y-4">
            {goals.length === 0 ? (
              <p className={cn("text-sm text-center py-4", dm ? "text-slate-500" : "text-slate-400")}>Cargando objetivos...</p>
            ) : goals.map(g => {
              const draft = goalDraft[g.goal_type];
              return (
                <div key={g.goal_type}>
                  <div className="flex items-center justify-between mb-1.5">
                    {editingGoals ? (
                      <div className="flex items-center gap-1.5 flex-1 mr-2">
                        <input
                          value={draft?.icon ?? g.icon} placeholder="🏆"
                          onChange={e => setGoalDraft(d => ({ ...d, [g.goal_type]: { ...d[g.goal_type], icon: e.target.value } }))}
                          className={cn("w-8 text-center text-sm rounded border outline-none py-0.5", dm ? "bg-slate-800 border-slate-600 text-white" : "bg-white border-slate-300 text-slate-900")}
                        />
                        <input
                          value={draft?.label ?? g.label} placeholder="Nombre del objetivo"
                          onChange={e => setGoalDraft(d => ({ ...d, [g.goal_type]: { ...d[g.goal_type], label: e.target.value } }))}
                          className={cn("flex-1 text-xs font-medium rounded border outline-none px-2 py-0.5", dm ? "bg-slate-800 border-slate-600 text-white" : "bg-white border-slate-300 text-slate-900")}
                        />
                      </div>
                    ) : (
                      <span className={cn("text-sm font-medium flex items-center gap-1.5", dm ? "text-slate-300" : "text-slate-700")}>
                        <span>{g.icon}</span> {g.label}
                      </span>
                    )}
                    {editingGoals ? (
                      <div className="flex items-center gap-1 shrink-0">
                        <span className={cn("text-xs", dm ? "text-slate-400" : "text-slate-500")}>{g.current} /</span>
                        <input
                          type="number" min="0"
                          value={draft?.target ?? g.target}
                          onChange={e => setGoalDraft(d => ({ ...d, [g.goal_type]: { ...d[g.goal_type], target: parseInt(e.target.value) || 0 } }))}
                          className={cn("w-16 text-xs text-center px-1 py-0.5 rounded border outline-none", dm ? "bg-slate-800 border-slate-600 text-white" : "bg-white border-slate-300 text-slate-900")}
                        />
                      </div>
                    ) : (
                      <span className={cn("text-xs font-semibold", dm ? "text-slate-300" : "text-slate-700")}>{g.current} / {g.target || "—"}</span>
                    )}
                  </div>
                  <div className={cn("h-2.5 rounded-full overflow-hidden", dm ? "bg-slate-700" : "bg-slate-100")}>
                    <div
                      className={cn("h-full rounded-full transition-all duration-500", g.percentage >= 100 ? "bg-emerald-500" : g.percentage >= 60 ? "bg-indigo-500" : g.percentage >= 30 ? "bg-amber-500" : "bg-slate-400")}
                      style={{ width: `${g.target > 0 ? g.percentage : 0}%` }}
                    />
                  </div>
                  <div className="flex justify-between mt-1">
                    <span className={cn("text-[10px]", dm ? "text-slate-500" : "text-slate-400")}>{g.target > 0 ? `${g.percentage}%` : "Sin meta definida"}</span>
                    {g.percentage >= 100 && <span className="text-[10px] text-emerald-500 font-semibold">✓ Meta cumplida</span>}
                  </div>
                </div>
              );
            })}
          </div>
          {editingGoals && (
            <button
              disabled={goalSaving}
              onClick={async () => {
                setGoalSaving(true);
                try {
                  await Promise.all(Object.entries(goalDraft).map(([type, d]) => api.setDashboardGoal(type, d.target, d.label, d.icon)));
                  const updated = await api.getDashboardGoals();
                  setGoals(updated);
                  setGoalDraft(Object.fromEntries(updated.map(x => [x.goal_type, { target: x.target, label: x.label, icon: x.icon }])));
                  setEditingGoals(false);
                } catch (e) { console.error(e); }
                finally { setGoalSaving(false); }
              }}
              className={cn("mt-4 w-full py-2 rounded-lg text-sm font-semibold text-white transition-colors", goalSaving ? "bg-indigo-400 cursor-not-allowed" : "bg-indigo-600 hover:bg-indigo-500")}
            >
              {goalSaving ? "Guardando..." : "Guardar objetivos"}
            </button>
          )}
        </div>

        {/* Calendario */}
        <div className={card}>
          <div className="flex items-center justify-between mb-4">
            <div className="flex items-center gap-2">
              <div className={cn("w-8 h-8 rounded-lg flex items-center justify-center", dm ? "bg-indigo-500/15 text-indigo-400" : "bg-indigo-50 text-indigo-600")}>
                <CalendarCheck className="w-4 h-4" />
              </div>
              <span className={cn("font-semibold text-sm", dm ? "text-white" : "text-slate-900")}>Calendario</span>
              {todayEvents.length > 0 && <span className="text-[10px] font-semibold px-1.5 py-0.5 rounded-full bg-indigo-500 text-white">{todayEvents.length} hoy</span>}
            </div>
            <button onClick={() => navigate("/calendar")} className={cn("text-xs font-medium hover:underline", dm ? "text-indigo-400" : "text-indigo-600")}>Ver agenda →</button>
          </div>
          <div className="grid grid-cols-3 gap-3 mb-4">
            {[
              { label: "Hoy", val: todayEvents.length, sub: todayEvents.length !== 1 ? "citas" : "cita", highlight: todayEvents.length > 0 },
              { label: "Este mes", val: upcoming.length, sub: "próximas" },
              { label: "Total mes", val: calendarEvents.length, sub: "agendadas" },
            ].map(item => (
              <div key={item.label} className={cn("rounded-lg p-3", dm ? "bg-slate-800" : "bg-slate-50")}>
                <p className={calLbl}>{item.label}</p>
                <p className={cn(calVal, item.highlight && "text-indigo-500")}>{item.val}</p>
                <p className={calSub}>{item.sub}</p>
              </div>
            ))}
          </div>
          {nextEvent ? (
            <div className={cn("flex items-start gap-2.5 px-3 py-2.5 rounded-lg", dm ? "bg-indigo-900/20 border border-indigo-800/40" : "bg-indigo-50 border border-indigo-100")}>
              <CalendarCheck className={cn("w-3.5 h-3.5 mt-0.5 shrink-0", dm ? "text-indigo-400" : "text-indigo-600")} />
              <div>
                <p className={cn("text-xs font-semibold", dm ? "text-indigo-200" : "text-indigo-800")}>{nextEvent.title}</p>
                <p className={cn("text-xs mt-0.5", dm ? "text-indigo-400" : "text-indigo-600")}>
                  {new Date(nextEvent.start_datetime).toLocaleDateString(locale, { weekday: "long", day: "numeric", month: "short" })} · {new Date(nextEvent.start_datetime).toLocaleTimeString(locale, { hour: "2-digit", minute: "2-digit" })}
                </p>
              </div>
            </div>
          ) : (
            <p className={cn("text-xs text-center py-2", dm ? "text-slate-500" : "text-slate-400")}>Sin citas próximas este mes</p>
          )}
        </div>
      </div>}

      {/* Grid 2: Estado de Leads + Loss Reasons */}
      {canShowLeadStatus && <div className="grid grid-cols-1 lg:grid-cols-2 gap-4 md:gap-6">
        {/* Estado de Leads */}
        <div className={card}>
          <div className="flex items-center justify-between mb-5">
            <div className="flex items-center gap-2">
              <div className={cn("w-8 h-8 rounded-lg flex items-center justify-center", dm ? "bg-indigo-500/15 text-indigo-400" : "bg-indigo-50 text-indigo-600")}>
                <Users className="w-4 h-4" />
              </div>
              <span className={cn("font-semibold text-sm", dm ? "text-white" : "text-slate-900")}>Estado de Leads</span>
            </div>
            <button onClick={() => navigate("/chats")} className={cn("text-xs font-medium hover:underline", dm ? "text-indigo-400" : "text-indigo-600")}>Ver todos →</button>
          </div>
          <div className="space-y-3">
            {statusBreakdown.map(item => (
              <div key={item.label}>
                <div className="flex items-center justify-between mb-1">
                  <span className={cn("text-xs font-medium", dm ? "text-slate-300" : "text-slate-700")}>{item.label}</span>
                  <span className={cn("text-xs font-bold tabular-nums", item.text)}>
                    {item.count} <span className={cn("font-normal", dm ? "text-slate-500" : "text-slate-400")}>({Math.round((item.count / total) * 100)}%)</span>
                  </span>
                </div>
                <div className={cn("h-1.5 rounded-full overflow-hidden", dm ? "bg-slate-800" : "bg-slate-100")}>
                  <div
                    className={cn("h-full rounded-full transition-all duration-500", item.color)}
                    style={{ width: `${Math.round((item.count / total) * 100)}%` }}
                  />
                </div>
              </div>
            ))}
          </div>
          <div className={cn("mt-4 pt-4 border-t flex items-center justify-between", dm ? "border-slate-800" : "border-slate-100")}>
            <span className={cn("text-xs", dm ? "text-slate-500" : "text-slate-400")}>Total en el período</span>
            <span className={cn("text-sm font-bold", dm ? "text-white" : "text-slate-900")}>{stats.totalLeads} leads</span>
          </div>
        </div>

        {/* Loss Reasons — Premium redesign */}
        <div className={card}>
          <div className="flex items-center justify-between mb-5">
            <div className="flex items-center gap-2">
              <div className={cn("w-8 h-8 rounded-lg flex items-center justify-center", dm ? "bg-rose-500/15 text-rose-400" : "bg-rose-50 text-rose-600")}>
                <AlertTriangle className="w-4 h-4" />
              </div>
              <span className={cn("font-semibold text-sm", dm ? "text-white" : "text-slate-900")}>Top Razones de Pérdida</span>
            </div>
            {lossReasons.length > 0 && (
              <span className={cn("text-[10px] font-semibold px-2 py-0.5 rounded-full", dm ? "bg-rose-500/15 text-rose-400" : "bg-rose-50 text-rose-600")}>
                {lossReasons.reduce((s, r) => s + r.count, 0)} perdidos
              </span>
            )}
          </div>
          {lossReasons.length === 0 ? (
            <div className="flex flex-col items-center justify-center py-10 gap-3">
              <div className={cn("w-14 h-14 rounded-2xl flex items-center justify-center", dm ? "bg-emerald-500/10" : "bg-emerald-50")}>
                <Trophy className={cn("w-7 h-7", dm ? "text-emerald-400" : "text-emerald-500")} />
              </div>
              <div className="text-center">
                <p className={cn("text-sm font-semibold", dm ? "text-slate-300" : "text-slate-700")}>¡Sin pérdidas registradas!</p>
                <p className={cn("text-xs mt-0.5", dm ? "text-slate-500" : "text-slate-400")}>No hay leads perdidos con razón asignada</p>
              </div>
            </div>
          ) : (
            <div className="space-y-2.5">
              {lossReasons.map((r, i) => {
                const rankColors = [
                  { bg: dm ? "bg-rose-500/10 border-rose-500/20" : "bg-rose-50 border-rose-100", bar: "from-rose-500 to-rose-400", text: dm ? "text-rose-400" : "text-rose-600", badge: dm ? "bg-rose-500/20 text-rose-300" : "bg-rose-100 text-rose-700", rankBg: dm ? "bg-rose-500/20 text-rose-300" : "bg-rose-500 text-white" },
                  { bg: dm ? "bg-orange-500/10 border-orange-500/20" : "bg-orange-50 border-orange-100", bar: "from-orange-500 to-orange-400", text: dm ? "text-orange-400" : "text-orange-600", badge: dm ? "bg-orange-500/20 text-orange-300" : "bg-orange-100 text-orange-700", rankBg: dm ? "bg-orange-500/20 text-orange-300" : "bg-orange-500 text-white" },
                  { bg: dm ? "bg-amber-500/10 border-amber-500/20" : "bg-amber-50 border-amber-100", bar: "from-amber-500 to-amber-400", text: dm ? "text-amber-400" : "text-amber-600", badge: dm ? "bg-amber-500/20 text-amber-300" : "bg-amber-100 text-amber-700", rankBg: dm ? "bg-amber-500/20 text-amber-300" : "bg-amber-500 text-white" },
                ];
                const c = rankColors[Math.min(i, rankColors.length - 1)];
                const rankEmoji = ["🥇", "🥈", "🥉"][i] || `#${i + 1}`;
                return (
                  <div key={i} className={cn("rounded-xl border p-3 transition-all hover:shadow-sm", c.bg)}>
                    <div className="flex items-start gap-3">
                      <div className={cn("w-7 h-7 rounded-lg flex items-center justify-center text-xs font-bold shrink-0", c.rankBg)}>
                        {i < 3 ? rankEmoji : `${i + 1}`}
                      </div>
                      <div className="flex-1 min-w-0">
                        <div className="flex items-center justify-between gap-2 mb-1.5">
                          <p className={cn("text-xs font-semibold truncate", dm ? "text-slate-200" : "text-slate-800")} title={r.reason}>
                            {r.reason}
                          </p>
                          <div className="flex items-center gap-1.5 shrink-0">
                            <span className={cn("text-[10px] font-bold px-1.5 py-0.5 rounded-md", c.badge)}>
                              {r.count}x
                            </span>
                            <span className={cn("text-xs font-extrabold tabular-nums", c.text)}>
                              {r.percentage}%
                            </span>
                          </div>
                        </div>
                        <div className={cn("h-2 rounded-full overflow-hidden", dm ? "bg-slate-700/60" : "bg-white/80")}>
                          <div className={cn("h-full rounded-full bg-gradient-to-r transition-all duration-700 ease-out", c.bar)} style={{ width: `${r.percentage}%` }} />
                        </div>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </div>}
    </>
  );
})()}

      {/* ── Charts Row ── */}
      {canShowCharts && <div className="grid grid-cols-1 lg:grid-cols-3 gap-4 md:gap-6">
        {/* Area Chart */}
        <div className={cn("lg:col-span-2 p-4 md:p-6 rounded-xl border shadow-sm", dm ? "bg-slate-900 border-slate-700/60" : "bg-white border-slate-200")}>
          <h3 className={cn("text-base md:text-lg font-semibold mb-4 md:mb-6", dm ? "text-white" : "text-slate-900")}>Volumen de Interacciones</h3>
          <div className="h-56 sm:h-64 md:h-80">
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={chartData} margin={{ top: 10, right: 10, left: -20, bottom: 0 }}>
                <defs>
                  <linearGradient id="colorLeads" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor="#6366f1" stopOpacity={dm ? 0.4 : 0.3} />
                    <stop offset="95%" stopColor="#6366f1" stopOpacity={0} />
                  </linearGradient>
                  <linearGradient id="colorConv" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor="#10b981" stopOpacity={dm ? 0.4 : 0.3} />
                    <stop offset="95%" stopColor="#10b981" stopOpacity={0} />
                  </linearGradient>
                </defs>
                <CartesianGrid strokeDasharray="3 3" vertical={false} stroke={dm ? "#1e293b" : "#e2e8f0"} />
                <XAxis dataKey="name" axisLine={false} tickLine={false} tick={{ fill: dm ? '#64748b' : '#94a3b8', fontSize: 11 }} dy={10} />
                <YAxis axisLine={false} tickLine={false} tick={{ fill: dm ? '#64748b' : '#94a3b8', fontSize: 11 }} />
                <Tooltip contentStyle={{ borderRadius: '10px', border: `1px solid ${dm ? '#334155' : '#e2e8f0'}`, backgroundColor: dm ? '#1e293b' : '#fff', color: dm ? '#f1f5f9' : '#1e293b', boxShadow: '0 4px 20px rgba(0,0,0,0.15)' }} />
                <Legend verticalAlign="top" height={36} iconType="circle" wrapperStyle={{ fontSize: '11px', color: dm ? '#94a3b8' : '#64748b' }} />
                <Area type="monotone" dataKey="leads" name="Total Leads" stroke="#6366f1" strokeWidth={2} fillOpacity={1} fill="url(#colorLeads)" />
                <Area type="monotone" dataKey="conv" name="Conversiones" stroke="#10b981" strokeWidth={2} fillOpacity={1} fill="url(#colorConv)" />
              </AreaChart>
            </ResponsiveContainer>
          </div>
        </div>

        {/* Donut chart */}
        <div className={card}>
          <h3 className={cn("text-base md:text-lg font-semibold mb-4 md:mb-6", dm ? "text-white" : "text-slate-900")}>
            Canales de Adquisición
          </h3>
          <div className="h-56 sm:h-64 md:h-80">
            <ResponsiveContainer width="100%" height="100%">
              <PieChart>
                <Pie data={channelChartData} cx="50%" cy="45%" innerRadius={55} outerRadius={78} paddingAngle={4} dataKey="value">
                  {channelChartData.map((_e, i) => (
                    <Cell key={i} fill={leads.length === 0 ? (dm ? "#334155" : "#e2e8f0") : COLORS[i % COLORS.length]} />
                  ))}
                </Pie>
                <Tooltip contentStyle={tooltipStyle} />
                <Legend verticalAlign="bottom" height={36} iconType="circle" wrapperStyle={{ fontSize: "11px", color: chartText }} />
              </PieChart>
            </ResponsiveContainer>
          </div>
        </div>
      </div>}

      {/* ── Bottom Row: Funnel + Asistente + Audiencia ── */}
      {canShowInsights && <div className="grid grid-cols-1 lg:grid-cols-3 gap-4 md:gap-6">
        {/* Funnel */}
        <div className={card}>
          <h3 className={cn("text-base font-semibold mb-4 md:mb-6", dm ? "text-white" : "text-slate-900")}>
            Embudo de Conversión
          </h3>
          <div className="h-52 md:h-64">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={funnelData.length > 0 ? funnelData : [
                { name: "Tráfico", value: 0 }, { name: "Chats", value: 0 },
                { name: "Calificados", value: 0 }, { name: "Ventas", value: 0 },
              ]} layout="vertical" margin={{ top: 5, right: 20, left: 30, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 3" horizontal={false} stroke={chartGrid} />
                <XAxis type="number" axisLine={false} tickLine={false} tick={{ fill: chartText, fontSize: 11 }} />
                <YAxis dataKey="name" type="category" axisLine={false} tickLine={false} tick={{ fill: chartText, fontSize: 11 }} width={80} />
                <Tooltip cursor={{ fill: dm ? "#1e293b" : "#f8fafc" }} contentStyle={tooltipStyle} />
                <Bar dataKey="value" name="Volumen" radius={[0, 4, 4, 0]} barSize={22}>
                  {(funnelData.length > 0 ? funnelData : [0, 0, 0, 0]).map((_e, i) => (
                    <Cell key={i} fill={["#94a3b8", "#8b5cf6", "#3b82f6", "#10b981"][i]} />
                  ))}
                </Bar>
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>

        {/* Asistente Sellia */}
        <div className={cn(card, "flex flex-col")}>
          <div className="flex items-center justify-between mb-4 md:mb-5">
            <h3 className={cn("text-base font-semibold flex items-center gap-2", dm ? "text-white" : "text-slate-900")}>
              <BrainCircuit className="w-4 h-4 text-indigo-500" /> Sellia Insights
            </h3>
            <span className={cn("flex items-center gap-1.5 text-[10px] font-semibold px-2 py-0.5 rounded-full border",
              dm ? "text-emerald-400 bg-emerald-500/10 border-emerald-500/20" : "text-emerald-600 bg-emerald-50 border-emerald-100"
            )}>
              <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 animate-pulse" /> En vivo
            </span>
          </div>
          <div className="flex-1 space-y-4 overflow-hidden">
            <div>
              <p className={cn("text-[10px] font-bold uppercase tracking-wider mb-2", dm ? "text-slate-500" : "text-slate-400")}>Oportunidades</p>
              <ul className="space-y-1.5">
                {(insights.opportunities || []).map((o: string, i: number) => (
                  <li key={i} className={cn("flex items-start gap-2 text-xs p-2 rounded-lg border",
                    dm ? "bg-emerald-500/10 border-emerald-500/20 text-slate-200" : "bg-emerald-50 border-emerald-100 text-slate-700"
                  )}>
                    <CheckCircle2 className="w-3.5 h-3.5 text-emerald-500 shrink-0 mt-0.5" />{o}
                  </li>
                ))}
              </ul>
            </div>
            <div className="grid grid-cols-2 gap-3">
              {[
                { label: "Puntos de Dolor", items: insights.painPoints, colorDm: "bg-rose-500/10 border-rose-500/20 text-rose-300", color: "bg-rose-50 border-rose-100 text-rose-700" },
                { label: "Necesidades", items: insights.needs, colorDm: "bg-blue-500/10 border-blue-500/20 text-blue-300", color: "bg-blue-50 border-blue-100 text-blue-700" },
              ].map(({ label, items, colorDm, color }) => (
                <div key={label}>
                  <p className={cn("text-[10px] font-bold uppercase tracking-wider mb-1.5", dm ? "text-slate-500" : "text-slate-400")}>{label}</p>
                  <div className="flex flex-wrap gap-1">
                    {(items || []).map((item: string, i: number) => (
                      <span key={i} className={cn("px-1.5 py-0.5 rounded text-[10px] font-medium border", dm ? colorDm : color)}>{item}</span>
                    ))}
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>

        {/* Audiencia Lookalike */}
        <div className={cn(card, "flex flex-col")}>
          <div className="flex items-center justify-between mb-4 md:mb-5">
            <h3 className={cn("text-base font-semibold flex items-center gap-2", dm ? "text-white" : "text-slate-900")}>
              <Target className="w-4 h-4 text-indigo-500" /> Audiencia Lookalike
            </h3>
          </div>
          <div className="flex-1 space-y-3">
            <div>
              <p className={cn("text-[10px] font-bold uppercase tracking-wider mb-1", dm ? "text-slate-500" : "text-slate-400")}>Demografía</p>
              <p className={cn("text-xs font-medium", dm ? "text-slate-200" : "text-slate-700")}>{insights.demographics}</p>
            </div>
            {[
              { platform: "Meta Ads", key: "meta" as const },
              { platform: "Google Ads", key: "google" as const },
              { platform: "LinkedIn Ads", key: "linkedin" as const },
            ].map(({ platform, key }) => (
              <div key={key} className={cn("rounded-lg p-3 border", dm ? "bg-slate-800 border-slate-700" : "bg-slate-50 border-slate-200")}>
                <div className="flex justify-between items-center mb-1">
                  <p className={cn("text-[10px] font-bold", dm ? "text-slate-400" : "text-slate-500")}>{platform}</p>
                  <button
                    onClick={() => navigator.clipboard.writeText(insights.platformParams?.[key] || "")}
                    className="text-[10px] text-indigo-500 font-medium hover:underline"
                  >Copiar</button>
                </div>
                <p className={cn("text-xs font-medium", dm ? "text-slate-200" : "text-slate-800")}>{insights.platformParams?.[key] || "—"}</p>
              </div>
            ))}
          </div>
        </div>
      </div>}

      {/* ── Recent Leads Table ── */}
      {canShowRecentLeads && <div className={cn("rounded-xl border shadow-sm overflow-hidden", dm ? "bg-slate-900 border-slate-800" : "bg-white border-slate-200")}>
        <div className={cn("px-4 md:px-6 py-3 md:py-4 border-b flex justify-between items-center", dm ? "border-slate-800" : "border-slate-200")}>
          <div>
            <h3 className={cn("text-sm md:text-base font-semibold", dm ? "text-white" : "text-slate-900")}>Leads Recientes</h3>
            <p className={cn("text-xs mt-0.5", dm ? "text-slate-500" : "text-slate-400")}>Últimos 5 leads creados</p>
          </div>
          <button
            onClick={() => navigate("/chats")}
            className="text-xs font-medium text-indigo-500 hover:text-indigo-400 hover:underline transition-colors"
          >
            Ver todos →
          </button>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-sm min-w-[500px]">
            <thead className={cn("text-[11px] uppercase border-b", dm ? "text-slate-500 bg-slate-800/50 border-slate-800" : "text-slate-400 bg-slate-50 border-slate-200")}>
              <tr>
                <th className="px-4 md:px-6 py-3 font-semibold text-left">Lead</th>
                <th className="px-4 md:px-6 py-3 font-semibold text-left">Canal</th>
                <th className="px-4 md:px-6 py-3 font-semibold text-left">Score</th>
                <th className="px-4 md:px-6 py-3 font-semibold text-left">Estado</th>
                <th className="px-4 md:px-6 py-3 font-semibold text-left">Creado</th>
              </tr>
            </thead>
            <tbody className={cn(dm ? "divide-y divide-slate-800" : "divide-y divide-slate-100")}>
              {recentLeads.length === 0 ? (
                <tr>
                  <td colSpan={5} className={cn("px-4 md:px-6 py-8 md:py-10 text-center text-sm", dm ? "text-slate-500" : "text-slate-400")}>
                    No hay leads aún. Ve a <button onClick={() => navigate("/chats")} className="text-indigo-500 hover:underline">Leads</button> para agregar uno.
                  </td>
                </tr>
              ) : recentLeads.map((lead) => (
                <tr
                  key={lead.id}
                  onClick={() => navigate("/chats")}
                  className={cn("cursor-pointer transition-colors", dm ? "hover:bg-slate-800/70" : "hover:bg-slate-50/80")}
                >
                  <td className="px-4 md:px-6 py-3 md:py-4">
                    <div className="flex items-center gap-2 md:gap-3">
                      <div className={cn("w-7 h-7 md:w-8 md:h-8 rounded-full flex items-center justify-center text-xs font-bold shrink-0",
                        dm ? "bg-indigo-500/15 text-indigo-300" : "bg-indigo-100 text-indigo-700"
                      )}>
                        {(lead.name || "?")[0].toUpperCase()}
                      </div>
                      <div>
                        <div className={cn("font-medium text-sm", dm ? "text-white" : "text-slate-900")}>{lead.name}</div>
                        <div className={cn("text-xs", dm ? "text-slate-500" : "text-slate-400")}>{lead.company || "—"}</div>
                      </div>
                    </div>
                  </td>
                  <td className={cn("px-4 md:px-6 py-3 md:py-4 text-sm", dm ? "text-slate-400" : "text-slate-600")}>
                    <span className={cn("inline-flex items-center gap-1 px-2 py-0.5 rounded text-xs font-medium",
                      dm ? "bg-slate-800 text-slate-300" : "bg-slate-100 text-slate-600"
                    )}>{lead.channel}</span>
                  </td>
                  <td className="px-4 md:px-6 py-3 md:py-4"><ScoreBar score={lead.score} /></td>
                  <td className="px-4 md:px-6 py-3 md:py-4"><StatusBadge status={lead.status} /></td>
                  <td className={cn("px-4 md:px-6 py-3 md:py-4 text-xs", dm ? "text-slate-500" : "text-slate-400")}>
                    {lead.created_at ? formatDate(lead.created_at, { time: true }) : "—"}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>}

      {/* ── Stat Detail Modal ── */}
      {selectedStat && (
        <div className="fixed inset-0 bg-slate-900/60 backdrop-blur-sm flex items-center justify-center z-50 p-4">
          <div className={cn("rounded-2xl w-full max-w-lg shadow-2xl border overflow-hidden", dm ? "bg-slate-900 border-slate-700" : "bg-white border-slate-200")}>
            <div className={cn("px-6 py-4 border-b flex justify-between items-center", dm ? "border-slate-800 bg-slate-800/50" : "border-slate-100 bg-slate-50")}>
              <h3 className={cn("text-base font-bold", dm ? "text-white" : "text-slate-900")}>
                {selectedStat === "chats" && "Todas las Conversaciones"}
                {selectedStat === "won" && "Ventas Cerradas"}
                {selectedStat === "resolved" && "Resueltas por Sellia"}
                {selectedStat === "handed" && "Derivadas a Humano"}
                {selectedStat === "new" && "Leads Nuevos"}
                {selectedStat === "negotiation" && "En Negociación"}
                {selectedStat === "lost" && "Cerrado Perdido"}
                {selectedStat === "conversion" && "Análisis de Conversión"}
              </h3>
              <button onClick={() => setSelectedStat(null)} className={cn("p-1.5 rounded-lg transition-colors", dm ? "text-slate-400 hover:bg-slate-700" : "text-slate-400 hover:bg-slate-100")}>
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-5 max-h-[60vh] overflow-y-auto space-y-2">
              {selectedStat === "conversion" ? (
                <div className="grid grid-cols-2 gap-3">
                  {[
                    { label: "Total Leads", val: stats.totalLeads, color: "text-indigo-500" },
                    { label: "Cerrado Ganado", val: stats.wonLeads, color: "text-emerald-500" },
                    { label: "Tasa de Conversión", val: `${stats.conversionRate}%`, color: "text-amber-500" },
                    { label: "Cerrado Perdido", val: lostLeads, color: "text-rose-500" },
                    { label: "En Negociación", val: inNegotiation, color: "text-purple-500" },
                    { label: "Calificados", val: qualified, color: "text-blue-500" },
                  ].map(item => (
                    <div key={item.label} className={cn("p-4 rounded-xl border text-center", dm ? "bg-slate-800 border-slate-700" : "bg-slate-50 border-slate-200")}>
                      <div className={cn("text-2xl font-bold", item.color)}>{item.val}</div>
                      <div className={cn("text-xs mt-1", dm ? "text-slate-400" : "text-slate-500")}>{item.label}</div>
                    </div>
                  ))}
                </div>
              ) : (
                (() => {
                  // Apply the same date filter as the dashboard stats
                  const dateParams = getDateParams(dateRange);
                  const fromMs = dateParams.from ? new Date(dateParams.from).getTime() : null;
                  const toMs = dateParams.to ? new Date(dateParams.to).getTime() : null;
                  const dateFilteredLeads = leads.filter(c => {
                    if (!fromMs && !toMs) return true;
                    const raw = c.createdAt || c.created_at || '';
                    const normalized = typeof raw === 'string' && raw.includes(' ') && !raw.includes('T')
                      ? raw.replace(' ', 'T') + 'Z'
                      : raw;
                    const t = raw ? new Date(normalized).getTime() : 0;
                    return (!fromMs || t >= fromMs) && (!toMs || t <= toMs);
                  });

                  const filterMap: Record<string, (c: any) => boolean> = {
                    chats: () => true,
                    won: c => c.status === "Cerrado Ganado",
                    resolved: c => !c.humanMode && ["Calificado", "En Negociación", "Cerrado Ganado", "Cerrado Perdido"].includes(c.status),
                    handed: c => !!c.humanMode,
                    new: c => c.status === "Nuevo",
                    negotiation: c => c.status === "En Negociación",
                    lost: c => c.status === "Cerrado Perdido",
                  };
                  const filtered = dateFilteredLeads.filter(filterMap[selectedStat] || (() => true));
                  if (filtered.length === 0) return (
                    <p className={cn("text-center py-6 text-sm", dm ? "text-slate-400" : "text-slate-500")}>
                      No hay leads en esta categoría.
                    </p>
                  );
                  const statusMeta: Record<string, { color: string; bg: string; icon: string; defaultReason: string }> = {
                    'Cerrado Ganado': { color: 'text-emerald-600', bg: 'bg-emerald-50 border-emerald-200', icon: '🏆', defaultReason: 'Venta confirmada exitosamente' },
                    'Cerrado Perdido': { color: 'text-rose-600', bg: 'bg-rose-50 border-rose-200', icon: '❌', defaultReason: 'Cliente rechazó la oferta' },
                    'En Negociación': { color: 'text-amber-600', bg: 'bg-amber-50 border-amber-200', icon: '💬', defaultReason: 'Conversación activa en proceso' },
                    'Calificado': { color: 'text-blue-600', bg: 'bg-blue-50 border-blue-200', icon: '⭐', defaultReason: 'Mostró interés en el servicio' },
                    'Nuevo': { color: 'text-slate-500', bg: 'bg-slate-50 border-slate-200', icon: '👤', defaultReason: 'Sin conversación registrada aún' },
                  };
                  const statusMetaDark: Record<string, { color: string; bg: string }> = {
                    'Cerrado Ganado': { color: 'text-emerald-400', bg: 'bg-emerald-500/10 border-emerald-500/20' },
                    'Cerrado Perdido': { color: 'text-rose-400', bg: 'bg-rose-500/10 border-rose-500/20' },
                    'En Negociación': { color: 'text-amber-400', bg: 'bg-amber-500/10 border-amber-500/20' },
                    'Calificado': { color: 'text-blue-400', bg: 'bg-blue-500/10 border-blue-500/20' },
                    'Nuevo': { color: 'text-slate-400', bg: 'bg-slate-800 border-slate-700' },
                  };
                  return filtered.map(chat => {
                    const meta = statusMeta[chat.status] || statusMeta['Nuevo'];
                    const metaDark = statusMetaDark[chat.status] || statusMetaDark['Nuevo'];
                    const reason = chat.status_reason || meta.defaultReason;
                    const score = typeof chat.score === 'number' ? chat.score : 0;
                    return (
                      <div
                        key={chat.id}
                        onClick={() => { setSelectedStat(null); navigate(`/chats?lead=${chat.id}`); }}
                        className={cn("rounded-xl border cursor-pointer transition-all hover:scale-[1.01] hover:shadow-md",
                          dm ? "bg-slate-800/60 border-slate-700 hover:bg-slate-800" : "bg-white border-slate-200 hover:border-slate-300"
                        )}
                      >
                        <div className="p-4">
                          {/* Header: avatar + name + badge */}
                          <div className="flex items-center justify-between mb-3">
                            <div className="flex items-center gap-3">
                              <div className={cn("w-9 h-9 rounded-full flex items-center justify-center text-sm font-bold shrink-0",
                                dm ? metaDark.bg + " " + metaDark.color : "bg-indigo-100 text-indigo-700"
                              )}>{(chat.name || "?")[0].toUpperCase()}</div>
                              <div>
                                <div className={cn("font-semibold text-sm", dm ? "text-white" : "text-slate-900")}>{chat.name}</div>
                                {chat.company && <div className={cn("text-xs", dm ? "text-slate-500" : "text-slate-400")}>{chat.company}</div>}
                              </div>
                            </div>
                            <StatusBadge status={chat.status} />
                          </div>

                          {/* Reason box */}
                          <div className={cn("rounded-lg border px-3 py-2 flex items-start gap-2 mb-3",
                            dm ? metaDark.bg : meta.bg
                          )}>
                            <span className="text-base leading-none mt-0.5">{meta.icon}</span>
                            <p className={cn("text-xs font-medium leading-relaxed", dm ? metaDark.color : meta.color)}>
                              {reason}
                            </p>
                          </div>

                          {/* Footer: score bar */}
                          <div className="flex items-center gap-2">
                            <span className={cn("text-xs", dm ? "text-slate-500" : "text-slate-400")}>Score</span>
                            <div className={cn("flex-1 h-1.5 rounded-full overflow-hidden", dm ? "bg-slate-700" : "bg-slate-100")}>
                              <div
                                className={cn("h-full rounded-full transition-all",
                                  score >= 80 ? "bg-emerald-500" : score >= 50 ? "bg-amber-500" : score >= 20 ? "bg-blue-500" : "bg-slate-400"
                                )}
                                style={{ width: `${score}%` }}
                              />
                            </div>
                            <span className={cn("text-xs font-medium w-6 text-right", dm ? "text-slate-400" : "text-slate-600")}>{score}</span>
                          </div>
                        </div>
                      </div>
                    );
                  });
                })()
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
