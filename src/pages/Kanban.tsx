import { useState, useEffect, useCallback, useRef } from "react";
import {
  DndContext,
  DragOverlay,
  closestCorners,
  PointerSensor,
  useSensor,
  useSensors,
  useDroppable,
  type DragStartEvent,
  type DragEndEvent,
  type DragOverEvent,
} from "@dnd-kit/core";
import {
  SortableContext,
  verticalListSortingStrategy,
  useSortable,
  arrayMove,
} from "@dnd-kit/sortable";
import { CSS } from "@dnd-kit/utilities";
import { cn } from "@/lib/utils";
import { api } from "@/lib/api";
import { useNavigate } from "react-router-dom";
import {
  GripVertical,
  Building2,
  MessageSquare,
  TrendingUp,
  Star,
  RefreshCw,
  Zap,
} from "lucide-react";

// ─── Types ────────────────────────────────────────────────────────────────────

interface Lead {
  id: number;
  name: string;
  company?: string;
  channel: string;
  status: string;
  score: number;
  status_reason?: string;
  kanban_position?: number;
  close_probability?: number;
}

interface KanbanData {
  [status: string]: Lead[];
}

// ─── Config ───────────────────────────────────────────────────────────────────

const COLUMNS = [
  { id: "Nuevo", label: "Nuevo", dot: "bg-blue-500", ring: "ring-blue-400" },
  { id: "Calificado", label: "Calificado", dot: "bg-violet-500", ring: "ring-violet-400" },
  { id: "En Negociación", label: "En Negociación", dot: "bg-amber-500", ring: "ring-amber-400" },
  { id: "Cerrado Ganado", label: "Cerrado Ganado", dot: "bg-emerald-500", ring: "ring-emerald-400" },
  { id: "Cerrado Perdido", label: "Cerrado Perdido", dot: "bg-rose-500", ring: "ring-rose-400" },
];

const AUTO_REFRESH_MS = 12_000; // 12 segundos

const SCORE_COLOR = (s: number) =>
  s >= 80 ? "text-emerald-600 bg-emerald-50" :
    s >= 50 ? "text-amber-600 bg-amber-50" :
      "text-slate-500 bg-slate-100";

const PROB_COLOR = (p: number) =>
  p >= 70 ? "text-emerald-600" : p >= 40 ? "text-amber-600" : "text-rose-500";

// ─── Lead card (presentational) ───────────────────────────────────────────────

function LeadCard({
  lead, dm, isDragging = false, onNavigate,
}: {
  lead: Lead; dm: boolean; isDragging?: boolean; onNavigate?: () => void;
}) {
  const col = COLUMNS.find(c => c.id === lead.status);
  const reasonColor =
    lead.status === "Cerrado Ganado" ? "border-emerald-400 bg-emerald-50/60 text-emerald-700" :
      lead.status === "Cerrado Perdido" ? "border-rose-400 bg-rose-50/60 text-rose-600" :
        dm ? "border-slate-600 bg-slate-700/40 text-slate-400" :
          "border-slate-300 bg-slate-50 text-slate-500";

  return (
    <div
      onClick={onNavigate}
      className={cn(
        "rounded-xl border p-2.5 sm:p-3 flex flex-col gap-1.5 sm:gap-2 cursor-pointer select-none transition-all",
        isDragging
          ? `shadow-2xl ring-2 opacity-95 ${col?.ring ?? "ring-indigo-400"}`
          : "shadow-sm hover:shadow-md",
        dm ? "bg-slate-800 border-slate-700" : "bg-white border-slate-200"
      )}
    >
      <div className="flex items-start gap-2">
        <div className={cn(
          "w-6 h-6 sm:w-7 sm:h-7 rounded-full flex items-center justify-center text-xs font-bold shrink-0",
          dm ? "bg-indigo-500/20 text-indigo-300" : "bg-indigo-100 text-indigo-700"
        )}>
          {(lead.name || "?")[0].toUpperCase()}
        </div>
        <div className="flex-1 min-w-0">
          <p className={cn("text-xs sm:text-sm font-semibold truncate", dm ? "text-white" : "text-slate-900")}>
            {lead.name}
          </p>
          {lead.company && (
            <p className={cn("text-[10px] sm:text-xs truncate flex items-center gap-1", dm ? "text-slate-400" : "text-slate-500")}>
              <Building2 className="w-3 h-3 shrink-0" /> {lead.company}
            </p>
          )}
        </div>
        <span className={cn("text-[10px] font-bold px-1.5 py-0.5 rounded-full shrink-0", SCORE_COLOR(lead.score))}>
          {lead.score}
        </span>
      </div>

      {lead.status_reason && (
        <p className={cn("text-[10px] sm:text-[11px] line-clamp-2 italic px-2 py-1 rounded-lg border-l-2", reasonColor)}>
          "{lead.status_reason}"
        </p>
      )}

      <div className="flex items-center justify-between">
        <span className={cn("text-[10px] flex items-center gap-1", dm ? "text-slate-500" : "text-slate-400")}>
          <MessageSquare className="w-3 h-3" /> {lead.channel}
        </span>
        {lead.close_probability != null && (
          <span className={cn("text-[10px] font-semibold flex items-center gap-0.5", PROB_COLOR(lead.close_probability))}>
            <TrendingUp className="w-3 h-3" /> {lead.close_probability}%
          </span>
        )}
      </div>
    </div>
  );
}

