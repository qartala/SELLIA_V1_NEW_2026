import { useState, useEffect } from "react";
import {
  TrendingUp, Users, Clock, Download, RefreshCw, AlertTriangle, Award,
  Target, Zap, CheckCircle2, XCircle, ArrowRight, BarChart2, Filter,
  ChevronUp, ChevronDown, Minus, Bot,
} from "lucide-react";
import {
  PieChart, Pie, Cell, Tooltip, ResponsiveContainer,
  BarChart, Bar, XAxis, YAxis, CartesianGrid,
} from "recharts";
import { api } from "@/lib/api";
import { cn } from "@/lib/utils";

// ─── Types ────────────────────────────────────────────────────────────────────

interface AgentRow {
  agent_name: string;
  total: number;
  won: number;
  lost: number;
  avg_response_hours: number | null;
  sla_breached?: number;
}

interface AnalyticsData {
  totals: {
    conversion_rate: number;
    won: number;
    total_leads: number;
    human_mode_count: number;
  };
  byAgent: AgentRow[];
  slaBreached: number;
}

// ─── Constants ────────────────────────────────────────────────────────────────

const RANGE_OPTIONS = [
  { label: '7 días', days: 7 },
  { label: '30 días', days: 30 },
  { label: 'Este mes', days: 0 },
  { label: '90 días', days: 90 },
];

const TABS = [
  { key: 'overview', label: 'Rendimiento', icon: BarChart2 },
  { key: 'funnel', label: 'Embudo', icon: Filter },
  { key: 'agents', label: 'Agentes', icon: Users },
];

const FUNNEL_COLORS = ['#6366f1', '#8b5cf6', '#10b981'];
const PIE_COLORS = ['#10b981', '#ef4444', '#94a3b8'];

function getDateRange(days: number): { from: string; to: string } {
  const to = new Date();
  const from = new Date();
  if (days === 0) from.setDate(1);
  else from.setDate(to.getDate() - days + 1);
  return {
    from: from.toISOString().split('T')[0],
    to: to.toISOString().split('T')[0],
  };
}

// ─── Sub-components ───────────────────────────────────────────────────────────

function MetricChip({ value, dm }: { value: number | null | undefined; dm: boolean }) {
  if (value == null) return <span className={cn("text-xs", dm ? "text-slate-600" : "text-slate-300")}>—</span>;
  const good = value <= 1;
  const ok = value <= 4;
  return (
    <span className={cn(
      "text-xs font-semibold px-2 py-0.5 rounded-full",
      good ? "bg-emerald-500/15 text-emerald-500" :
      ok ? "bg-amber-500/15 text-amber-500" :
           "bg-red-500/15 text-red-500"
    )}>
      {value.toFixed(1)}h
    </span>
  );
}

function MiniBar({ pct, color }: { pct: number; color: string }) {
  return (
    <div className="flex items-center gap-2 w-full">
      <div className="flex-1 h-1.5 rounded-full bg-slate-200 dark:bg-slate-700 overflow-hidden">
        <div className="h-full rounded-full transition-all duration-500" style={{ width: `${pct}%`, background: color }} />
      </div>
      <span className="text-[11px] font-semibold w-8 text-right" style={{ color }}>{pct}%</span>
    </div>
  );
}

function SlaChip({ value, dm }: { value: number; dm: boolean }) {
  const good = value >= 90;
  const ok = value >= 70;
  return (
    <span className={cn(
      "inline-flex items-center gap-1 text-xs font-semibold px-2 py-0.5 rounded-full",
      good ? (dm ? "bg-emerald-500/15 text-emerald-400" : "bg-emerald-50 text-emerald-700") :
      ok ? (dm ? "bg-amber-500/15 text-amber-400" : "bg-amber-50 text-amber-700") :
           (dm ? "bg-red-500/15 text-red-400" : "bg-red-50 text-red-700")
    )}>
      {good ? <CheckCircle2 className="w-3 h-3" /> : ok ? <AlertTriangle className="w-3 h-3" /> : <XCircle className="w-3 h-3" />}
      {value}%
    </span>
  );
}

// ─── Tab: Rendimiento ─────────────────────────────────────────────────────────

