import { useState, useEffect } from "react";
import {
  GitBranch, Plus, Trash2, Edit2, ToggleLeft, ToggleRight,
  ChevronDown, ChevronUp, Save, X, Users, CheckCircle2,
  AlertTriangle, RefreshCw, Clock, MessageSquare, Play,
} from "lucide-react";
import { api } from "@/lib/api";
import { cn } from "@/lib/utils";

const STATUSES = ["Todos", "Nuevo", "Calificado", "En Negociación", "Cerrado Ganado", "Cerrado Perdido"];

const EXAMPLE_STEPS = [
  { day_offset: 0, message: "Hola {nombre}, gracias por tu interés. ¿Cómo puedo ayudarte hoy? 😊" },
  { day_offset: 3, message: "Hola {nombre}, quería saber si pudiste revisar lo que conversamos. ¿Tienes alguna duda?" },
  { day_offset: 7, message: "Hola {nombre} 👋, solo quería hacer un último seguimiento. Estamos aquí cuando nos necesites." },
];

type Step = { id?: number; day_offset: number; message: string };
type Sequence = { id: number; name: string; enabled: boolean; steps: Step[]; enrollments_count?: number };

const emptyForm = (): { name: string; enabled: boolean; steps: Step[] } => ({
  name: "",
  enabled: true,
  steps: [{ day_offset: 0, message: "" }],
});

