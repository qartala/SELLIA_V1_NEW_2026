import { useState, useEffect } from "react";
import {
  Workflow, Plus, Trash2, Edit2, X, Save, RefreshCw,
  CheckCircle2, AlertTriangle, ToggleLeft, ToggleRight,
  ArrowRight, Clock, MessageSquare, MoveRight, Bell, Play,
} from "lucide-react";
import { api } from "@/lib/api";
import { cn } from "@/lib/utils";

const STAGES = ["Nuevo", "Calificado", "En Negociación", "Cerrado Ganado", "Cerrado Perdido"];
const ACTION_TYPES = [
  { id: "move_stage", label: "Mover de etapa", icon: MoveRight, color: "indigo" },
  { id: "send_message", label: "Enviar mensaje WhatsApp", icon: MessageSquare, color: "emerald" },
  { id: "notify_agent", label: "Notificar al agente", icon: Bell, color: "amber" },
];

type Rule = {
  id: number;
  name: string;
  enabled: boolean;
  trigger_stage: string;
  trigger_days: number;
  action_type: string;
  action_stage?: string;
  action_message?: string;
  last_run?: string;
  leads_affected?: number;
};

const emptyForm = (): Omit<Rule, "id"> => ({
  name: "",
  enabled: true,
  trigger_stage: "Calificado",
  trigger_days: 2,
  action_type: "send_message",
  action_stage: "En Negociación",
  action_message: "Hola {nombre}, quería hacer seguimiento a nuestra conversación. ¿Hay algo en lo que pueda ayudarte?",
});

