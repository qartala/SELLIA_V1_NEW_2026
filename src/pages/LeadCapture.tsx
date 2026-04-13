import { useState, useEffect, useRef } from "react";
import {
  Radio, Plus, Trash2, Edit2, X, Save, RefreshCw,
  CheckCircle2, AlertTriangle, Copy, Code2, ToggleLeft,
  ToggleRight, Eye, ExternalLink,
} from "lucide-react";
import { api } from "@/lib/api";
import { cn } from "@/lib/utils";

type CaptureForm = {
  id: number;
  name: string;
  fields: { phone: boolean; email: boolean; message: boolean };
  greeting_message?: string;
  redirect_url?: string;
  active: boolean;
  leads_captured?: number;
  public_token?: string;
};

const emptyForm = (): Omit<CaptureForm, "id"> => ({
  name: "",
  fields: { phone: true, email: false, message: false },
  greeting_message: "Hola {nombre}, gracias por contactarnos. ¿En qué puedo ayudarte? 😊",
  redirect_url: "",
  active: true,
});

const SELLIA_URL = window.location.origin;
const getEmbedCode = (formId: string) => `<!-- Sellia Lead Capture Widget -->
<script>
  window.SelliaFormId="${formId}";
  (function(){var d=document.createElement('script');d.async=true;d.src='${SELLIA_URL}/widget.js';document.head.appendChild(d);})();
</script>`;