function TabOverview({ data, dm }: { data: AnalyticsData; dm: boolean }) {
  const total = data.totals.total_leads;
  const won = data.totals.won;
  const lost = data.byAgent.reduce((s, a) => s + (a.lost || 0), 0);
  const slaRate = total > 0 ? Math.round(((total - data.slaBreached) / total) * 100) : 100;
  const avgResp = (() => {
    const agents = data.byAgent.filter(a => a.avg_response_hours != null);
    if (!agents.length) return null;
    return agents.reduce((s, a) => s + (a.avg_response_hours ?? 0), 0) / agents.length;
  })();

  const chartTextColor = dm ? '#94a3b8' : '#64748b';
  const gridColor = dm ? '#1e293b' : '#f1f5f9';

  const agentsWithResp = data.byAgent.filter(a => a.avg_response_hours != null);

  return (
    <div className="space-y-5">
      {/* KPI Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        {[
          {
            label: 'SLA Cumplimiento', value: `${slaRate}%`,
            sub: `${data.slaBreached} incumplimientos`,
            icon: CheckCircle2,
            color: slaRate >= 90 ? 'emerald' : slaRate >= 70 ? 'amber' : 'red',
          },
          {
            label: 'Resp. promedio', value: avgResp != null ? `${avgResp.toFixed(1)}h` : '—',
            sub: avgResp != null ? (avgResp <= 1 ? 'Excelente' : avgResp <= 4 ? 'Aceptable' : 'Crítico') : 'Sin datos',
            icon: Clock,
            color: avgResp == null ? 'slate' : avgResp <= 1 ? 'emerald' : avgResp <= 4 ? 'amber' : 'red',
          },
          {
            label: 'Agentes activos', value: data.byAgent.length,
            sub: 'con leads asignados',
            icon: Users, color: 'indigo',
          },
          {
            label: 'Escalados a humano', value: data.totals.human_mode_count,
            sub: 'leads fuera del bot',
            icon: Zap, color: 'violet',
          },
        ].map(({ label, value, sub, icon: Icon, color }) => (
          <div key={label} className={cn(
            "rounded-xl border p-4 flex flex-col gap-3",
            dm ? "bg-slate-900/80 border-slate-800" : "bg-white border-slate-200 shadow-sm"
          )}>
            <div className="flex items-center justify-between">
              <p className={cn("text-xs font-medium", dm ? "text-slate-400" : "text-slate-500")}>{label}</p>
              <div className={cn("w-7 h-7 rounded-lg flex items-center justify-center shrink-0", `bg-${color}-500/10`)}>
                <Icon className={cn("w-3.5 h-3.5", `text-${color}-500`)} />
              </div>
            </div>
            <p className={cn("text-2xl font-bold tracking-tight", dm ? "text-white" : "text-slate-900")}>{value}</p>
            <p className={cn("text-[11px]", dm ? "text-slate-500" : "text-slate-400")}>{sub}</p>
          </div>
        ))}
      </div>

      {/* SLA por agente + Resp. chart side by side */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">

        {/* SLA por agente */}
        <div className={cn("rounded-xl border p-5", dm ? "bg-slate-900/80 border-slate-800" : "bg-white border-slate-200 shadow-sm")}>
          <div className="flex items-center gap-2 mb-4">
            <CheckCircle2 className="w-4 h-4 text-emerald-500" />
            <p className={cn("text-sm font-semibold", dm ? "text-white" : "text-slate-900")}>Cumplimiento SLA por agente</p>
          </div>
          {data.byAgent.length === 0 ? (
            <p className={cn("text-sm text-center py-8", dm ? "text-slate-500" : "text-slate-400")}>Sin datos</p>
          ) : (
            <div className="space-y-3">
              {data.byAgent.map((a, i) => {
                const breached = a.sla_breached || 0;
                const sla = a.total > 0 ? Math.round(((a.total - breached) / a.total) * 100) : 100;
                const color = sla >= 90 ? '#10b981' : sla >= 70 ? '#f59e0b' : '#ef4444';
                const bot = isBot(a.agent_name);
                return (
                  <div key={i} className="flex items-center gap-3">
                    {bot ? (
                      <div className="w-7 h-7 rounded-full bg-gradient-to-br from-indigo-500 to-violet-600 flex items-center justify-center shrink-0">
                        <Bot className="w-3.5 h-3.5 text-white" />
                      </div>
                    ) : (
                      <div className={cn(
                        "w-7 h-7 rounded-full flex items-center justify-center text-[11px] font-bold shrink-0",
                        dm ? "bg-slate-800 text-slate-300" : "bg-slate-100 text-slate-600"
                      )}>
                        {a.agent_name?.[0]?.toUpperCase() ?? '?'}
                      </div>
                    )}
                    <div className="flex-1 min-w-0">
                      <div className="flex items-center gap-1.5 mb-1">
                        <p className={cn("text-xs font-medium truncate", dm ? "text-slate-300" : "text-slate-700")}>{a.agent_name}</p>
                        {bot && <span className="text-[9px] font-bold px-1 py-0.5 rounded-full bg-indigo-500/15 text-indigo-500 border border-indigo-500/20 shrink-0">IA</span>}
                      </div>
                      <MiniBar pct={sla} color={color} />
                    </div>
                    <SlaChip value={sla} dm={dm} />
                  </div>
                );
              })}
            </div>
          )}
        </div>

        {/* Tiempo de respuesta */}
        <div className={cn("rounded-xl border p-5", dm ? "bg-slate-900/80 border-slate-800" : "bg-white border-slate-200 shadow-sm")}>
          <div className="flex items-center gap-2 mb-1">
            <Clock className="w-4 h-4 text-violet-500" />
            <p className={cn("text-sm font-semibold", dm ? "text-white" : "text-slate-900")}>Tiempo de respuesta (h)</p>
          </div>
          <p className={cn("text-xs mb-4", dm ? "text-slate-500" : "text-slate-400")}>Menor es mejor</p>
          {agentsWithResp.length === 0 ? (
            <p className={cn("text-sm text-center py-8", dm ? "text-slate-500" : "text-slate-400")}>Sin datos de respuesta</p>
          ) : (
            <ResponsiveContainer width="100%" height={170}>
              <BarChart
                data={agentsWithResp}
                margin={{ top: 0, right: 8, left: -24, bottom: 0 }}
                layout="vertical"
              >
                <CartesianGrid strokeDasharray="3 3" stroke={gridColor} horizontal={false} />
                <XAxis type="number" tick={{ fontSize: 10, fill: chartTextColor }} tickLine={false} axisLine={false} unit="h" />
                <YAxis type="category" dataKey="agent_name" tick={{ fontSize: 11, fill: chartTextColor }} tickLine={false} width={90} />
                <Tooltip
                  formatter={(v: any) => [`${Number(v).toFixed(1)}h`, 'Respuesta']}
                  contentStyle={{ background: dm ? '#0f1117' : '#fff', border: `1px solid ${dm ? '#1e293b' : '#e2e8f0'}`, borderRadius: 8, fontSize: 12 }}
                />
                <Bar dataKey="avg_response_hours" radius={[0, 4, 4, 0]}>
                  {agentsWithResp.map((a, i) => {
                    const h = a.avg_response_hours!;
                    return <Cell key={i} fill={h <= 1 ? '#10b981' : h <= 4 ? '#f59e0b' : '#ef4444'} />;
                  })}
                </Bar>
              </BarChart>
            </ResponsiveContainer>
          )}
          {agentsWithResp.length > 0 && (
            <div className="flex items-center gap-3 mt-2 flex-wrap">
              {[['≤1h', '#10b981', 'Excelente'], ['≤4h', '#f59e0b', 'Aceptable'], ['>4h', '#ef4444', 'Crítico']].map(([l, c, d]) => (
                <div key={l} className="flex items-center gap-1">
                  <span className="w-2 h-2 rounded-full shrink-0" style={{ background: c }} />
                  <span className={cn("text-[10px]", dm ? "text-slate-500" : "text-slate-400")}>{l} {d}</span>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

// ─── Tab: Embudo ──────────────────────────────────────────────────────────────

function TabFunnel({ data, dm }: { data: AnalyticsData; dm: boolean }) {
  const total = data.totals.total_leads;
  const won = data.totals.won;
  const lost = data.byAgent.reduce((s, a) => s + (a.lost || 0), 0);
  const inProgress = Math.max(0, total - won - lost);

  const stages = [
    { label: 'Leads totales', value: total, pct: total > 0 ? 100 : 0, color: '#6366f1', icon: Users },
    { label: 'En proceso', value: inProgress, pct: total > 0 ? Math.round((inProgress / total) * 100) : 0, color: '#8b5cf6', icon: Clock },
    { label: 'Cerrados ganados', value: won, pct: total > 0 ? Math.round((won / total) * 100) : 0, color: '#10b981', icon: CheckCircle2 },
  ];

  const pieData = [
    { name: 'Ganados', value: won },
    { name: 'Perdidos', value: lost },
    { name: 'En proceso', value: inProgress },
  ].filter(d => d.value > 0);

  return (
    <div className="space-y-5">
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">

        {/* Funnel */}
        <div className={cn("rounded-xl border p-5", dm ? "bg-slate-900/80 border-slate-800" : "bg-white border-slate-200 shadow-sm")}>
          <div className="flex items-center gap-2 mb-5">
            <Filter className="w-4 h-4 text-indigo-500" />
            <p className={cn("text-sm font-semibold", dm ? "text-white" : "text-slate-900")}>Embudo de conversión</p>
          </div>

          <div className="space-y-3">
            {stages.map((s, i) => {
              const Icon = s.icon;
              const barW = s.pct;
              return (
                <div key={i}>
                  <div className="flex items-center justify-between mb-1.5">
                    <div className="flex items-center gap-2">
                      <Icon className="w-3.5 h-3.5" style={{ color: s.color }} />
                      <span className={cn("text-xs font-medium", dm ? "text-slate-300" : "text-slate-700")}>{s.label}</span>
                    </div>
                    <div className="flex items-center gap-2">
                      <span className={cn("text-xs font-bold", dm ? "text-white" : "text-slate-900")}>{s.value}</span>
                      <span className="text-[11px] font-semibold px-1.5 py-0.5 rounded-full" style={{ background: `${s.color}20`, color: s.color }}>{s.pct}%</span>
                    </div>
                  </div>
                  <div className={cn("h-8 rounded-lg overflow-hidden relative", dm ? "bg-slate-800" : "bg-slate-100")}>
                    <div
                      className="h-full rounded-lg transition-all duration-700 flex items-center justify-end pr-3"
                      style={{ width: `${barW}%`, background: `linear-gradient(90deg, ${s.color}cc, ${s.color})` }}
                    />
                  </div>
                  {i < stages.length - 1 && (
                    <div className="flex justify-center my-1">
                      <ArrowRight className={cn("w-3.5 h-3.5 rotate-90", dm ? "text-slate-600" : "text-slate-300")} />
                    </div>
                  )}
                </div>
              );
            })}
          </div>

          {/* Rate summary */}
          <div className={cn("mt-5 pt-4 border-t grid grid-cols-2 gap-3", dm ? "border-slate-800" : "border-slate-100")}>
            <div className={cn("rounded-lg p-3", dm ? "bg-emerald-500/10" : "bg-emerald-50")}>
              <p className="text-[10px] font-semibold text-emerald-600 uppercase tracking-wider mb-1">Tasa de cierre</p>
              <p className="text-xl font-bold text-emerald-600">{data.totals.conversion_rate}%</p>
              <p className={cn("text-[11px] mt-0.5", dm ? "text-emerald-400/60" : "text-emerald-500/70")}>{won} de {total} leads</p>
            </div>
            <div className={cn("rounded-lg p-3", dm ? "bg-red-500/10" : "bg-red-50")}>
              <p className="text-[10px] font-semibold text-red-500 uppercase tracking-wider mb-1">Tasa de pérdida</p>
              <p className="text-xl font-bold text-red-500">
                {total > 0 ? Math.round((lost / total) * 100) : 0}%
              </p>
              <p className={cn("text-[11px] mt-0.5", dm ? "text-red-400/60" : "text-red-500/70")}>{lost} de {total} leads</p>
            </div>
          </div>
        </div>

        {/* Donut + breakdown */}
        <div className={cn("rounded-xl border p-5 flex flex-col", dm ? "bg-slate-900/80 border-slate-800" : "bg-white border-slate-200 shadow-sm")}>
          <div className="flex items-center gap-2 mb-4">
            <Target className="w-4 h-4 text-violet-500" />
            <p className={cn("text-sm font-semibold", dm ? "text-white" : "text-slate-900")}>Distribución de resultados</p>
          </div>

          {total === 0 ? (
            <div className="flex-1 flex items-center justify-center py-12">
              <p className={cn("text-sm", dm ? "text-slate-500" : "text-slate-400")}>Sin datos en este período</p>
            </div>
          ) : (
            <>
              <ResponsiveContainer width="100%" height={190}>
                <PieChart>
                  <Pie
                    data={pieData}
                    cx="50%"
                    cy="50%"
                    innerRadius={55}
                    outerRadius={80}
                    paddingAngle={3}
                    dataKey="value"
                  >
                    {pieData.map((_, i) => (
                      <Cell key={i} fill={PIE_COLORS[i]} strokeWidth={0} />
                    ))}
                  </Pie>
                  <Tooltip
                    contentStyle={{ background: dm ? '#0f1117' : '#fff', border: `1px solid ${dm ? '#1e293b' : '#e2e8f0'}`, borderRadius: 8, fontSize: 12 }}
                    formatter={(v: any, name: any) => [v, name]}
                  />
                </PieChart>
              </ResponsiveContainer>

              <div className="mt-2 space-y-2">
                {[
                  { label: 'Ganados', value: won, color: '#10b981' },
                  { label: 'Perdidos', value: lost, color: '#ef4444' },
                  { label: 'En proceso', value: inProgress, color: '#94a3b8' },
                ].map(({ label, value, color }) => (
                  <div key={label} className="flex items-center justify-between">
                    <div className="flex items-center gap-2">
                      <span className="w-2.5 h-2.5 rounded-full shrink-0" style={{ background: color }} />
                      <span className={cn("text-xs", dm ? "text-slate-400" : "text-slate-600")}>{label}</span>
                    </div>
                    <div className="flex items-center gap-2">
                      <span className={cn("text-xs font-semibold", dm ? "text-white" : "text-slate-900")}>{value}</span>
                      <span className={cn("text-[11px]", dm ? "text-slate-500" : "text-slate-400")}>
                        {total > 0 ? Math.round((value / total) * 100) : 0}%
                      </span>
                    </div>
                  </div>
                ))}
              </div>
            </>
          )}
        </div>
      </div>

      {/* SLA incumplimientos */}
      {data.slaBreached > 0 && (
        <div className={cn("rounded-xl border p-4 flex items-start gap-3", dm ? "bg-red-500/8 border-red-500/20" : "bg-red-50 border-red-200")}>
          <AlertTriangle className="w-5 h-5 text-red-500 shrink-0 mt-0.5" />
          <div>
            <p className={cn("text-sm font-semibold", dm ? "text-red-400" : "text-red-700")}>
              {data.slaBreached} leads sin atención urgente (SLA crítico)
            </p>
            <p className={cn("text-xs mt-0.5", dm ? "text-red-400/70" : "text-red-600/70")}>
              Estos leads llevan demasiado tiempo sin respuesta. Asigna un agente o revisa el flujo de atención.
            </p>
          </div>
        </div>
      )}
    </div>
  );
}

// ─── Bot detection ────────────────────────────────────────────────────────────

function isBot(name: string) {
  return /sellia/i.test(name);
}

// ─── Tab: Agentes ─────────────────────────────────────────────────────────────

function TabAgents({ data, dm }: { data: AnalyticsData; dm: boolean }) {
  const [sortBy, setSortBy] = useState<'rate' | 'total' | 'response'>('rate');
  const [sortDir, setSortDir] = useState<'desc' | 'asc'>('desc');

  const sorted = [...data.byAgent].sort((a, b) => {
    let va = 0, vb = 0;
    if (sortBy === 'rate') {
      va = a.total > 0 ? (a.won / a.total) : 0;
      vb = b.total > 0 ? (b.won / b.total) : 0;
    } else if (sortBy === 'total') {
      va = a.total; vb = b.total;
    } else {
      va = a.avg_response_hours ?? Infinity;
      vb = b.avg_response_hours ?? Infinity;
    }
    return sortDir === 'desc' ? vb - va : va - vb;
  });

  const maxTotal = sorted.length > 0 ? Math.max(...sorted.map(a => a.total)) : 1;

  const best = [...data.byAgent].sort((a, b) =>
    (b.total > 0 ? b.won / b.total : 0) - (a.total > 0 ? a.won / a.total : 0)
  )[0];

  const fastest = [...data.byAgent].filter(a => a.avg_response_hours != null).sort(
    (a, b) => (a.avg_response_hours ?? Infinity) - (b.avg_response_hours ?? Infinity)
  )[0];

  function toggleSort(col: typeof sortBy) {
    if (sortBy === col) setSortDir(d => d === 'desc' ? 'asc' : 'desc');
    else { setSortBy(col); setSortDir('desc'); }
  }

  const SortIcon = ({ col }: { col: typeof sortBy }) => {
    if (sortBy !== col) return <Minus className="w-3 h-3 opacity-30" />;
    return sortDir === 'desc' ? <ChevronDown className="w-3 h-3" /> : <ChevronUp className="w-3 h-3" />;
  };

  return (
    <div className="space-y-5">
      {/* Spotlight cards */}
      {(best || fastest) && (
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          {best && (
            <div className={cn(
              "rounded-xl border p-4 flex items-center gap-4",
              dm ? "bg-amber-500/8 border-amber-500/20" : "bg-amber-50 border-amber-200"
            )}>
              <div className={cn(
                "w-11 h-11 rounded-full flex items-center justify-center text-white font-bold text-lg shadow-md shrink-0",
                isBot(best.agent_name)
                  ? "bg-gradient-to-br from-indigo-500 to-violet-600"
                  : "bg-gradient-to-br from-amber-400 to-orange-500"
              )}>
                {isBot(best.agent_name) ? <Bot className="w-5 h-5" /> : (best.agent_name?.[0]?.toUpperCase() ?? '?')}
              </div>
              <div className="min-w-0">
                <div className="flex items-center gap-1.5 mb-0.5">
                  <Award className="w-3.5 h-3.5 text-amber-500" />
                  <p className={cn("text-[10px] font-bold uppercase tracking-wider", dm ? "text-amber-400" : "text-amber-700")}>Mejor conversión</p>
                </div>
                <div className="flex items-center gap-1.5">
                  <p className={cn("text-sm font-bold truncate", dm ? "text-white" : "text-slate-900")}>{best.agent_name}</p>
                  {isBot(best.agent_name) && (
                    <span className="text-[9px] font-bold px-1.5 py-0.5 rounded-full bg-indigo-500/15 text-indigo-500 border border-indigo-500/20 shrink-0">IA</span>
                  )}
                </div>
                <p className={cn("text-xs", dm ? "text-amber-400/70" : "text-amber-700/70")}>
                  {best.total > 0 ? Math.round((best.won / best.total) * 100) : 0}% · {best.won} ganados de {best.total}
                </p>
              </div>
            </div>
          )}
          {fastest && (
            <div className={cn(
              "rounded-xl border p-4 flex items-center gap-4",
              dm ? "bg-emerald-500/8 border-emerald-500/20" : "bg-emerald-50 border-emerald-200"
            )}>
              <div className={cn(
                "w-11 h-11 rounded-full flex items-center justify-center text-white font-bold text-lg shadow-md shrink-0",
                isBot(fastest.agent_name)
                  ? "bg-gradient-to-br from-indigo-500 to-violet-600"
                  : "bg-gradient-to-br from-emerald-400 to-teal-500"
              )}>
                {isBot(fastest.agent_name) ? <Bot className="w-5 h-5" /> : (fastest.agent_name?.[0]?.toUpperCase() ?? '?')}
              </div>
              <div className="min-w-0">
                <div className="flex items-center gap-1.5 mb-0.5">
                  <Zap className="w-3.5 h-3.5 text-emerald-500" />
                  <p className={cn("text-[10px] font-bold uppercase tracking-wider", dm ? "text-emerald-400" : "text-emerald-700")}>Más rápido</p>
                </div>
                <div className="flex items-center gap-1.5">
                  <p className={cn("text-sm font-bold truncate", dm ? "text-white" : "text-slate-900")}>{fastest.agent_name}</p>
                  {isBot(fastest.agent_name) && (
                    <span className="text-[9px] font-bold px-1.5 py-0.5 rounded-full bg-indigo-500/15 text-indigo-500 border border-indigo-500/20 shrink-0">IA</span>
                  )}
                </div>
                <p className={cn("text-xs", dm ? "text-emerald-400/70" : "text-emerald-700/70")}>
                  Responde en {fastest.avg_response_hours!.toFixed(1)}h promedio
                </p>
              </div>
            </div>
          )}
        </div>
      )}

      {/* Table */}
      <div className={cn("rounded-xl border overflow-hidden", dm ? "bg-slate-900/80 border-slate-800" : "bg-white border-slate-200 shadow-sm")}>
        <div className={cn("px-4 py-3 border-b flex items-center justify-between", dm ? "border-slate-800" : "border-slate-100")}>
          <div className="flex items-center gap-2">
            <Users className="w-4 h-4 text-indigo-500" />
            <p className={cn("text-sm font-semibold", dm ? "text-white" : "text-slate-900")}>
              Desglose por agente
            </p>
            <span className={cn("text-xs px-1.5 py-0.5 rounded-full font-medium", dm ? "bg-slate-800 text-slate-400" : "bg-slate-100 text-slate-500")}>
              {data.byAgent.length}
            </span>
          </div>
        </div>

        {sorted.length === 0 ? (
          <div className="px-4 py-12 text-center">
            <Target className={cn("w-8 h-8 mx-auto mb-2", dm ? "text-slate-600" : "text-slate-300")} />
            <p className={cn("text-sm", dm ? "text-slate-500" : "text-slate-400")}>Sin agentes en este período</p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className={cn(dm ? "bg-slate-800/50" : "bg-slate-50")}>
                  <th className={cn("px-4 py-2.5 text-left text-xs font-semibold w-8", dm ? "text-slate-400" : "text-slate-500")}>#</th>
                  <th className={cn("px-4 py-2.5 text-left text-xs font-semibold", dm ? "text-slate-400" : "text-slate-500")}>Agente</th>
                  <th
                    className={cn("px-4 py-2.5 text-left text-xs font-semibold cursor-pointer select-none hover:opacity-70", dm ? "text-slate-400" : "text-slate-500")}
                    onClick={() => toggleSort('total')}
                  >
                    <span className="flex items-center gap-1">Leads <SortIcon col="total" /></span>
                  </th>
                  <th className={cn("px-4 py-2.5 text-left text-xs font-semibold", dm ? "text-slate-400" : "text-slate-500")}>Ganados</th>
                  <th className={cn("px-4 py-2.5 text-left text-xs font-semibold", dm ? "text-slate-400" : "text-slate-500")}>Perdidos</th>
                  <th
                    className={cn("px-4 py-2.5 text-left text-xs font-semibold cursor-pointer select-none hover:opacity-70", dm ? "text-slate-400" : "text-slate-500")}
                    onClick={() => toggleSort('rate')}
                  >
                    <span className="flex items-center gap-1">Conversión <SortIcon col="rate" /></span>
                  </th>
                  <th
                    className={cn("px-4 py-2.5 text-left text-xs font-semibold cursor-pointer select-none hover:opacity-70", dm ? "text-slate-400" : "text-slate-500")}
                    onClick={() => toggleSort('response')}
                  >
                    <span className="flex items-center gap-1">Respuesta <SortIcon col="response" /></span>
                  </th>
                  <th className={cn("px-4 py-2.5 text-left text-xs font-semibold", dm ? "text-slate-400" : "text-slate-500")}>SLA</th>
                </tr>
              </thead>
              <tbody>
                {sorted.map((a, i) => {
                  const rate = a.total > 0 ? Math.round((a.won / a.total) * 100) : 0;
                  const breached = a.sla_breached || 0;
                  const sla = a.total > 0 ? Math.round(((a.total - breached) / a.total) * 100) : 100;
                  const rankIcon = i === 0 ? '🥇' : i === 1 ? '🥈' : i === 2 ? '🥉' : null;
                  return (
                    <tr key={i} className={cn(
                      "transition-colors",
                      i > 0 && (dm ? "border-t border-slate-800" : "border-t border-slate-50"),
                      isBot(a.agent_name)
                        ? dm ? "bg-indigo-500/5 hover:bg-indigo-500/8" : "bg-indigo-50/50 hover:bg-indigo-50"
                        : dm ? "hover:bg-slate-800/40" : "hover:bg-slate-50/80"
                    )}>
                      <td className={cn("px-4 py-3 text-sm font-bold", dm ? "text-slate-500" : "text-slate-400")}>
                        {rankIcon ?? <span className={cn("text-xs", dm ? "text-slate-600" : "text-slate-300")}>#{i + 1}</span>}
                      </td>
                      <td className="px-4 py-3">
                        <div className="flex items-center gap-2">
                          {isBot(a.agent_name) ? (
                            <div className="w-6 h-6 rounded-full bg-gradient-to-br from-indigo-500 to-violet-600 flex items-center justify-center shrink-0">
                              <Bot className="w-3.5 h-3.5 text-white" />
                            </div>
                          ) : (
                            <div className={cn(
                              "w-6 h-6 rounded-full flex items-center justify-center text-[10px] font-bold shrink-0",
                              dm ? "bg-slate-700 text-slate-300" : "bg-indigo-100 text-indigo-700"
                            )}>
                              {a.agent_name?.[0]?.toUpperCase() ?? '?'}
                            </div>
                          )}
                          <span className={cn("text-sm font-medium", dm ? "text-white" : "text-slate-900")}>{a.agent_name}</span>
                          {isBot(a.agent_name) && (
                            <span className="text-[9px] font-bold px-1.5 py-0.5 rounded-full bg-indigo-500/15 text-indigo-500 border border-indigo-500/20 shrink-0">IA</span>
                          )}
                        </div>
                      </td>
                      <td className="px-4 py-3">
                        <div className="flex items-center gap-2">
                          <div className={cn("w-14 h-1.5 rounded-full overflow-hidden", dm ? "bg-slate-700" : "bg-slate-100")}>
                            <div className="h-full bg-indigo-500 rounded-full" style={{ width: `${maxTotal > 0 ? Math.round((a.total / maxTotal) * 100) : 0}%` }} />
                          </div>
                          <span className={cn("text-xs font-medium", dm ? "text-slate-300" : "text-slate-700")}>{a.total}</span>
                        </div>
                      </td>
                      <td className="px-4 py-3">
                        <span className={cn("text-xs font-semibold px-2 py-0.5 rounded-full", dm ? "bg-emerald-500/15 text-emerald-400" : "bg-emerald-50 text-emerald-700")}>{a.won}</span>
                      </td>
                      <td className="px-4 py-3">
                        <span className={cn("text-xs font-semibold px-2 py-0.5 rounded-full", dm ? "bg-red-500/15 text-red-400" : "bg-red-50 text-red-600")}>{a.lost}</span>
                      </td>
                      <td className="px-4 py-3">
                        <div className="flex items-center gap-2">
                          <div className={cn("w-16 h-1.5 rounded-full overflow-hidden", dm ? "bg-slate-700" : "bg-slate-100")}>
                            <div className="h-full rounded-full transition-all" style={{ width: `${rate}%`, background: rate >= 60 ? '#10b981' : rate >= 30 ? '#f59e0b' : '#ef4444' }} />
                          </div>
                          <span className={cn("text-xs font-bold", rate >= 60 ? 'text-emerald-500' : rate >= 30 ? 'text-amber-500' : 'text-red-400')}>{rate}%</span>
                        </div>
                      </td>
                      <td className="px-4 py-3">
                        <MetricChip value={a.avg_response_hours} dm={dm} />
                      </td>
                      <td className="px-4 py-3">
                        <SlaChip value={sla} dm={dm} />
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}

// ─── Main Component ───────────────────────────────────────────────────────────

export default function Analytics() {
  const [data, setData] = useState<AnalyticsData | null>(null);
  const [loading, setLoading] = useState(true);
  const [rangeIdx, setRangeIdx] = useState(1);
  const [activeTab, setActiveTab] = useState<'overview' | 'funnel' | 'agents'>('overview');
  const [dm] = useState(() => localStorage.getItem('theme') === 'dark');

  async function load(idx: number) {
    setLoading(true);
    try {
      const { from, to } = getDateRange(RANGE_OPTIONS[idx].days);
      const result = await api.getAnalytics({ from, to });
      setData(result);
    } catch {
      setData(null);
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => { load(rangeIdx); }, [rangeIdx]);

  function exportCSV() {
    if (!data) return;
    const rows = [
      ['Agente', 'Total Leads', 'Ganados', 'Perdidos', 'Tasa Conv. %', 'Avg Respuesta (h)', 'SLA Incump.'],
      ...data.byAgent.map((a) => {
        const rate = a.total > 0 ? Math.round((a.won / a.total) * 100) : 0;
        return [a.agent_name, a.total, a.won, a.lost, rate, a.avg_response_hours?.toFixed(1) ?? 'N/A', a.sla_breached ?? 0];
      }),
    ];
    const csv = rows.map(r => r.join(',')).join('\n');
    const blob = new Blob([csv], { type: 'text/csv' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a'); a.href = url; a.download = 'reporte_sellia.csv'; a.click();
    URL.revokeObjectURL(url);
  }

  return (
    <div className="space-y-5">

      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-start sm:justify-between gap-4">
        <div>
          <div className="flex items-center gap-2.5 mb-1">
            <div className={cn("w-8 h-8 rounded-lg flex items-center justify-center", dm ? "bg-indigo-500/15" : "bg-indigo-100")}>
              <BarChart2 className="w-4 h-4 text-indigo-500" />
            </div>
            <h1 className={cn("text-xl font-bold", dm ? "text-white" : "text-slate-900")}>Reportes</h1>
          </div>
          <p className={cn("text-sm ml-[2.625rem]", dm ? "text-slate-400" : "text-slate-500")}>
            Rendimiento del equipo, embudo de conversión y métricas de SLA
          </p>
        </div>

        <div className="flex items-center gap-2 flex-wrap">
          {/* Range selector */}
          <div className={cn("flex items-center rounded-lg border p-0.5 gap-0.5", dm ? "bg-slate-900 border-slate-800" : "bg-slate-100 border-slate-200")}>
            {RANGE_OPTIONS.map((opt, i) => (
              <button
                key={i}
                onClick={() => setRangeIdx(i)}
                className={cn(
                  "px-2.5 py-1 rounded-md text-xs font-medium transition-all",
                  rangeIdx === i
                    ? dm ? "bg-indigo-600 text-white shadow" : "bg-white text-indigo-700 shadow-sm"
                    : dm ? "text-slate-400 hover:text-slate-200" : "text-slate-500 hover:text-slate-700"
                )}
              >
                {opt.label}
              </button>
            ))}
          </div>
          <button
            onClick={() => load(rangeIdx)}
            className={cn("p-1.5 rounded-lg border transition-colors", dm ? "border-slate-700 text-slate-400 hover:bg-slate-800" : "border-slate-200 text-slate-500 hover:bg-slate-100 bg-white")}
          >
            <RefreshCw className={cn("w-3.5 h-3.5", loading && "animate-spin")} />
          </button>
          <button
            onClick={exportCSV}
            disabled={!data}
            className={cn("flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium border transition-all disabled:opacity-40", dm ? "border-slate-700 text-slate-300 hover:bg-slate-800" : "border-slate-200 text-slate-600 hover:bg-slate-50 bg-white")}
          >
            <Download className="w-3.5 h-3.5" /> Exportar CSV
          </button>
        </div>
      </div>

      {/* Tabs */}
      <div className={cn("flex items-center gap-1 border-b", dm ? "border-slate-800" : "border-slate-200")}>
        {TABS.map(({ key, label, icon: Icon }) => (
          <button
            key={key}
            onClick={() => setActiveTab(key as typeof activeTab)}
            className={cn(
              "flex items-center gap-2 px-4 py-2.5 text-sm font-medium transition-all border-b-2 -mb-px",
              activeTab === key
                ? dm
                  ? "border-indigo-500 text-indigo-400"
                  : "border-indigo-600 text-indigo-600"
                : dm
                  ? "border-transparent text-slate-500 hover:text-slate-300"
                  : "border-transparent text-slate-500 hover:text-slate-700"
            )}
          >
            <Icon className="w-3.5 h-3.5" />
            {label}
          </button>
        ))}
      </div>

      {/* Content */}
      {loading ? (
        <div className="flex flex-col items-center justify-center py-24 gap-3">
          <div className="w-8 h-8 border-2 border-indigo-500 border-t-transparent rounded-full animate-spin" />
          <p className={cn("text-sm", dm ? "text-slate-500" : "text-slate-400")}>Cargando reportes...</p>
        </div>
      ) : !data ? (
        <div className={cn("rounded-xl border p-12 text-center", dm ? "bg-slate-900 border-slate-800" : "bg-white border-slate-200")}>
          <AlertTriangle className={cn("w-8 h-8 mx-auto mb-3", dm ? "text-slate-600" : "text-slate-300")} />
          <p className={cn("text-sm", dm ? "text-slate-400" : "text-slate-500")}>No se pudieron cargar los datos</p>
        </div>
      ) : (
        <>
          {activeTab === 'overview' && <TabOverview data={data} dm={dm} />}
          {activeTab === 'funnel' && <TabFunnel data={data} dm={dm} />}
          {activeTab === 'agents' && <TabAgents data={data} dm={dm} />}
        </>
      )}
    </div>
  );
}