// ─── Sortable card (drag handle + sortable wrapper) ───────────────────────────

function SortableCard({ lead, dm, onNavigate }: { lead: Lead; dm: boolean; onNavigate: () => void }) {
  const { attributes, listeners, setNodeRef, transform, transition, isDragging } = useSortable({
    id: String(lead.id),
    data: { type: "card", lead, colId: lead.status },
  });

  return (
    <div
      ref={setNodeRef}
      style={{ transform: CSS.Transform.toString(transform), transition, opacity: isDragging ? 0.25 : 1 }}
      className="relative group"
    >
      <div
        {...attributes}
        {...listeners}
        onClick={e => e.stopPropagation()}
        className={cn(
          "absolute left-1 top-3 p-1 rounded opacity-0 group-hover:opacity-100 cursor-grab active:cursor-grabbing z-10 transition-opacity",
          dm ? "text-slate-500 hover:text-slate-300 hover:bg-slate-700" : "text-slate-400 hover:text-slate-600 hover:bg-slate-100"
        )}
      >
        <GripVertical className="w-3 h-3" />
      </div>
      <LeadCard lead={lead} dm={dm} onNavigate={onNavigate} />
    </div>
  );
}

// ─── Column (droppable + sortable context) ────────────────────────────────────

function KanbanColumn({
  col, leads, dm, isOver, isDragging, onNavigate,
}: {
  col: typeof COLUMNS[0];
  leads: Lead[];
  dm: boolean;
  isOver: boolean;
  isDragging: boolean;
  onNavigate: (id: number) => void;
}) {
  // Register the column itself as a droppable so empty columns accept drops
  const { setNodeRef } = useDroppable({ id: col.id });
  const ids = leads.map(l => String(l.id));

  return (
    <div className={cn(
      "flex flex-col rounded-2xl border transition-all min-h-[200px]",
      isOver && isDragging
        ? dm ? "border-indigo-400/70 bg-indigo-500/8 shadow-lg shadow-indigo-500/10" : "border-indigo-400 bg-indigo-50/70 shadow-lg shadow-indigo-200"
        : dm ? "border-slate-700/60 bg-slate-900/50" : "border-slate-200 bg-slate-50/50"
    )}>
      {/* Header */}
      <div className={cn("flex items-center gap-2 px-3 sm:px-4 py-2.5 sm:py-3 border-b rounded-t-2xl",
        dm ? "border-slate-700/60" : "border-slate-200"
      )}>
        <span className={cn("w-2 h-2 sm:w-2.5 sm:h-2.5 rounded-full shrink-0", col.dot)} />
        <span className={cn("text-xs sm:text-sm font-semibold flex-1 truncate", dm ? "text-slate-200" : "text-slate-700")}>
          {col.label}
        </span>
        <span className={cn("text-[10px] font-bold px-1.5 py-0.5 rounded-full shrink-0",
          dm ? "bg-slate-700 text-slate-400" : "bg-slate-200 text-slate-500"
        )}>{leads.length}</span>
      </div>

      {/* Cards area — this ref makes the whole area droppable */}
      <div ref={setNodeRef} className="flex-1 p-2 sm:p-3 space-y-2 overflow-y-auto max-h-[calc(100vh-250px)]">
        <SortableContext items={ids} strategy={verticalListSortingStrategy}>
          {leads.map(lead => (
            <SortableCard
              key={lead.id}
              lead={lead}
              dm={dm}
              onNavigate={() => onNavigate(lead.id)}
            />
          ))}
        </SortableContext>

        {leads.length === 0 && (
          <div className={cn(
            "h-20 flex items-center justify-center rounded-xl border-2 border-dashed text-xs transition-colors",
            isOver && isDragging
              ? dm ? "border-indigo-500 text-indigo-400" : "border-indigo-400 text-indigo-500"
              : dm ? "border-slate-700 text-slate-600" : "border-slate-200 text-slate-400"
          )}>
            {isOver && isDragging ? "Soltar aquí" : "Arrastra aquí"}
          </div>
        )}
      </div>
    </div>
  );
}