export default function LeadCapture() {
  const [dm, setDm] = useState(() => localStorage.getItem("theme") === "dark");
  const [forms, setForms] = useState<CaptureForm[]>([]);
  const [loading, setLoading] = useState(true);
  const [showModal, setShowModal] = useState(false);
  const [editingId, setEditingId] = useState<number | null>(null);
  const [form, setForm] = useState(emptyForm());
  const [saving, setSaving] = useState(false);
  const [deletingId, setDeletingId] = useState<number | null>(null);
  const [embedFormId, setEmbedFormId] = useState<number | null>(null);
  const [previewFormId, setPreviewFormId] = useState<number | null>(null);
  const [toast, setToast] = useState<{ ok: boolean; text: string } | null>(null);
  const embedRef = useRef<HTMLTextAreaElement>(null);

  useEffect(() => {
    const sync = () => setDm(localStorage.getItem("theme") === "dark");
    window.addEventListener("storage", sync);
    const obs = new MutationObserver(sync);
    obs.observe(document.documentElement, { attributes: true, attributeFilter: ["class"] });
    return () => { window.removeEventListener("storage", sync); obs.disconnect(); };
  }, []);

  const load = async () => {
    setLoading(true);
    try { setForms(await api.getLeadCaptureForms()); }
    catch { /* ignore */ }
    finally { setLoading(false); }
  };

  useEffect(() => { load(); }, []);

  const showMsg = (ok: boolean, text: string) => {
    setToast({ ok, text });
    setTimeout(() => setToast(null), 3500);
  };

  const openCreate = () => { setEditingId(null); setForm(emptyForm()); setShowModal(true); };
  const openEdit = (f: CaptureForm) => {
    setEditingId(f.id);
    setForm({ name: f.name, fields: { ...f.fields }, greeting_message: f.greeting_message || "", redirect_url: f.redirect_url || "", active: f.active });
    setShowModal(true);
  };
  const closeModal = () => { setShowModal(false); setEditingId(null); };

  const handleSave = async () => {
    if (!form.name.trim()) return;
    setSaving(true);
    try {
      if (editingId) {
        const updated = await api.updateLeadCaptureForm(editingId, form);
        setForms(fs => fs.map(x => x.id === editingId ? { ...x, ...updated } : x));
        showMsg(true, "Formulario actualizado.");
      } else {
        const created = await api.createLeadCaptureForm(form);
        setForms(fs => [...fs, created]);
        showMsg(true, "Formulario creado. Copia el código embed para instalarlo.");
      }
      closeModal();
    } catch (e: any) { showMsg(false, e.message); }
    finally { setSaving(false); }
  };

  const handleToggle = async (f: CaptureForm) => {
    try {
      await api.updateLeadCaptureForm(f.id, { active: !f.active });
      setForms(fs => fs.map(x => x.id === f.id ? { ...x, active: !x.active } : x));
    } catch (e: any) { showMsg(false, e.message); }
  };

  const handleDelete = async (id: number) => {
    if (!confirm("¿Eliminar este formulario? Los leads ya capturados no se eliminarán.")) return;
    setDeletingId(id);
    try {
      await api.deleteLeadCaptureForm(id);
      setForms(fs => fs.filter(x => x.id !== id));
      showMsg(true, "Formulario eliminado.");
    } catch (e: any) { showMsg(false, e.message); }
    finally { setDeletingId(null); }
  };

  const copyEmbed = (token: string) => {
    navigator.clipboard.writeText(getEmbedCode(token)).then(() => showMsg(true, "Código copiado al portapapeles."));
  };

  const inputCls = cn("w-full px-3 py-2 rounded-lg text-sm border outline-none transition-all",
    dm ? "bg-slate-800 border-slate-700 text-white placeholder:text-slate-500 focus:border-indigo-500"
      : "bg-white border-slate-200 text-slate-900 placeholder:text-slate-400 focus:border-indigo-400 focus:ring-2 focus:ring-indigo-100");

  const card = cn("rounded-xl border p-5", dm ? "bg-slate-900 border-slate-800" : "bg-white border-slate-200");

  const previewForm = forms.find(f => f.id === previewFormId);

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
            <div className={cn("w-9 h-9 rounded-xl flex items-center justify-center shrink-0", dm ? "bg-sky-500/15" : "bg-sky-50")}>
              <Radio className="w-4 h-4 text-sky-500" />
            </div>
            <h1 className={cn("text-xl font-bold", dm ? "text-white" : "text-slate-900")}>Captura de Leads</h1>
          </div>
          <p className={cn("text-sm ml-12", dm ? "text-slate-400" : "text-slate-500")}>
            Crea formularios embebibles para tu web. Cada envío crea un lead automáticamente y Sellia lo saluda.
          </p>
        </div>
        <button onClick={openCreate}
          className="flex items-center gap-2 px-4 py-2 bg-indigo-600 hover:bg-indigo-500 text-white rounded-xl text-sm font-semibold transition-all shadow-sm shrink-0">
          <Plus className="w-4 h-4" /> Nuevo Formulario
        </button>
      </div>

      {/* How it works */}
      <div className={cn("rounded-xl border p-4 flex gap-3", dm ? "bg-indigo-500/5 border-indigo-500/20" : "bg-indigo-50 border-indigo-100")}>
        <Code2 className="w-4 h-4 text-indigo-500 shrink-0 mt-0.5" />
        <div>
          <p className={cn("text-xs font-semibold", dm ? "text-indigo-300" : "text-indigo-700")}>¿Cómo funciona?</p>
          <p className={cn("text-xs mt-0.5", dm ? "text-indigo-400/80" : "text-indigo-600")}>
            Crea un formulario → copia el código embed → pégalo en tu web o landing page. Cuando alguien lo envía, el lead entra al pipeline como <strong>Nuevo</strong> y Sellia lo saluda automáticamente por WhatsApp.
          </p>
        </div>
      </div>

      {/* Empty state */}
      {forms.length === 0 && (
        <div className={cn(card, "flex flex-col items-center py-12 gap-4")}>
          <div className={cn("w-14 h-14 rounded-2xl flex items-center justify-center", dm ? "bg-slate-800" : "bg-slate-100")}>
            <Radio className={cn("w-6 h-6", dm ? "text-slate-500" : "text-slate-400")} />
          </div>
          <div className="text-center">
            <p className={cn("font-semibold", dm ? "text-white" : "text-slate-900")}>Sin formularios todavía</p>
            <p className={cn("text-sm mt-1", dm ? "text-slate-400" : "text-slate-500")}>Crea tu primer formulario para empezar a capturar leads desde tu web.</p>
          </div>
          <button onClick={openCreate}
            className="flex items-center gap-2 px-4 py-2 bg-indigo-600 hover:bg-indigo-500 text-white rounded-xl text-sm font-semibold transition-all">
            <Plus className="w-4 h-4" /> Crear formulario
          </button>
        </div>
      )}

      {/* Forms list */}
      <div className="space-y-3">
        {forms.map(f => (
          <div key={f.id} className={cn(card, "space-y-3")}>
            <div className="flex items-start gap-3">
              <div className="flex-1 min-w-0">
                <div className="flex items-center gap-2 flex-wrap">
                  <span className={cn("font-semibold text-sm", dm ? "text-white" : "text-slate-900")}>{f.name}</span>
                  <span className={cn("text-[10px] font-semibold px-2 py-0.5 rounded-full",
                    f.active
                      ? dm ? "bg-emerald-500/15 text-emerald-400" : "bg-emerald-50 text-emerald-700"
                      : dm ? "bg-slate-800 text-slate-500" : "bg-slate-100 text-slate-500")}>
                    {f.active ? "Activo" : "Inactivo"}
                  </span>
                  {(f.leads_captured ?? 0) > 0 && (
                    <span className={cn("text-[10px] font-semibold px-2 py-0.5 rounded-full", dm ? "bg-indigo-500/15 text-indigo-400" : "bg-indigo-50 text-indigo-700")}>
                      {f.leads_captured} leads capturados
                    </span>
                  )}
                </div>
                <div className="flex gap-2 mt-1.5 flex-wrap">
                  {[
                    { key: "phone", label: "Teléfono" },
                    { key: "email", label: "Email" },
                    { key: "message", label: "Mensaje" },
                  ].filter(field => f.fields[field.key as keyof typeof f.fields]).map(field => (
                    <span key={field.key} className={cn("text-[10px] px-2 py-0.5 rounded-full border",
                      dm ? "border-slate-700 text-slate-400" : "border-slate-200 text-slate-500")}>
                      {field.label}
                    </span>
                  ))}
                </div>
              </div>
              <div className="flex items-center gap-2 shrink-0">
                {f.public_token && (
                  <>
                    <button onClick={() => setPreviewFormId(previewFormId === f.id ? null : f.id)}
                      className={cn("flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs font-medium border transition-all",
                        dm ? "border-slate-700 text-slate-400 hover:border-slate-600 hover:text-slate-300" : "border-slate-200 text-slate-600 hover:border-slate-300 bg-white")}>
                      <Eye className="w-3.5 h-3.5" /> Vista previa
                    </button>
                    <button onClick={() => setEmbedFormId(embedFormId === f.id ? null : f.id)}
                      className={cn("flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs font-medium border transition-all",
                        dm ? "border-indigo-500/30 text-indigo-400 hover:bg-indigo-500/10" : "border-indigo-200 text-indigo-600 hover:bg-indigo-50 bg-white")}>
                      <Code2 className="w-3.5 h-3.5" /> Código
                    </button>
                  </>
                )}
                <button onClick={() => handleToggle(f)} className="transition-transform hover:scale-105">
                  {f.active
                    ? <ToggleRight className="w-8 h-8 text-indigo-500" />
                    : <ToggleLeft className={cn("w-8 h-8", dm ? "text-slate-600" : "text-slate-300")} />}
                </button>
                <button onClick={() => openEdit(f)}
                  className={cn("p-1.5 rounded-lg transition-colors", dm ? "text-slate-400 hover:text-white hover:bg-slate-800" : "text-slate-400 hover:text-slate-900 hover:bg-slate-100")}>
                  <Edit2 className="w-3.5 h-3.5" />
                </button>
                <button onClick={() => handleDelete(f.id)} disabled={deletingId === f.id}
                  className={cn("p-1.5 rounded-lg transition-colors", dm ? "text-slate-600 hover:text-rose-400 hover:bg-rose-500/10" : "text-slate-300 hover:text-rose-600 hover:bg-rose-50")}>
                  {deletingId === f.id ? <RefreshCw className="w-3.5 h-3.5 animate-spin" /> : <Trash2 className="w-3.5 h-3.5" />}
                </button>
              </div>
            </div>

            {/* Embed code panel */}
            {embedFormId === f.id && f.public_token && (
              <div className={cn("rounded-xl p-4 border", dm ? "bg-slate-800 border-slate-700" : "bg-slate-50 border-slate-200")}>
                <div className="flex items-center justify-between mb-2">
                  <p className={cn("text-xs font-semibold", dm ? "text-slate-300" : "text-slate-700")}>Código embed — pega esto en tu web</p>
                  <button onClick={() => copyEmbed(f.public_token!)}
                    className="flex items-center gap-1.5 text-xs px-3 py-1 rounded-lg bg-indigo-600 hover:bg-indigo-500 text-white transition-colors">
                    <Copy className="w-3 h-3" /> Copiar
                  </button>
                </div>
                <textarea ref={embedRef} readOnly value={getEmbedCode(f.public_token)}
                  rows={6}
                  className={cn("w-full text-[11px] font-mono px-3 py-2 rounded-lg border resize-none outline-none",
                    dm ? "bg-slate-900 border-slate-700 text-slate-300" : "bg-white border-slate-200 text-slate-700")} />
              </div>
            )}

            {/* Preview panel */}
            {previewFormId === f.id && (
              <div className={cn("rounded-xl p-5 border", dm ? "bg-slate-800 border-slate-700" : "bg-slate-50 border-slate-200")}>
                <p className={cn("text-xs font-semibold mb-4", dm ? "text-slate-300" : "text-slate-700")}>Vista previa del formulario</p>
                <div className={cn("rounded-xl p-5 border max-w-sm mx-auto shadow-sm", dm ? "bg-slate-900 border-slate-700" : "bg-white border-slate-200")}>
                  <h3 className={cn("font-bold text-sm mb-4", dm ? "text-white" : "text-slate-900")}>{f.name}</h3>
                  <div className="space-y-3">
                    <div>
                      <label className={cn("block text-xs font-medium mb-1", dm ? "text-slate-300" : "text-slate-700")}>Nombre *</label>
                      <div className={cn("px-3 py-2 rounded-lg border text-sm", dm ? "border-slate-700 bg-slate-800 text-slate-500" : "border-slate-200 bg-slate-50 text-slate-400")}>Tu nombre</div>
                    </div>
                    {f.fields.phone && (
                      <div>
                        <label className={cn("block text-xs font-medium mb-1", dm ? "text-slate-300" : "text-slate-700")}>Teléfono *</label>
                        <div className={cn("px-3 py-2 rounded-lg border text-sm", dm ? "border-slate-700 bg-slate-800 text-slate-500" : "border-slate-200 bg-slate-50 text-slate-400")}>+56 9 ...</div>
                      </div>
                    )}
                    {f.fields.email && (
                      <div>
                        <label className={cn("block text-xs font-medium mb-1", dm ? "text-slate-300" : "text-slate-700")}>Email</label>
                        <div className={cn("px-3 py-2 rounded-lg border text-sm", dm ? "border-slate-700 bg-slate-800 text-slate-500" : "border-slate-200 bg-slate-50 text-slate-400")}>tu@email.com</div>
                      </div>
                    )}
                    {f.fields.message && (
                      <div>
                        <label className={cn("block text-xs font-medium mb-1", dm ? "text-slate-300" : "text-slate-700")}>Mensaje</label>
                        <div className={cn("px-3 py-2 rounded-lg border text-sm h-16", dm ? "border-slate-700 bg-slate-800 text-slate-500" : "border-slate-200 bg-slate-50 text-slate-400")}>¿En qué te puedo ayudar?</div>
                      </div>
                    )}
                    <button className="w-full py-2.5 bg-indigo-600 text-white rounded-lg text-sm font-semibold mt-1">Enviar</button>
                  </div>
                </div>
              </div>
            )}
          </div>
        ))}
      </div>

      {/* Create/Edit Modal */}
      {showModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/50 backdrop-blur-sm">
          <div className={cn("w-full max-w-md rounded-2xl shadow-2xl max-h-[90vh] flex flex-col", dm ? "bg-slate-900 border border-slate-800" : "bg-white")}>
            <div className={cn("flex items-center justify-between px-6 py-4 border-b shrink-0", dm ? "border-slate-800" : "border-slate-200")}>
              <h2 className={cn("font-bold text-base", dm ? "text-white" : "text-slate-900")}>
                {editingId ? "Editar formulario" : "Nuevo formulario"}
              </h2>
              <button onClick={closeModal} className={cn("p-1.5 rounded-lg", dm ? "text-slate-400 hover:text-white" : "text-slate-400 hover:text-slate-900")}>
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="overflow-y-auto flex-1 px-6 py-5 space-y-4">
              <div>
                <label className={cn("block text-xs font-semibold mb-1.5", dm ? "text-slate-300" : "text-slate-700")}>Nombre del formulario *</label>
                <input value={form.name} onChange={e => setForm(f => ({ ...f, name: e.target.value }))}
                  placeholder="Ej: Formulario Contacto Web" className={inputCls} />
              </div>

              <div>
                <label className={cn("block text-xs font-semibold mb-2", dm ? "text-slate-300" : "text-slate-700")}>Campos del formulario</label>
                <div className="space-y-2">
                  {[
                    { key: "phone" as const, label: "Teléfono / WhatsApp", required: false, note: "Permite el saludo automático" },
                    { key: "email" as const, label: "Email", required: false },
                    { key: "message" as const, label: "Mensaje / consulta", required: false },
                  ].map(field => (
                    <label key={field.key} className={cn("flex items-start gap-3 p-3 rounded-lg border cursor-pointer transition-all",
                      form.fields[field.key]
                        ? dm ? "border-indigo-500/40 bg-indigo-500/5" : "border-indigo-200 bg-indigo-50"
                        : dm ? "border-slate-700 hover:border-slate-600" : "border-slate-200 hover:border-slate-300")}>
                      <input type="checkbox" checked={form.fields[field.key]} onChange={e => setForm(f => ({ ...f, fields: { ...f.fields, [field.key]: e.target.checked } }))}
                        className="mt-0.5 accent-indigo-600" />
                      <div>
                        <p className={cn("text-xs font-medium", dm ? "text-white" : "text-slate-900")}>{field.label}</p>
                        {field.note && <p className={cn("text-[10px] mt-0.5", dm ? "text-slate-500" : "text-slate-400")}>{field.note}</p>}
                      </div>
                    </label>
                  ))}
                </div>
                <p className={cn("text-[10px] mt-1.5", dm ? "text-slate-600" : "text-slate-400")}>El campo Nombre siempre se incluye.</p>
              </div>

              <div>
                <label className={cn("block text-xs font-semibold mb-1.5", dm ? "text-slate-300" : "text-slate-700")}>Mensaje de saludo automático (WhatsApp)</label>
                <textarea value={form.greeting_message} onChange={e => setForm(f => ({ ...f, greeting_message: e.target.value }))}
                  rows={3} placeholder="Hola {nombre}, gracias por contactarnos..."
                  className={cn(inputCls, "resize-none")} />
                <p className={cn("text-[10px] mt-1", dm ? "text-slate-600" : "text-slate-400")}>Usa {"{nombre}"} para personalizar. Solo funciona si el lead tiene teléfono.</p>
              </div>

              <div>
                <label className={cn("block text-xs font-semibold mb-1.5", dm ? "text-slate-300" : "text-slate-700")}>URL de redirección (opcional)</label>
                <input value={form.redirect_url} onChange={e => setForm(f => ({ ...f, redirect_url: e.target.value }))}
                  placeholder="https://tudominio.com/gracias" className={inputCls} />
                <p className={cn("text-[10px] mt-1", dm ? "text-slate-600" : "text-slate-400")}>Redirige al usuario después del envío.</p>
              </div>
            </div>
            <div className={cn("flex items-center justify-between gap-3 px-6 py-4 border-t shrink-0", dm ? "border-slate-800" : "border-slate-200")}>
              <div className="flex items-center gap-2">
                <span className={cn("text-xs", dm ? "text-slate-400" : "text-slate-500")}>Activo:</span>
                <button onClick={() => setForm(f => ({ ...f, active: !f.active }))}>
                  {form.active
                    ? <ToggleRight className="w-8 h-8 text-indigo-500" />
                    : <ToggleLeft className={cn("w-8 h-8", dm ? "text-slate-600" : "text-slate-300")} />}
                </button>
              </div>
              <div className="flex items-center gap-2">
                <button onClick={closeModal}
                  className={cn("px-4 py-2 rounded-lg text-sm transition-colors", dm ? "text-slate-400 hover:text-white" : "text-slate-500 hover:text-slate-900")}>
                  Cancelar
                </button>
                <button onClick={handleSave} disabled={saving || !form.name.trim()}
                  className="flex items-center gap-2 px-5 py-2 bg-indigo-600 hover:bg-indigo-500 disabled:opacity-50 text-white rounded-lg text-sm font-semibold transition-all">
                  {saving ? <RefreshCw className="w-3.5 h-3.5 animate-spin" /> : <Save className="w-3.5 h-3.5" />}
                  {editingId ? "Guardar" : "Crear"}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