export default function DripSequences() {
  const [dm, setDm] = useState(() => localStorage.getItem("theme") === "dark");
  const [sequences, setSequences] = useState<Sequence[]>([]);
  const [enrollments, setEnrollments] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [showModal, setShowModal] = useState(false);
  const [editingId, setEditingId] = useState<number | null>(null);
  const [form, setForm] = useState(emptyForm());
  const [saving, setSaving] = useState(false);
  const [showEnroll, setShowEnroll] = useState<number | null>(null);
  const [enrollStatus, setEnrollStatus] = useState("Todos");
  const [enrolling, setEnrolling] = useState(false);
  const [enrollResult, setEnrollResult] = useState<string | null>(null);
  const [toast, setToast] = useState<{ ok: boolean; text: string } | null>(null);
  const [deletingId, setDeletingId] = useState<number | null>(null);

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
      const [seqs, enrls] = await Promise.all([api.getDripSequences(), api.getDripEnrollments()]);
      setSequences(seqs);
      setEnrollments(enrls);
    } catch { /* ignore */ }
    finally { setLoading(false); }
  };

  useEffect(() => { load(); }, []);

  const showMsg = (ok: boolean, text: string) => {
    setToast({ ok, text });
    setTimeout(() => setToast(null), 3500);
  };

  const openCreate = () => {
    setEditingId(null);
    setForm(emptyForm());
    setShowModal(true);
  };

  const openEdit = (seq: Sequence) => {
    setEditingId(seq.id);
    setForm({ name: seq.name, enabled: seq.enabled, steps: seq.steps.map(s => ({ ...s })) });
    setShowModal(true);
  };

  const closeModal = () => { setShowModal(false); setEditingId(null); };

  const handleSave = async () => {
    if (!form.name.trim() || form.steps.length === 0) return;
    setSaving(true);
    try {
      if (editingId) {
        const updated = await api.updateDripSequence(editingId, form);
        setSequences(s => s.map(x => x.id === editingId ? { ...x, ...updated } : x));
        showMsg(true, "Secuencia actualizada.");
      } else {
        const created = await api.createDripSequence(form);
        setSequences(s => [...s, created]);
        showMsg(true, "Secuencia creada.");
      }
      closeModal();
    } catch (e: any) { showMsg(false, e.message); }
    finally { setSaving(false); }
  };

  const handleToggle = async (seq: Sequence) => {
    try {
      await api.updateDripSequence(seq.id, { enabled: !seq.enabled });
      setSequences(s => s.map(x => x.id === seq.id ? { ...x, enabled: !x.enabled } : x));
    } catch (e: any) { showMsg(false, e.message); }
  };

  const handleDelete = async (id: number) => {
    if (!confirm("¿Eliminar esta secuencia y todos sus envíos activos?")) return;
    setDeletingId(id);
    try {
      await api.deleteDripSequence(id);
      setSequences(s => s.filter(x => x.id !== id));
      showMsg(true, "Secuencia eliminada.");
    } catch (e: any) { showMsg(false, e.message); }
    finally { setDeletingId(null); }
  };

  const handleEnroll = async (seqId: number) => {
    setEnrolling(true);
    setEnrollResult(null);
    try {
      const res = await api.enrollDripSequence(seqId, {
        filter_status: enrollStatus !== "Todos" ? enrollStatus : undefined,
      });
      setEnrollResult(`✓ ${res.enrolled} lead(s) inscritos en la secuencia.`);
      load();
    } catch (e: any) { setEnrollResult(`Error: ${e.message}`); }
    finally { setEnrolling(false); }
  };

  const handleCancelEnrollment = async (id: number) => {
    try {
      await api.cancelDripEnrollment(id);
      setEnrollments(e => e.filter(x => x.id !== id));
    } catch (e: any) { showMsg(false, e.message); }
  };

  const addStep = () => {
    const last = form.steps[form.steps.length - 1];
    setForm(f => ({ ...f, steps: [...f.steps, { day_offset: (last?.day_offset ?? 0) + 3, message: "" }] }));
  };

  const removeStep = (i: number) => {
    setForm(f => ({ ...f, steps: f.steps.filter((_, idx) => idx !== i) }));
  };

  const moveStep = (i: number, dir: -1 | 1) => {
    setForm(f => {
      const steps = [...f.steps];
      const j = i + dir;
      if (j < 0 || j >= steps.length) return f;
      [steps[i], steps[j]] = [steps[j], steps[i]];
      return { ...f, steps };
    });
  };

  const card = cn("rounded-xl border p-5", dm ? "bg-slate-900 border-slate-800" : "bg-white border-slate-200");

  if (loading) return (
    <div className="flex-1 flex items-center justify-center h-64">
      <div className="w-8 h-8 border-2 border-indigo-500/30 border-t-indigo-500 rounded-full animate-spin" />
    </div>
  );

  return (
    <div className="space-y-5 w-full">
      {/* Toast */}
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
            <div className={cn("w-9 h-9 rounded-xl flex items-center justify-center shrink-0", dm ? "bg-indigo-500/15" : "bg-indigo-50")}>
              <GitBranch className="w-4 h-4 text-indigo-500" />
            </div>
            <h1 className={cn("text-xl font-bold", dm ? "text-white" : "text-slate-900")}>Secuencias Drip</h1>
          </div>
          <p className={cn("text-sm ml-12", dm ? "text-slate-400" : "text-slate-500")}>
            Automatiza seguimientos: Día 1 → mensaje A, Día 3 → mensaje B, Día 7 → mensaje C.
          </p>
        </div>
        <button onClick={openCreate}
          className="flex items-center gap-2 px-4 py-2 bg-indigo-600 hover:bg-indigo-500 text-white rounded-xl text-sm font-semibold transition-all shadow-sm shrink-0">
          <Plus className="w-4 h-4" /> Nueva Secuencia
        </button>
      </div>

      {/* Empty state */}
      {sequences.length === 0 && (
        <div className={cn(card, "flex flex-col items-center py-12 gap-4")}>
          <div className={cn("w-14 h-14 rounded-2xl flex items-center justify-center", dm ? "bg-slate-800" : "bg-slate-100")}>
            <GitBranch className={cn("w-6 h-6", dm ? "text-slate-500" : "text-slate-400")} />
          </div>
          <div className="text-center">
            <p className={cn("font-semibold", dm ? "text-white" : "text-slate-900")}>Sin secuencias todavía</p>
            <p className={cn("text-sm mt-1", dm ? "text-slate-400" : "text-slate-500")}>Crea tu primera secuencia de mensajes automáticos.</p>
          </div>
          <button onClick={openCreate}
            className="flex items-center gap-2 px-4 py-2 bg-indigo-600 hover:bg-indigo-500 text-white rounded-xl text-sm font-semibold transition-all">
            <Plus className="w-4 h-4" /> Crear secuencia
          </button>
        </div>
      )}

      {/* Sequences list */}
      <div className="space-y-3">
        {sequences.map(seq => {
          const active = enrollments.filter(e => e.sequence_id === seq.id && e.status === "active").length;
          return (
            <div key={seq.id} className={cn(card, "space-y-0")}>
              <div className="flex items-start gap-3">
                <div className="flex-1 min-w-0">
                  <div className="flex items-center gap-2 flex-wrap">
                    <span className={cn("font-semibold text-sm", dm ? "text-white" : "text-slate-900")}>{seq.name}</span>
                    <span className={cn("text-[10px] font-semibold px-2 py-0.5 rounded-full",
                      seq.enabled
                        ? dm ? "bg-emerald-500/15 text-emerald-400" : "bg-emerald-50 text-emerald-700"
                        : dm ? "bg-slate-800 text-slate-500" : "bg-slate-100 text-slate-500"
                    )}>
                      {seq.enabled ? "Activa" : "Inactiva"}
                    </span>
                    {active > 0 && (
                      <span className={cn("text-[10px] font-semibold px-2 py-0.5 rounded-full", dm ? "bg-indigo-500/15 text-indigo-400" : "bg-indigo-50 text-indigo-700")}>
                        {active} activos
                      </span>
                    )}
                  </div>
                  <div className="flex flex-wrap gap-2 mt-2">
                    {seq.steps.map((step, i) => (
                      <div key={i} className={cn("flex items-center gap-1.5 text-xs px-2 py-1 rounded-lg", dm ? "bg-slate-800 text-slate-300" : "bg-slate-50 text-slate-600")}>
                        <Clock className="w-3 h-3 text-indigo-400" />
                        <span>Día {step.day_offset}</span>
                      </div>
                    ))}
                  </div>
                </div>
                <div className="flex items-center gap-2 shrink-0">
                  <button onClick={() => setShowEnroll(showEnroll === seq.id ? null : seq.id)}
                    className={cn("flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium border transition-all",
                      dm ? "border-indigo-500/30 text-indigo-400 hover:bg-indigo-500/10" : "border-indigo-200 text-indigo-600 hover:bg-indigo-50")}>
                    <Users className="w-3.5 h-3.5" /> Inscribir
                  </button>
                  <button onClick={() => handleToggle(seq)} className="transition-transform hover:scale-105">
                    {seq.enabled
                      ? <ToggleRight className="w-8 h-8 text-indigo-500" />
                      : <ToggleLeft className={cn("w-8 h-8", dm ? "text-slate-600" : "text-slate-300")} />}
                  </button>
                  <button onClick={() => openEdit(seq)}
                    className={cn("p-1.5 rounded-lg transition-colors", dm ? "text-slate-400 hover:text-white hover:bg-slate-800" : "text-slate-400 hover:text-slate-900 hover:bg-slate-100")}>
                    <Edit2 className="w-3.5 h-3.5" />
                  </button>
                  <button onClick={() => handleDelete(seq.id)} disabled={deletingId === seq.id}
                    className={cn("p-1.5 rounded-lg transition-colors", dm ? "text-slate-600 hover:text-rose-400 hover:bg-rose-500/10" : "text-slate-300 hover:text-rose-600 hover:bg-rose-50")}>
                    {deletingId === seq.id ? <RefreshCw className="w-3.5 h-3.5 animate-spin" /> : <Trash2 className="w-3.5 h-3.5" />}
                  </button>
                </div>
              </div>

              {/* Enroll panel */}
              {showEnroll === seq.id && (
                <div className={cn("mt-4 pt-4 border-t", dm ? "border-slate-800" : "border-slate-100")}>
                  <p className={cn("text-xs font-semibold mb-3", dm ? "text-slate-300" : "text-slate-700")}>Inscribir leads en esta secuencia</p>
                  <div className="flex flex-wrap gap-1.5 mb-3">
                    {STATUSES.map(s => (
                      <button key={s} onClick={() => setEnrollStatus(s)}
                        className={cn("px-2.5 py-1 rounded-lg text-xs border transition-all",
                          enrollStatus === s
                            ? "bg-indigo-600 border-indigo-600 text-white"
                            : dm ? "border-slate-700 text-slate-400 hover:border-slate-600" : "border-slate-200 text-slate-600 hover:border-slate-300")}>
                        {s}
                      </button>
                    ))}
                  </div>
                  <div className="flex items-center gap-3">
                    <button onClick={() => handleEnroll(seq.id)} disabled={enrolling}
                      className="flex items-center gap-2 px-4 py-2 bg-indigo-600 hover:bg-indigo-500 disabled:opacity-50 text-white rounded-lg text-xs font-semibold transition-all">
                      {enrolling ? <RefreshCw className="w-3.5 h-3.5 animate-spin" /> : <Play className="w-3.5 h-3.5" />}
                      Inscribir ahora
                    </button>
                    {enrollResult && (
                      <span className={cn("text-xs", enrollResult.startsWith("Error") ? (dm ? "text-red-400" : "text-red-600") : (dm ? "text-emerald-400" : "text-emerald-600"))}>
                        {enrollResult}
                      </span>
                    )}
                  </div>
                </div>
              )}
            </div>
          );
        })}
      </div>

      {/* Active enrollments */}
      {enrollments.filter(e => e.status === "active").length > 0 && (
        <div className={card}>
          <h2 className={cn("font-semibold text-sm mb-3", dm ? "text-white" : "text-slate-900")}>Envíos activos</h2>
          <div className="space-y-2 max-h-52 overflow-y-auto">
            {enrollments.filter(e => e.status === "active").map(e => (
              <div key={e.id} className={cn("flex items-center gap-3 px-3 py-2 rounded-lg", dm ? "bg-slate-800" : "bg-slate-50")}>
                <div className={cn("w-7 h-7 rounded-full flex items-center justify-center text-xs font-bold shrink-0", dm ? "bg-indigo-500/20 text-indigo-300" : "bg-indigo-100 text-indigo-700")}>
                  {(e.lead_name || "?")[0].toUpperCase()}
                </div>
                <div className="flex-1 min-w-0">
                  <p className={cn("text-xs font-medium truncate", dm ? "text-white" : "text-slate-900")}>{e.lead_name}</p>
                  <p className={cn("text-[10px]", dm ? "text-slate-500" : "text-slate-400")}>{e.sequence_name} · Paso {e.current_step + 1}</p>
                </div>
                <button onClick={() => handleCancelEnrollment(e.id)}
                  className={cn("p-1 rounded-md transition-colors", dm ? "text-slate-600 hover:text-rose-400" : "text-slate-300 hover:text-rose-600")}>
                  <X className="w-3.5 h-3.5" />
                </button>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Create/Edit Modal */}
      {showModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/50 backdrop-blur-sm">
          <div className={cn("w-full max-w-2xl rounded-2xl shadow-2xl max-h-[90vh] flex flex-col", dm ? "bg-slate-900 border border-slate-800" : "bg-white")}>
            {/* Modal header */}
            <div className={cn("flex items-center justify-between px-6 py-4 border-b shrink-0", dm ? "border-slate-800" : "border-slate-200")}>
              <h2 className={cn("font-bold text-base", dm ? "text-white" : "text-slate-900")}>
                {editingId ? "Editar secuencia" : "Nueva secuencia"}
              </h2>
              <button onClick={closeModal} className={cn("p-1.5 rounded-lg", dm ? "text-slate-400 hover:text-white" : "text-slate-400 hover:text-slate-900")}>
                <X className="w-4 h-4" />
              </button>
            </div>

            {/* Modal body */}
            <div className="overflow-y-auto flex-1 px-6 py-5 space-y-5">
              {/* Name */}
              <div>
                <label className={cn("block text-xs font-semibold mb-1.5", dm ? "text-slate-300" : "text-slate-700")}>Nombre de la secuencia</label>
                <input
                  value={form.name}
                  onChange={e => setForm(f => ({ ...f, name: e.target.value }))}
                  placeholder="Ej: Seguimiento leads nuevos"
                  className={cn("w-full px-3 py-2 rounded-lg text-sm border outline-none transition-all",
                    dm ? "bg-slate-800 border-slate-700 text-white placeholder:text-slate-500 focus:border-indigo-500" : "bg-white border-slate-200 text-slate-900 placeholder:text-slate-400 focus:border-indigo-400 focus:ring-2 focus:ring-indigo-100")}
                />
              </div>

              {/* Use example */}
              {!editingId && form.steps.length === 1 && !form.steps[0].message && (
                <button onClick={() => setForm(f => ({ ...f, steps: EXAMPLE_STEPS.map(s => ({ ...s })) }))}
                  className={cn("text-xs px-3 py-1.5 rounded-lg border transition-colors",
                    dm ? "border-indigo-500/30 text-indigo-400 hover:bg-indigo-500/10" : "border-indigo-200 text-indigo-600 hover:bg-indigo-50")}>
                  Usar ejemplo (3 pasos)
                </button>
              )}

              {/* Steps */}
              <div>
                <div className="flex items-center justify-between mb-2">
                  <label className={cn("text-xs font-semibold", dm ? "text-slate-300" : "text-slate-700")}>
                    Pasos de la secuencia ({form.steps.length})
                  </label>
                  <button onClick={addStep}
                    className={cn("flex items-center gap-1 text-xs px-2.5 py-1 rounded-lg border transition-colors",
                      dm ? "border-slate-700 text-slate-400 hover:border-indigo-500 hover:text-indigo-400" : "border-slate-200 text-slate-600 hover:border-indigo-300 hover:text-indigo-600")}>
                    <Plus className="w-3 h-3" /> Agregar paso
                  </button>
                </div>

                <div className="space-y-3">
                  {form.steps.map((step, i) => (
                    <div key={i} className={cn("rounded-xl border p-3 space-y-2.5", dm ? "border-slate-700 bg-slate-800/50" : "border-slate-100 bg-slate-50")}>
                      <div className="flex items-center gap-2">
                        <div className={cn("w-6 h-6 rounded-full flex items-center justify-center text-[10px] font-bold shrink-0", dm ? "bg-indigo-500/20 text-indigo-300" : "bg-indigo-100 text-indigo-700")}>
                          {i + 1}
                        </div>
                        <div className="flex items-center gap-1.5">
                          <Clock className={cn("w-3.5 h-3.5", dm ? "text-slate-400" : "text-slate-500")} />
                          <span className={cn("text-xs", dm ? "text-slate-400" : "text-slate-500")}>Día</span>
                          <input
                            type="number" min="0" max="365"
                            value={step.day_offset}
                            onChange={e => setForm(f => ({ ...f, steps: f.steps.map((s, idx) => idx === i ? { ...s, day_offset: parseInt(e.target.value) || 0 } : s) }))}
                            className={cn("w-14 text-center text-xs px-2 py-1 rounded-lg border outline-none",
                              dm ? "bg-slate-700 border-slate-600 text-white" : "bg-white border-slate-200 text-slate-900")}
                          />
                          <span className={cn("text-xs", dm ? "text-slate-500" : "text-slate-400")}>desde inscripción</span>
                        </div>
                        <div className="ml-auto flex items-center gap-1">
                          <button onClick={() => moveStep(i, -1)} disabled={i === 0}
                            className={cn("p-1 rounded transition-colors disabled:opacity-30", dm ? "text-slate-500 hover:text-slate-300" : "text-slate-400 hover:text-slate-700")}>
                            <ChevronUp className="w-3.5 h-3.5" />
                          </button>
                          <button onClick={() => moveStep(i, 1)} disabled={i === form.steps.length - 1}
                            className={cn("p-1 rounded transition-colors disabled:opacity-30", dm ? "text-slate-500 hover:text-slate-300" : "text-slate-400 hover:text-slate-700")}>
                            <ChevronDown className="w-3.5 h-3.5" />
                          </button>
                          <button onClick={() => removeStep(i)} disabled={form.steps.length === 1}
                            className={cn("p-1 rounded transition-colors disabled:opacity-30", dm ? "text-slate-500 hover:text-rose-400" : "text-slate-400 hover:text-rose-600")}>
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </div>
                      <textarea
                        value={step.message}
                        onChange={e => setForm(f => ({ ...f, steps: f.steps.map((s, idx) => idx === i ? { ...s, message: e.target.value } : s) }))}
                        rows={3}
                        placeholder="Escribe el mensaje… usa {nombre} para personalizar"
                        className={cn("w-full text-sm px-3 py-2 rounded-lg border resize-none outline-none transition-all",
                          dm ? "bg-slate-700 border-slate-600 text-white placeholder:text-slate-500 focus:border-indigo-500" : "bg-white border-slate-200 text-slate-900 placeholder:text-slate-400 focus:border-indigo-400")}
                      />
                      <p className={cn("text-[10px]", dm ? "text-slate-600" : "text-slate-400")}>{step.message.length} caracteres</p>
                    </div>
                  ))}
                </div>
              </div>
            </div>

            {/* Modal footer */}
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
                <button onClick={handleSave} disabled={saving || !form.name.trim() || form.steps.some(s => !s.message.trim())}
                  className="flex items-center gap-2 px-5 py-2 bg-indigo-600 hover:bg-indigo-500 disabled:opacity-50 text-white rounded-lg text-sm font-semibold transition-all">
                  {saving ? <RefreshCw className="w-3.5 h-3.5 animate-spin" /> : <Save className="w-3.5 h-3.5" />}
                  {editingId ? "Guardar cambios" : "Crear secuencia"}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