// ─── Main page ────────────────────────────────────────────────────────────────

export default function Kanban() {
  const navigate = useNavigate();
  const [data, setData] = useState<KanbanData>({});
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const [dm, setDm] = useState(() => localStorage.getItem("theme") === "dark");
  const [activeId, setActiveId] = useState<string | null>(null);
  const [activeLead, setActiveLead] = useState<Lead | null>(null);
  const [overColId, setOverColId] = useState<string | null>(null);
  const isDraggingRef = useRef(false);
  // dragOriginalColRef: set ONLY at drag start, never changed — used in dragEnd to detect column change
  const dragOriginalColRef = useRef<string | null>(null);
  // dragCurrentColRef: updated as card moves through columns in dragOver
  const dragCurrentColRef = useRef<string | null>(null);

  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 5 } })
  );

  // Theme sync
  useEffect(() => {
    const sync = () => setDm(localStorage.getItem("theme") === "dark");
    window.addEventListener("storage", sync);
    const obs = new MutationObserver(sync);
    obs.observe(document.documentElement, { attributes: true, attributeFilter: ["class"] });
    return () => { window.removeEventListener("storage", sync); obs.disconnect(); };
  }, []);

  // ─── Load data (first load shows spinner; silent refresh preserves board) ────
  const loadData = useCallback(async (silent = false) => {
    if (isDraggingRef.current) return; // Never refresh while dragging
    if (!silent) { setLoading(true); setLoadError(false); }
    else setRefreshing(true);
    try {
      const kanban = await api.getKanbanLeads();
      setData(kanban);
      setLoadError(false);
    } catch (e) {
      console.error(e);
      if (!silent) setLoadError(true);
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  // Initial load
  useEffect(() => { loadData(false); }, [loadData]);

  // Auto-refresh every 12s — picks up AI status changes automatically
  useEffect(() => {
    const interval = setInterval(() => loadData(true), AUTO_REFRESH_MS);
    return () => clearInterval(interval);
  }, [loadData]);

  // Also refresh when tab becomes visible again (user switches back)
  useEffect(() => {
    const onVisible = () => { if (document.visibilityState === "visible") loadData(true); };
    document.addEventListener("visibilitychange", onVisible);
    return () => document.removeEventListener("visibilitychange", onVisible);
  }, [loadData]);

  // ─── Drag helpers ─────────────────────────────────────────────────────────────

  const findColOfCard = useCallback((cardId: string): string | null => {
    for (const col of COLUMNS) {
      if ((data[col.id] || []).some(l => String(l.id) === cardId)) return col.id;
    }
    return null;
  }, [data]);

  const findLead = useCallback((cardId: string): Lead | null => {
    for (const col of COLUMNS) {
      const found = (data[col.id] || []).find(l => String(l.id) === cardId);
      if (found) return found ?? null;
    }
    return null;
  }, [data]);

  const resolveColFromOver = useCallback((overId: string): string | null => {
    if (COLUMNS.find(c => c.id === overId)) return overId;
    return findColOfCard(overId);
  }, [findColOfCard]);

  // ─── Drag handlers ────────────────────────────────────────────────────────────

  const handleDragStart = (e: DragStartEvent) => {
    isDraggingRef.current = true;
    const id = String(e.active.id);
    setActiveId(id);
    setActiveLead(findLead(id));
    const col = findColOfCard(id);
    setOverColId(col);
    dragOriginalColRef.current = col; // frozen — never modified during drag
    dragCurrentColRef.current = col;
  };

  const handleDragOver = (e: DragOverEvent) => {
    const { active, over } = e;
    if (!over) { setOverColId(null); return; }

    const activeCardId = String(active.id);
    const sourceCol = dragCurrentColRef.current; // where card currently lives
    if (!sourceCol) return;

    const destCol = resolveColFromOver(String(over.id));
    setOverColId(destCol);

    if (!destCol || destCol === sourceCol) return;

    // Move card visually to destination column
    setData(prev => {
      const srcLeads = [...(prev[sourceCol] || [])];
      const dstLeads = [...(prev[destCol] || [])];
      const idx = srcLeads.findIndex(l => String(l.id) === activeCardId);
      if (idx === -1) return prev;

      const [moved] = srcLeads.splice(idx, 1);
      const overIdx = dstLeads.findIndex(l => String(l.id) === String(over.id));
      if (overIdx >= 0) dstLeads.splice(overIdx, 0, { ...moved, status: destCol });
      else dstLeads.push({ ...moved, status: destCol });

      return { ...prev, [sourceCol]: srcLeads, [destCol]: dstLeads };
    });

    // Update current col tracker so next DragOver works from the right column
    dragCurrentColRef.current = destCol;
  };

  const handleDragEnd = (e: DragEndEvent) => {
    isDraggingRef.current = false;
    const { active, over } = e;
    const activeCardId = String(active.id);

    // Capture refs BEFORE clearing them
    const originalCol = dragOriginalColRef.current;
    const finalCol = dragCurrentColRef.current;

    setActiveId(null);
    setActiveLead(null);
    setOverColId(null);
    dragOriginalColRef.current = null;
    dragCurrentColRef.current = null;

    if (!over || !finalCol) {
      loadData(true);
      return;
    }

    setData(prev => {
      const colLeads = [...(prev[finalCol] || [])];
      const activeIdx = colLeads.findIndex(l => String(l.id) === activeCardId);
      if (activeIdx === -1) return prev;

      // Same-column reorder: dropped on another card
      const overCardIdx = colLeads.findIndex(l => String(l.id) === String(over.id));
      if (finalCol === originalCol && overCardIdx >= 0 && overCardIdx !== activeIdx) {
        const reordered = arrayMove(colLeads, activeIdx, overCardIdx);
        reordered.forEach((l, i) => api.updateLeadKanban(l.id, { kanban_position: i }).catch(() => { }));
        return { ...prev, [finalCol]: reordered };
      }

      // Cross-column: save new status + position
      if (finalCol !== originalCol) {
        api.updateLeadKanban(Number(activeCardId), { status: finalCol, kanban_position: activeIdx })
          .catch(() => loadData(true));
        colLeads.forEach((l, i) => {
          if (String(l.id) !== activeCardId) api.updateLeadKanban(l.id, { kanban_position: i }).catch(() => { });
        });
      }

      return prev;
    });
  };

  const handleDragCancel = () => {
    isDraggingRef.current = false;
    setActiveId(null);
    setActiveLead(null);
    setOverColId(null);
    dragOriginalColRef.current = null;
    dragCurrentColRef.current = null;
    loadData(true);
  };

  // ─── Stats ────────────────────────────────────────────────────────────────────

  const totalLeads = COLUMNS.reduce((a, c) => a + (data[c.id]?.length || 0), 0);
  const wonLeads = data["Cerrado Ganado"]?.length || 0;
  const negotiating = data["En Negociación"]?.length || 0;

  return (
    <div className={cn("flex flex-col h-full", dm ? "text-white" : "text-slate-900")}>

      {/* Header */}
      <div className="flex items-center justify-between mb-4 shrink-0 flex-wrap gap-2">
        <div className="min-w-0">
          <div className="flex items-center gap-2 flex-wrap">
            <h1 className="text-xl sm:text-2xl font-bold">Selline Kanban</h1>
            {refreshing && (
              <span className={cn("flex items-center gap-1 text-[10px] font-medium px-2 py-0.5 rounded-full",
                dm ? "bg-indigo-500/15 text-indigo-400" : "bg-indigo-50 text-indigo-500"
              )}>
                <Zap className="w-2.5 h-2.5" /> IA actualizando...
              </span>
            )}
          </div>
          <p className={cn("text-xs sm:text-sm mt-0.5", dm ? "text-slate-400" : "text-slate-500")}>
            {totalLeads} leads
          </p>
        </div>

        <div className="flex items-center gap-2">
          <div className={cn("hidden sm:flex items-center gap-1.5 text-xs font-medium px-3 py-1.5 rounded-full border",
            dm ? "border-emerald-500/30 text-emerald-400 bg-emerald-500/10" : "border-emerald-200 text-emerald-700 bg-emerald-50"
          )}>
            <Star className="w-3 h-3" /> {wonLeads} Ganados
          </div>
          <div className={cn("hidden sm:flex items-center gap-1.5 text-xs font-medium px-3 py-1.5 rounded-full border",
            dm ? "border-amber-500/30 text-amber-400 bg-amber-500/10" : "border-amber-200 text-amber-700 bg-amber-50"
          )}>
            <TrendingUp className="w-3 h-3" /> {negotiating} Negociando
          </div>
          <button
            onClick={() => loadData(false)}
            disabled={loading}
            className={cn(
              "p-2 rounded-xl border transition-colors",
              dm ? "border-slate-700 text-slate-400 hover:bg-slate-800 hover:text-white" : "border-slate-200 text-slate-500 hover:bg-slate-100 hover:text-slate-700"
            )}
            title="Recargar ahora"
          >
            <RefreshCw className={cn("w-4 h-4", (loading || refreshing) && "animate-spin")} />
          </button>
        </div>
      </div>

      {/* Scroll hint — visible only on mobile */}
      <div className="md:hidden mb-2 shrink-0">
        <p className={cn("text-[11px] text-center", dm ? "text-slate-600" : "text-slate-400")}>
          ← Desliza para ver todas las columnas →
        </p>
      </div>

      {/* Board — horizontal scroll on mobile */}
      {loading ? (
        <div className="flex-1 flex items-center justify-center">
          <div className="text-center">
            <div className="w-8 h-8 border-2 border-indigo-500/30 border-t-indigo-500 rounded-full animate-spin mx-auto mb-3" />
            <p className={cn("text-sm", dm ? "text-slate-500" : "text-slate-400")}>Cargando Selline...</p>
          </div>
        </div>
      ) : loadError ? (
        <div className="flex-1 flex items-center justify-center">
          <div className="text-center">
            <p className={cn("text-sm mb-3", dm ? "text-slate-400" : "text-slate-500")}>No se pudo cargar el Selline.</p>
            <button
              onClick={() => loadData(false)}
              className="px-4 py-2 bg-indigo-600 hover:bg-indigo-700 text-white text-sm font-medium rounded-lg transition-colors"
            >
              Reintentar
            </button>
          </div>
        </div>
      ) : (
        <DndContext
          sensors={sensors}
          collisionDetection={closestCorners}
          onDragStart={handleDragStart}
          onDragOver={handleDragOver}
          onDragEnd={handleDragEnd}
          onDragCancel={handleDragCancel}
        >
          {/* Outer wrapper: negative margin on mobile so the scrollable area
              bleeds to the edges of the layout container, then add px-3
              inside so the first column has some left breathing room.
              On md+ we reset to no extra offset. */}
          <div
            className="flex-1 overflow-x-auto pb-4 min-h-0 -mx-3 px-3 md:mx-0 md:px-0"
            style={{ WebkitOverflowScrolling: "touch" }}
          >
            <div
              className="grid gap-3 h-full"
              style={{
                gridTemplateColumns: `repeat(${COLUMNS.length}, minmax(180px, 1fr))`,
                minWidth: `${COLUMNS.length * 194}px`,
              }}
            >
              {COLUMNS.map(col => (
                <KanbanColumn
                  key={col.id}
                  col={col}
                  leads={data[col.id] || []}
                  dm={dm}
                  isOver={overColId === col.id}
                  isDragging={!!activeId}
                  onNavigate={(id) => navigate(`/chats?lead=${id}`)}
                />
              ))}
            </div>
          </div>
          <DragOverlay dropAnimation={{ duration: 200, easing: "ease" }}>
            {activeLead && <LeadCard lead={activeLead} dm={dm} isDragging />}
          </DragOverlay>
        </DndContext>
      )}
    </div>
  );
}
