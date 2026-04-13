import React, { useState, useEffect } from "react";
import { Plus, Pencil, Trash2, X, Check, MessageSquare, Tag } from "lucide-react";
import { api } from "@/lib/api";
import { cn } from "@/lib/utils";

export default function Templates() {
  const [templates, setTemplates] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [showForm, setShowForm] = useState(false);
  const [editing, setEditing] = useState<any | null>(null);
  const [form, setForm] = useState({ title: '', content: '', category: 'General' });
  const [saving, setSaving] = useState(false);
  const [darkMode] = useState(() => localStorage.getItem('theme') === 'dark');
  const dm = darkMode;

  const categories = ['General', 'Saludo', 'Seguimiento', 'Cierre', 'Soporte', 'Cobro'];

  useEffect(() => { load(); }, []);

  async function load() {
    try {
      setLoading(true);
      const data = await api.getTemplates();
      setTemplates(data);
    } catch {} finally { setLoading(false); }
  }

  function openNew() {
    setEditing(null);
    setForm({ title: '', content: '', category: 'General' });
    setShowForm(true);
  }

  function openEdit(t: any) {
    setEditing(t);
    setForm({ title: t.title, content: t.content, category: t.category });
    setShowForm(true);
  }

  async function save() {
    if (!form.title.trim() || !form.content.trim()) return;
    setSaving(true);
    try {
      if (editing) {
        const updated = await api.updateTemplate(editing.id, form);
        setTemplates(ts => ts.map(t => t.id === editing.id ? updated : t));
      } else {
        const created = await api.createTemplate(form);
        setTemplates(ts => [...ts, created]);
      }
      setShowForm(false);
    } catch {} finally { setSaving(false); }
  }

  async function remove(id: number) {
    if (!confirm('¿Eliminar esta plantilla?')) return;
    await api.deleteTemplate(id);
    setTemplates(ts => ts.filter(t => t.id !== id));
  }

  const grouped = categories.reduce((acc, cat) => {
    const items = templates.filter(t => t.category === cat);
    if (items.length > 0) acc[cat] = items;
    return acc;
  }, {} as Record<string, any[]>);
  const otherCats = [...new Set(templates.map(t => t.category))].filter(c => !categories.includes(c));
  otherCats.forEach(cat => { grouped[cat] = templates.filter(t => t.category === cat); });

  return (
    <div className="flex-1 overflow-auto">
      <div>
        {/* Header */}
        <div className="flex items-center justify-between mb-6">
          <div>
            <h1 className={cn("text-xl font-bold", dm ? "text-white" : "text-slate-900")}>Plantillas de Mensajes</h1>
            <p className={cn("text-sm mt-0.5", dm ? "text-slate-400" : "text-slate-500")}>Respuestas rápidas reutilizables para tus conversaciones</p>
          </div>
          <button onClick={openNew} className="flex items-center gap-2 px-4 py-2 bg-indigo-600 hover:bg-indigo-500 text-white rounded-lg text-sm font-medium transition-colors">
            <Plus className="w-4 h-4" /> Nueva plantilla
          </button>
        </div>

        {/* Form modal */}
        {showForm && (
          <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/50 backdrop-blur-sm">
            <div className={cn("w-full max-w-lg rounded-xl shadow-2xl border", dm ? "bg-slate-900 border-slate-700" : "bg-white border-slate-200")}>
              <div className={cn("flex items-center justify-between px-5 py-4 border-b", dm ? "border-slate-800" : "border-slate-100")}>
                <h2 className={cn("text-sm font-semibold", dm ? "text-white" : "text-slate-900")}>{editing ? 'Editar plantilla' : 'Nueva plantilla'}</h2>
                <button onClick={() => setShowForm(false)} className={cn("p-1.5 rounded-lg", dm ? "text-slate-400 hover:bg-slate-800" : "text-slate-400 hover:bg-slate-100")}><X className="w-4 h-4" /></button>
              </div>
              <div className="p-5 space-y-4">
                <div>
                  <label className={cn("block text-xs font-medium mb-1.5", dm ? "text-slate-300" : "text-slate-700")}>Título</label>
                  <input value={form.title} onChange={e => setForm(f => ({...f, title: e.target.value}))}
                    placeholder="Ej: Saludo inicial"
                    className={cn("w-full px-3 py-2 rounded-lg text-sm border outline-none transition-all", dm ? "bg-slate-800 border-slate-700 text-white placeholder:text-slate-500 focus:border-indigo-500" : "bg-white border-slate-200 text-slate-900 placeholder:text-slate-400 focus:border-indigo-400 focus:ring-2 focus:ring-indigo-100")} />
                </div>
                <div>
                  <label className={cn("block text-xs font-medium mb-1.5", dm ? "text-slate-300" : "text-slate-700")}>Categoría</label>
                  <select value={form.category} onChange={e => setForm(f => ({...f, category: e.target.value}))}
                    className={cn("w-full px-3 py-2 rounded-lg text-sm border outline-none", dm ? "bg-slate-800 border-slate-700 text-white" : "bg-white border-slate-200 text-slate-900")}>
                    {categories.map(c => <option key={c} value={c}>{c}</option>)}
                  </select>
                </div>
                <div>
                  <label className={cn("block text-xs font-medium mb-1.5", dm ? "text-slate-300" : "text-slate-700")}>Mensaje</label>
                  <textarea value={form.content} onChange={e => setForm(f => ({...f, content: e.target.value}))}
                    rows={5} placeholder="Escribe el contenido de la plantilla..."
                    className={cn("w-full px-3 py-2 rounded-lg text-sm border outline-none transition-all resize-none", dm ? "bg-slate-800 border-slate-700 text-white placeholder:text-slate-500 focus:border-indigo-500" : "bg-white border-slate-200 text-slate-900 placeholder:text-slate-400 focus:border-indigo-400 focus:ring-2 focus:ring-indigo-100")} />
                </div>
              </div>
              <div className={cn("flex justify-end gap-3 px-5 py-4 border-t", dm ? "border-slate-800" : "border-slate-100")}>
                <button onClick={() => setShowForm(false)} className={cn("px-4 py-2 rounded-lg text-sm font-medium border", dm ? "border-slate-700 text-slate-300 hover:bg-slate-800" : "border-slate-200 text-slate-600 hover:bg-slate-50")}>Cancelar</button>
                <button onClick={save} disabled={saving || !form.title.trim() || !form.content.trim()}
                  className="px-4 py-2 bg-indigo-600 hover:bg-indigo-500 disabled:opacity-50 text-white rounded-lg text-sm font-medium transition-colors flex items-center gap-2">
                  {saving ? <div className="w-3.5 h-3.5 border-2 border-white/30 border-t-white rounded-full animate-spin" /> : <Check className="w-3.5 h-3.5" />}
                  Guardar
                </button>
              </div>
            </div>
          </div>
        )}

        {/* Templates grid */}
        {loading ? (
          <div className="flex items-center justify-center py-20">
            <div className="w-6 h-6 border-2 border-indigo-500 border-t-transparent rounded-full animate-spin" />
          </div>
        ) : templates.length === 0 ? (
          <div className={cn("rounded-xl border-2 border-dashed p-12 text-center", dm ? "border-slate-700" : "border-slate-200")}>
            <MessageSquare className={cn("w-10 h-10 mx-auto mb-3", dm ? "text-slate-600" : "text-slate-300")} />
            <p className={cn("text-sm font-medium", dm ? "text-slate-400" : "text-slate-500")}>No tienes plantillas aún</p>
            <p className={cn("text-xs mt-1 mb-4", dm ? "text-slate-600" : "text-slate-400")}>Crea plantillas para responder más rápido</p>
            <button onClick={openNew} className="px-4 py-2 bg-indigo-600 text-white rounded-lg text-sm font-medium">Crear primera plantilla</button>
          </div>
        ) : (
          <div className="space-y-6">
            {Object.entries(grouped).map(([cat, items]) => (
              <div key={cat}>
                <div className="flex items-center gap-2 mb-3">
                  <Tag className={cn("w-3.5 h-3.5", dm ? "text-slate-500" : "text-slate-400")} />
                  <span className={cn("text-xs font-semibold uppercase tracking-wider", dm ? "text-slate-500" : "text-slate-400")}>{cat}</span>
                  <span className={cn("text-xs px-1.5 py-0.5 rounded-full", dm ? "bg-slate-800 text-slate-500" : "bg-slate-100 text-slate-500")}>{items.length}</span>
                </div>
                <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                  {items.map(t => (
                    <div key={t.id} className={cn("rounded-xl border p-4 group", dm ? "bg-slate-900 border-slate-800 hover:border-slate-700" : "bg-white border-slate-200 hover:border-slate-300 hover:shadow-sm")}>
                      <div className="flex items-start justify-between gap-2 mb-2">
                        <p className={cn("text-sm font-semibold", dm ? "text-white" : "text-slate-900")}>{t.title}</p>
                        <div className="flex items-center gap-1 opacity-0 group-hover:opacity-100 transition-opacity shrink-0">
                          <button onClick={() => openEdit(t)} className={cn("p-1.5 rounded-lg transition-colors", dm ? "text-slate-400 hover:bg-slate-800 hover:text-white" : "text-slate-400 hover:bg-slate-100 hover:text-slate-700")}><Pencil className="w-3.5 h-3.5" /></button>
                          <button onClick={() => remove(t.id)} className={cn("p-1.5 rounded-lg transition-colors", dm ? "text-slate-400 hover:bg-red-900/30 hover:text-red-400" : "text-slate-400 hover:bg-red-50 hover:text-red-500")}><Trash2 className="w-3.5 h-3.5" /></button>
                        </div>
                      </div>
                      <p className={cn("text-xs leading-relaxed line-clamp-3", dm ? "text-slate-400" : "text-slate-500")}>{t.content}</p>
                    </div>
                  ))}
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