export default function PipelineRules() {
  const [dm, setDm] = useState(() => localStorage.getItem("theme") === "dark");
  const [rules, setRules] = useState<Rule[]>([]);
  const [loading, setLoading] = useState(true);
  const [showModal, setShowModal] = useState(false);
  const [editingId, setEditingId] = useState<number | null>(null);
  const [form, setForm] = useState(emptyForm());
  const [saving, setSaving] = useState(false);
  const [runningId, setRunningId] = useState<number | null>(null);
  const [deletingId, setDeletingId] = useState<number | null>(null);
  const [toast, setToast] = useState<{ ok: boolean; text: string } | null>(null);

  useEffect(() => {
    const sync = () => setDm(localStorage.getItem("theme") === "dark");
    window.addEventListener("storage", sync);
    const obs = new MutationObserver(sync);
    obs.observe(document.documentElement, { attributes: true, attributeFilter: ["class"] });
    return () => { window.removeEventListener("storage", sync); obs.disconnect(); };
  }, []);

  const load = async () => {
    setLoading(true);
    try {
      const all = await api.getAutomations();
      setRules(all.filter((a: any) => a.trigger_stage));
    } catch { /* ignore */ }
    finally { setLoading(false); }
  };

  useEffect(() => { load(); }, []);

  const showMsg = (ok: boolean, text: string) => {
    setToast({ ok, text });
    setTimeout(() => setToast(null), 3500);
  };

  const openCreate = () => { setEditingId(null); setForm(emptyForm()); setShowModal(true); };
  const openEdit = (r: Rule) => {
    setEditingId(r.id);
    setForm({ name: r.name, enabled: r.enabled, trigger_stage: r.trigger_stage, trigger_days: r.trigger_days, action_type: r.action_type, action_stage: r.action_stage || "En Negociación", action_message: r.action_message || "" });
    setShowModal(true);
  };
  const closeModal = () => { setShowModal(false); setEditingId(null); };

  const handleSave = async () => {
    if (!form.name.trim()) return;
    setSaving(true);
    try {
      if (editingId) {
        const updated = await api.updateAutomation(editingId, form);
        setRules(r => r.map(x => x.id === editingId ? { ...x, ...updated } : x));
        showMsg(true, "Regla actualizada.");
      } else {
        const created = await api.createAutomation(form);
        setRules(r => [...r, created]);
        showMsg(true, "Regla creada.");
      }
      closeModal();
    } catch (e: any) { showMsg(false, e.message); }
    finally { setSaving(false); }
  };

  const handleToggle = async (r: Rule) => {
    try {
      await api.updateAutomation(r.id, { enabled: !r.enabled });
      setRules(rs => rs.map(x => x.id === r.id ? { ...x, enabled: !x.enabled } : x));
    } catch (e: any) { showMsg(false, e.message); }
  };

  const handleDelete = async (id: number) => {
    if (!confirm("¿Eliminar esta regla de automatización?")) return;
    setDeletingId(id);
    try {
      await api.deleteAutomation(id);
      setRules(rs => rs.filter(x => x.id !== id));
      showMsg(true, "Regla eliminada.");
    } catch (e: any) { showMsg(false, e.message); }
    finally { setDeletingId(null); }
  };

  const handleRun = async (id: number) => {
    setRunningId(id);
    try {
      const res = await api.runAutomation(id);
      showMsg(true, `Regla ejecutada. ${res.affected ?? 0} lead(s) afectados.`);
      load();
    } catch (e: any) { showMsg(false, e.message); }
    finally { setRunningId(null); }
  };

  const actionLabel = (r: Rule) => {
    if (r.action_type === "move_stage") return `Mover a "${r.action_stage}"`;
    if (r.action_type === "send_message") return "Enviar mensaje WhatsApp";
    if (r.action_type === "notify_agent") return "Notificar al agente";
    return r.action_type;
  };

  const actionIcon = (type: string) => {
    const found = ACTION_TYPES.find(a => a.id === type);
    if (!found) return null;
    const Icon = found.icon;
    return <Icon className="w-3.5 h-3.5" />;
  };

  const actionColor = (type: string) => {
    if (type === "move_stage") return dm ? "bg-indigo-500/15 text-indigo-400" : "bg-indigo-50 text-indigo-700";
    if (type === "send_message") return dm ? "bg-emerald-500/15 text-emerald-400" : "bg-emerald-50 text-emerald-700";
    if (type === "notify_agent") return dm ? "bg-amber-500/15 text-amber-400" : "bg-amber-50 text-amber-700";
    return dm ? "bg-slate-800 text-slate-400" : "bg-slate-100 text-slate-600";
  };

  const inputCls = cn("w-full px-3 py-2 rounded-lg text-sm border outline-none transition-all",
    dm ? "bg-slate-800 border-slate-700 text-white placeholder:text-slate-500 focus:border-indigo-500"
      : "bg-white border-slate-200 text-slate-900 placeholder:text-slate-400 focus:border-indigo-400 focus:ring-2 focus:ring-indigo-100");

  const card = cn("rounded-xl border p-5", dm ? "bg-slate-900 border-slate-800" : "bg-white border-slate-200");

  if (loading) return (
    <div className="flex-1 flex items-center justify-center h-64">
      <div className="w-8 h-8 border-2 border-indigo-500/30 border-t-indigo-500 rounded-full animate-spin" />
    </div>
  );

  return (
    <div className="space-y-5 w-full">
      {toast && (
        <div className={cn("fixed top-4 right-4 z-50 px-4 py-3 rounded-xl shadow-lg text-sm font-medium flex items-center gap-2",
          toast.ok ? "bg-emerald-600 text-white" : "bg-red-600 text-white")}>
          {toast.ok ? <CheckCircle2 className="w-4 h-4" /> : <AlertTriangle className="w-4 h-4" />}
          {toast.text}
        </div>
      )}

      {/* Header */}
      <div className="flex items-center justify-between gap-4 flex-wrap">
        <div>
          <div className="flex items-center gap-3 mb-1">
            <div className={cn("w-9 h-9 rounded-xl flex items-center justify-center shrink-0", dm ? "bg-violet-500/15" : "bg-violet-50")}>
              <Workflow className="w-4 h-4 text-violet-500" />
            </div>
            <h1 className={cn("text-xl font-bold", dm ? "text-white" : "text-slate-900")}>Reglas de Pipeline</h1>
          </div>
          <p className={cn("text-sm ml-12", dm ? "text-slate-400" : "text-slate-500")}>
            Automatiza acciones según etapa e inactividad. Ej: si lleva 2 días en "Calificado" → enviar mensaje.
          </p>
        </div>
        <button onClick={openCreate}
          className="flex items-center gap-2 px-4 py-2 bg-indigo-600 hover:bg-indigo-500 text-white rounded-xl text-sm font-semibold transition-all shadow-sm shrink-0">
          <Plus className="w-4 h-4" /> Nueva Regla
        </button>
      </div>

      {/* Info banner */}
      <div className={cn("rounded-xl border p-4 flex gap-3", dm ? "bg-violet-500/5 border-violet-500/20" : "bg-violet-50 border-violet-100")}>
        <Clock className="w-4 h-4 text-violet-500 shrink-0 mt-0.5" />
        <p className={cn("text-xs", dm ? "text-violet-300/80" : "text-violet-700")}>
          Las reglas se evalúan automáticamente cada hora. También puedes ejecutarlas manualmente con el botón <strong>Ejecutar</strong>.
        </p>
      </div>

      {/* Empty state */}
      {rules.length === 0 && (
        <div className={cn(card, "flex flex-col items-center py-12 gap-4")}>
          <div className={cn("w-14 h-14 rounded-2xl flex items-center justify-center", dm ? "bg-slate-800" : "bg-slate-100")}>
            <Workflow className={cn("w-6 h-6", dm ? "text-slate-500" : "text-slate-400")} />
          </div>
          <div className="text-center">
            <p className={cn("font-semibold", dm ? "text-white" : "text-slate-900")}>Sin reglas todavía</p>
            <p className={cn("text-sm mt-1", dm ? "text-slate-400" : "text-slate-500")}>Crea reglas para automatizar el seguimiento de leads sin actividad.</p>
          </div>
          <button onClick={openCreate}
            className="flex items-center gap-2 px-4 py-2 bg-indigo-600 hover:bg-indigo-500 text-white rounded-xl text-sm font-semibold transition-all">
            <Plus className="w-4 h-4" /> Crear regla
          </button>
        </div>
      )}

      {/* Rules list */}
      <div className="space-y-3">
        {rules.map(r => (
          <div key={r.id} className={cn(card)}>
            <div className="flex items-start gap-3">
              <div className="flex-1 min-w-0">
                <div className="flex items-center gap-2 flex-wrap mb-2">
                  <span className={cn("font-semibold text-sm", dm ? "text-white" : "text-slate-900")}>{r.name}</span>
                  <span className={cn("text-[10px] font-semibold px-2 py-0.5 rounded-full",
                    r.enabled
                      ? dm ? "bg-emerald-500/15 text-emerald-400" : "bg-emerald-50 text-emerald-700"
                      : dm ? "bg-slate-800 text-slate-500" : "bg-slate-100 text-slate-500")}>
                    {r.enabled ? "Activa" : "Inactiva"}
                  </span>
                </div>

                {/* Rule flow visualization */}
                <div className="flex items-center gap-2 flex-wrap">
                  <div className={cn("flex items-center gap-1.5 text-xs px-2.5 py-1 rounded-lg", dm ? "bg-slate-800 text-slate-300" : "bg-slate-100 text-slate-700")}>
                    <Clock className="w-3 h-3 text-amber-500" />
                    <span><strong>{r.trigger_days}d</strong> sin actividad en <strong>{r.trigger_stage}</strong></span>
                  </div>
                  <ArrowRight className={cn("w-3.5 h-3.5 shrink-0", dm ? "text-slate-600" : "text-slate-400")} />
                  <div className={cn("flex items-center gap-1.5 text-xs px-2.5 py-1 rounded-lg", actionColor(r.action_type))}>
                    {actionIcon(r.action_type)}
                    <span>{actionLabel(r)}</span>
                  </div>
                </div>

                {r.last_run && (
                  <p className={cn("text-[10px] mt-1.5", dm ? "text-slate-600" : "text-slate-400")}>
                    Última ejecución: {new Date(r.last_run).toLocaleDateString("es-CL")}
                    {r.leads_affected !== undefined && ` · ${r.leads_affected} lead(s) afectados`}
                  </p>
                )}
              </div>

              <div className="flex items-center gap-2 shrink-0">
                <button onClick={() => handleRun(r.id)} disabled={runningId === r.id}
                  className={cn("flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs font-medium border transition-all disabled:opacity-50",
                    dm ? "border-slate-700 text-slate-400 hover:border-violet-500 hover:text-violet-400" : "border-slate-200 text-slate-600 hover:border-violet-300 hover:text-violet-600 bg-white")}>
                  {runningId === r.id ? <RefreshCw className="w-3.5 h-3.5 animate-spin" /> : <Play className="w-3.5 h-3.5" />}
                  Ejecutar
                </button>
                <button onClick={() => handleToggle(r)} className="transition-transform hover:scale-105">
                  {r.enabled
                    ? <ToggleRight className="w-8 h-8 text-indigo-500" />
                    : <ToggleLeft className={cn("w-8 h-8", dm ? "text-slate-600" : "text-slate-300")} />}
                </button>
                <button onClick={() => openEdit(r)}
                  className={cn("p-1.5 rounded-lg transition-colors", dm ? "text-slate-400 hover:text-white hover:bg-slate-800" : "text-slate-400 hover:text-slate-900 hover:bg-slate-100")}>
                  <Edit2 className="w-3.5 h-3.5" />
                </button>
                <button onClick={() => handleDelete(r.id)} disabled={deletingId === r.id}
                  className={cn("p-1.5 rounded-lg transition-colors", dm ? "text-slate-600 hover:text-rose-400 hover:bg-rose-500/10" : "text-slate-300 hover:text-rose-600 hover:bg-rose-50")}>
                  {deletingId === r.id ? <RefreshCw className="w-3.5 h-3.5 animate-spin" /> : <Trash2 className="w-3.5 h-3.5" />}
                </button>
              </div>
            </div>
          </div>
        ))}
      </div>

      {/* Create/Edit Modal */}
      {showModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/50 backdrop-blur-sm">
          <div className={cn("w-full max-w-lg rounded-2xl shadow-2xl max-h-[90vh] flex flex-col", dm ? "bg-slate-900 border border-slate-800" : "bg-white")}>
            <div className={cn("flex items-center justify-between px-6 py-4 border-b shrink-0", dm ? "border-slate-800" : "border-slate-200")}>
              <h2 className={cn("font-bold text-base", dm ? "text-white" : "text-slate-900")}>
                {editingId ? "Editar regla" : "Nueva regla"}
              </h2>
              <button onClick={closeModal} className={cn("p-1.5 rounded-lg", dm ? "text-slate-400 hover:text-white" : "text-slate-400 hover:text-slate-900")}>
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="overflow-y-auto flex-1 px-6 py-5 space-y-5">
              {/* Name */}
              <div>
                <label className={cn("block text-xs font-semibold mb-1.5", dm ? "text-slate-300" : "text-slate-700")}>Nombre de la regla *</label>
                <input value={form.name} onChange={e => setForm(f => ({ ...f, name: e.target.value }))}
                  placeholder="Ej: Seguimiento leads calificados" className={inputCls} />
              </div>

              {/* Trigger */}
              <div className={cn("rounded-xl border p-4 space-y-3", dm ? "border-amber-500/20 bg-amber-500/5" : "border-amber-100 bg-amber-50")}>
                <p className={cn("text-xs font-semibold flex items-center gap-1.5", dm ? "text-amber-300" : "text-amber-700")}>
                  <Clock className="w-3.5 h-3.5" /> Disparador — CUANDO
                </p>
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className={cn("block text-[10px] font-medium mb-1", dm ? "text-slate-400" : "text-slate-600")}>Etapa del lead</label>
                    <select value={form.trigger_stage} onChange={e => setForm(f => ({ ...f, trigger_stage: e.target.value }))}
                      className={cn(inputCls, "cursor-pointer")}>
                      {STAGES.map(s => <option key={s} value={s}>{s}</option>)}
                    </select>
                  </div>
                  <div>
                    <label className={cn("block text-[10px] font-medium mb-1", dm ? "text-slate-400" : "text-slate-600")}>Días sin actividad</label>
                    <div className="flex items-center gap-2">
                      <input type="range" min="1" max="30" value={form.trigger_days}
                        onChange={e => setForm(f => ({ ...f, trigger_days: parseInt(e.target.value) }))}
                        className="flex-1 accent-amber-500" />
                      <span className={cn("text-sm font-bold w-10 text-center px-2 py-1 rounded-lg shrink-0",
                        dm ? "bg-amber-500/20 text-amber-300" : "bg-amber-100 text-amber-700")}>{form.trigger_days}d</span>
                    </div>
                  </div>
                </div>
              </div>

              {/* Action */}
              <div className={cn("rounded-xl border p-4 space-y-3", dm ? "border-indigo-500/20 bg-indigo-500/5" : "border-indigo-100 bg-indigo-50")}>
                <p className={cn("text-xs font-semibold flex items-center gap-1.5", dm ? "text-indigo-300" : "text-indigo-700")}>
                  <ArrowRight className="w-3.5 h-3.5" /> Acción — ENTONCES
                </p>
                <div className="space-y-2">
                  {ACTION_TYPES.map(at => {
                    const Icon = at.icon;
                    return (
                      <button key={at.id} onClick={() => setForm(f => ({ ...f, action_type: at.id }))}
                        className={cn("w-full flex items-center gap-2.5 p-2.5 rounded-xl border text-left transition-all",
                          form.action_type === at.id
                            ? dm ? "border-indigo-500/50 bg-indigo-500/10" : "border-indigo-500 bg-white"
                            : dm ? "border-slate-700 hover:border-slate-600 bg-slate-800/50" : "border-slate-200 hover:border-slate-300 bg-white")}>
                        <Icon className={cn("w-4 h-4 shrink-0", form.action_type === at.id ? "text-indigo-500" : dm ? "text-slate-500" : "text-slate-400")} />
                        <span className={cn("text-xs font-medium", dm ? "text-white" : "text-slate-900")}>{at.label}</span>
                      </button>
                    );
                  })}
                </div>

                {/* Action details */}
                {form.action_type === "move_stage" && (
                  <div>
                    <label className={cn("block text-[10px] font-medium mb-1", dm ? "text-slate-400" : "text-slate-600")}>Mover a etapa</label>
                    <select value={form.action_stage} onChange={e => setForm(f => ({ ...f, action_stage: e.target.value }))}
                      className={cn(inputCls, "cursor-pointer")}>
                      {STAGES.filter(s => s !== form.trigger_stage).map(s => <option key={s} value={s}>{s}</option>)}
                    </select>
                  </div>
                )}
                {form.action_type === "send_message" && (
                  <div>
                    <label className={cn("block text-[10px] font-medium mb-1", dm ? "text-slate-400" : "text-slate-600")}>Mensaje a enviar</label>
                    <textarea value={form.action_message} onChange={e => setForm(f => ({ ...f, action_message: e.target.value }))}
                      rows={3} placeholder="Hola {nombre}, quería hacer seguimiento..."
                      className={cn(inputCls, "resize-none")} />
                    <p className={cn("text-[10px] mt-1", dm ? "text-slate-600" : "text-slate-400")}>Usa {"{nombre}"} para personalizar.</p>
                  </div>
                )}
                {form.action_type === "notify_agent" && (
                  <p className={cn("text-xs", dm ? "text-slate-400" : "text-slate-500")}>
                    Se enviará una notificación interna al agente asignado del lead.
                  </p>
                )}
              </div>
            </div>

            <div className={cn("flex items-center justify-between gap-3 px-6 py-4 border-t shrink-0", dm ? "border-slate-800" : "border-slate-200")}>
              <div className="flex items-center gap-2">
                <span className={cn("text-xs", dm ? "text-slate-400" : "text-slate-500")}>Estado:</span>
                <button onClick={() => setForm(f => ({ ...f, enabled: !f.enabled }))}>
                  {form.enabled
                    ? <ToggleRight className="w-8 h-8 text-indigo-500" />
                    : <ToggleLeft className={cn("w-8 h-8", dm ? "text-slate-600" : "text-slate-300")} />}
                </button>
                <span className={cn("text-xs font-medium", form.enabled ? (dm ? "text-emerald-400" : "text-emerald-600") : (dm ? "text-slate-500" : "text-slate-400"))}>
                  {form.enabled ? "Activa" : "Inactiva"}
                </span>
              </div>
              <div className="flex items-center gap-2">
                <button onClick={closeModal}
                  className={cn("px-4 py-2 rounded-lg text-sm transition-colors", dm ? "text-slate-400 hover:text-white" : "text-slate-500 hover:text-slate-900")}>
                  Cancelar
                </button>
                <button onClick={handleSave} disabled={saving || !form.name.trim()}
                  className="flex items-center gap-2 px-5 py-2 bg-indigo-600 hover:bg-indigo-500 disabled:opacity-50 text-white rounded-lg text-sm font-semibold transition-all">
                  {saving ? <RefreshCw className="w-3.5 h-3.5 animate-spin" /> : <Save className="w-3.5 h-3.5" />}
                  {editingId ? "Guardar cambios" : "Crear regla"}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
