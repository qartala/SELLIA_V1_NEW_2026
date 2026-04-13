import React, { useState, useEffect } from "react";
import { Plus, Pencil, Trash2, X, Check, ListFilter, Type, Hash, Calendar, ToggleLeft, ChevronDown } from "lucide-react";
import { api } from "@/lib/api";
import { cn } from "@/lib/utils";

const FIELD_TYPES = [
  { value: 'text', label: 'Texto', icon: Type },
  { value: 'number', label: 'Número', icon: Hash },
  { value: 'select', label: 'Lista de opciones', icon: ChevronDown },
  { value: 'date', label: 'Fecha', icon: Calendar },
  { value: 'checkbox', label: 'Sí / No', icon: ToggleLeft },
];

export default function CustomFields() {
  const [fields, setFields] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [showForm, setShowForm] = useState(false);
  const [editing, setEditing] = useState<any | null>(null);
  const [form, setForm] = useState({ name: '', field_type: 'text', required: false, optionsText: '' });
  const [saving, setSaving] = useState(false);
  const [darkMode] = useState(() => localStorage.getItem('theme') === 'dark');
  const dm = darkMode;

  useEffect(() => { load(); }, []);

  async function load() {
    try { setLoading(true); setFields(await api.getCustomFields()); }
    catch {} finally { setLoading(false); }
  }

  function openNew() {
    setEditing(null);
    setForm({ name: '', field_type: 'text', required: false, optionsText: '' });
    setShowForm(true);
  }

  function openEdit(f: any) {
    setEditing(f);
    const opts = f.options ? JSON.parse(f.options) : [];
    setForm({ name: f.name, field_type: f.field_type, required: !!f.required, optionsText: Array.isArray(opts) ? opts.join('\n') : '' });
    setShowForm(true);
  }

  async function save() {
    if (!form.name.trim()) return;
    setSaving(true);
    try {
      const opts = form.field_type === 'select' ? form.optionsText.split('\n').map(s => s.trim()).filter(Boolean) : undefined;
      const payload = { name: form.name.trim(), field_type: form.field_type, required: form.required, options: opts, position: editing?.position ?? fields.length };
      if (editing) {
        const updated = await api.updateCustomField(editing.id, payload);
        setFields(fs => fs.map(f => f.id === editing.id ? updated : f));
      } else {
        const created = await api.createCustomField(payload);
        setFields(fs => [...fs, created]);
      }
      setShowForm(false);
    } catch {} finally { setSaving(false); }
  }

  async function remove(id: number) {
    if (!confirm('¿Eliminar este campo? Se perderán todos los valores guardados en leads.')) return;
    await api.deleteCustomField(id);
    setFields(fs => fs.filter(f => f.id !== id));
  }

  const typeInfo = (type: string) => FIELD_TYPES.find(t => t.value === type) || FIELD_TYPES[0];

  return (
    <div className="flex-1 overflow-auto">
      <div>
        <div className="flex items-center justify-between mb-6">
          <div>
            <h1 className={cn("text-xl font-bold", dm ? "text-white" : "text-slate-900")}>Campos Personalizados</h1>
            <p className={cn("text-sm mt-0.5", dm ? "text-slate-400" : "text-slate-500")}>Define campos extra para tus leads según tu tipo de negocio</p>
          </div>
          <button onClick={openNew} className="flex items-center gap-2 px-4 py-2 bg-indigo-600 hover:bg-indigo-500 text-white rounded-lg text-sm font-medium transition-colors">
            <Plus className="w-4 h-4" /> Nuevo campo
          </button>
        </div>

        {showForm && (
          <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/50 backdrop-blur-sm">
            <div className={cn("w-full max-w-md rounded-xl shadow-2xl border", dm ? "bg-slate-900 border-slate-700" : "bg-white border-slate-200")}>
              <div className={cn("flex items-center justify-between px-5 py-4 border-b", dm ? "border-slate-800" : "border-slate-100")}>
                <h2 className={cn("text-sm font-semibold", dm ? "text-white" : "text-slate-900")}>{editing ? 'Editar campo' : 'Nuevo campo'}</h2>
                <button onClick={() => setShowForm(false)} className={cn("p-1.5 rounded-lg", dm ? "text-slate-400 hover:bg-slate-800" : "text-slate-400 hover:bg-slate-100")}><X className="w-4 h-4" /></button>
              </div>
              <div className="p-5 space-y-4">
                <div>
                  <label className={cn("block text-xs font-medium mb-1.5", dm ? "text-slate-300" : "text-slate-700")}>Nombre del campo</label>
                  <input value={form.name} onChange={e => setForm(f => ({...f, name: e.target.value}))} placeholder="Ej: Presupuesto, Ciudad, Talla..."
                    className={cn("w-full px-3 py-2 rounded-lg text-sm border outline-none", dm ? "bg-slate-800 border-slate-700 text-white placeholder:text-slate-500 focus:border-indigo-500" : "bg-white border-slate-200 text-slate-900 focus:border-indigo-400 focus:ring-2 focus:ring-indigo-100")} />
                </div>
                <div>
                  <label className={cn("block text-xs font-medium mb-1.5", dm ? "text-slate-300" : "text-slate-700")}>Tipo de campo</label>
                  <div className="grid grid-cols-2 gap-2">
                    {FIELD_TYPES.map(t => (
                      <button key={t.value} onClick={() => setForm(f => ({...f, field_type: t.value}))}
                        className={cn("flex items-center gap-2 px-3 py-2 rounded-lg text-xs border transition-all",
                          form.field_type === t.value ? "bg-indigo-600 border-indigo-600 text-white" : dm ? "border-slate-700 text-slate-400 hover:border-slate-600" : "border-slate-200 text-slate-600 hover:border-slate-300")}>
                        <t.icon className="w-3.5 h-3.5" />{t.label}
                      </button>
                    ))}
                  </div>
                </div>
                {form.field_type === 'select' && (
                  <div>
                    <label className={cn("block text-xs font-medium mb-1.5", dm ? "text-slate-300" : "text-slate-700")}>Opciones (una por línea)</label>
                    <textarea value={form.optionsText} onChange={e => setForm(f => ({...f, optionsText: e.target.value}))} rows={4} placeholder={"Opción 1\nOpción 2\nOpción 3"}
                      className={cn("w-full px-3 py-2 rounded-lg text-sm border outline-none resize-none", dm ? "bg-slate-800 border-slate-700 text-white placeholder:text-slate-500 focus:border-indigo-500" : "bg-white border-slate-200 text-slate-900 focus:border-indigo-400")} />
                  </div>
                )}
                <label className="flex items-center gap-2.5 cursor-pointer">
                  <input type="checkbox" checked={form.required} onChange={e => setForm(f => ({...f, required: e.target.checked}))} className="w-4 h-4 rounded accent-indigo-600" />
                  <span className={cn("text-sm", dm ? "text-slate-300" : "text-slate-700")}>Campo obligatorio</span>
                </label>
              </div>
              <div className={cn("flex justify-end gap-3 px-5 py-4 border-t", dm ? "border-slate-800" : "border-slate-100")}>
                <button onClick={() => setShowForm(false)} className={cn("px-4 py-2 rounded-lg text-sm font-medium border", dm ? "border-slate-700 text-slate-300 hover:bg-slate-800" : "border-slate-200 text-slate-600 hover:bg-slate-50")}>Cancelar</button>
                <button onClick={save} disabled={saving || !form.name.trim()}
                  className="px-4 py-2 bg-indigo-600 hover:bg-indigo-500 disabled:opacity-50 text-white rounded-lg text-sm font-medium flex items-center gap-2">
                  {saving ? <div className="w-3.5 h-3.5 border-2 border-white/30 border-t-white rounded-full animate-spin" /> : <Check className="w-3.5 h-3.5" />} Guardar
                </button>
              </div>
            </div>
          </div>
        )}

        {loading ? (
          <div className="flex justify-center py-20"><div className="w-6 h-6 border-2 border-indigo-500 border-t-transparent rounded-full animate-spin" /></div>
        ) : fields.length === 0 ? (
          <div className={cn("rounded-xl border-2 border-dashed p-12 text-center", dm ? "border-slate-700" : "border-slate-200")}>
            <ListFilter className={cn("w-10 h-10 mx-auto mb-3", dm ? "text-slate-600" : "text-slate-300")} />
            <p className={cn("text-sm font-medium mb-1", dm ? "text-slate-400" : "text-slate-500")}>No hay campos personalizados</p>
            <p className={cn("text-xs mb-4", dm ? "text-slate-600" : "text-slate-400")}>Agrega campos según tu tipo de negocio (ciudad, presupuesto, talla, etc.)</p>
            <button onClick={openNew} className="px-4 py-2 bg-indigo-600 text-white rounded-lg text-sm font-medium">Crear primer campo</button>
          </div>
        ) : (
          <div className={cn("rounded-xl border overflow-hidden", dm ? "border-slate-800" : "border-slate-200")}>
            {fields.map((f, i) => {
              const ti = typeInfo(f.field_type);
              const opts = f.options ? JSON.parse(f.options) : [];
              return (
                <div key={f.id} className={cn("flex items-center gap-4 px-4 py-3 group", i > 0 && (dm ? "border-t border-slate-800" : "border-t border-slate-100"), dm ? "bg-slate-900 hover:bg-slate-800/50" : "bg-white hover:bg-slate-50")}>
                  <div className={cn("w-8 h-8 rounded-lg flex items-center justify-center shrink-0", dm ? "bg-indigo-500/10" : "bg-indigo-50")}>
                    <ti.icon className="w-4 h-4 text-indigo-500" />
                  </div>
                  <div className="flex-1 min-w-0">
                    <div className="flex items-center gap-2">
                      <p className={cn("text-sm font-medium", dm ? "text-white" : "text-slate-900")}>{f.name}</p>
                      {f.required ? <span className={cn("text-[10px] px-1.5 py-0.5 rounded-full font-medium", dm ? "bg-rose-500/10 text-rose-400" : "bg-rose-50 text-rose-600")}>Obligatorio</span> : null}
                    </div>
                    <p className={cn("text-xs mt-0.5", dm ? "text-slate-500" : "text-slate-400")}>
                      {ti.label}{f.field_type === 'select' && opts.length > 0 ? ` · ${opts.slice(0,3).join(', ')}${opts.length > 3 ? '...' : ''}` : ''}
                    </p>
                  </div>
                  <div className="flex items-center gap-1 opacity-0 group-hover:opacity-100 transition-opacity">
                    <button onClick={() => openEdit(f)} className={cn("p-1.5 rounded-lg", dm ? "text-slate-400 hover:bg-slate-700 hover:text-white" : "text-slate-400 hover:bg-slate-100 hover:text-slate-700")}><Pencil className="w-3.5 h-3.5" /></button>
                    <button onClick={() => remove(f.id)} className={cn("p-1.5 rounded-lg", dm ? "text-slate-400 hover:bg-red-900/30 hover:text-red-400" : "text-slate-400 hover:bg-red-50 hover:text-red-500")}><Trash2 className="w-3.5 h-3.5" /></button>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}
