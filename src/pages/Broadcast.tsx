import React, { useState, useEffect } from "react";
import { Send, Users, Filter, AlertTriangle, CheckCircle2, Megaphone } from "lucide-react";
import { api } from "@/lib/api";
import { cn } from "@/lib/utils";

const STATUSES = ['Todos', 'Nuevo', 'Calificado', 'En Negociación', 'Cerrado Ganado', 'Cerrado Perdido'];

export default function Broadcast() {
  const [message, setMessage] = useState('');
  const [filterStatus, setFilterStatus] = useState('Todos');
  const [stats, setStats] = useState<any>(null);
  const [templates, setTemplates] = useState<any[]>([]);
  const [sending, setSending] = useState(false);
  const [result, setResult] = useState<any>(null);
  const [darkMode] = useState(() => localStorage.getItem('theme') === 'dark');
  const dm = darkMode;

  useEffect(() => {
    api.getBroadcastStats().then(setStats).catch(() => {});
    api.getTemplates().then(setTemplates).catch(() => {});
  }, []);

  const targetCount = stats
    ? filterStatus === 'Todos'
      ? stats.total
      : (stats.byStatus?.find((s: any) => s.status === filterStatus)?.count || 0)
    : 0;

  async function handleSend() {
    if (!message.trim() || targetCount === 0) return;
    if (!confirm(`¿Enviar este mensaje a ${targetCount} contacto(s)?`)) return;
    setSending(true);
    setResult(null);
    try {
      const res = await api.sendBroadcast({
        message: message.trim(),
        filterStatus: filterStatus !== 'Todos' ? filterStatus : undefined,
      });
      setResult(res);
      setMessage('');
    } catch (e: any) {
      setResult({ error: e.message });
    } finally { setSending(false); }
  }

  return (
    <div className="flex-1 overflow-auto">
      <div>
        {/* Header */}
        <div className="flex items-center justify-between gap-3 mb-6">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-indigo-600/10 flex items-center justify-center">
              <Megaphone className="w-5 h-5 text-indigo-500" />
            </div>
            <div>
              <h1 className={cn("text-xl font-bold", dm ? "text-white" : "text-slate-900")}>Envío Masivo</h1>
              <p className={cn("text-sm", dm ? "text-slate-400" : "text-slate-500")}>Envía un mensaje a múltiples contactos por WhatsApp</p>
            </div>
          </div>
          <button onClick={handleSend} disabled={sending || !message.trim() || targetCount === 0}
            className="flex items-center gap-2 px-5 py-2.5 bg-indigo-600 hover:bg-indigo-500 disabled:opacity-50 disabled:cursor-not-allowed text-white rounded-xl text-sm font-semibold transition-all shadow-md shadow-indigo-500/20 shrink-0">
            {sending ? (
              <><div className="w-3.5 h-3.5 border-2 border-white/30 border-t-white rounded-full animate-spin" /> Enviando...</>
            ) : (
              <><Send className="w-3.5 h-3.5" /> Enviar a {targetCount} contacto(s)</>
            )}
          </button>
        </div>

        <div className="space-y-4">
          {/* Target filter */}
          <div className={cn("rounded-xl border p-4", dm ? "bg-slate-900 border-slate-800" : "bg-white border-slate-200")}>
            <div className="flex items-center gap-2 mb-3">
              <Filter className={cn("w-4 h-4", dm ? "text-slate-400" : "text-slate-500")} />
              <span className={cn("text-sm font-medium", dm ? "text-slate-300" : "text-slate-700")}>Segmento de destinatarios</span>
            </div>
            <div className="flex flex-wrap gap-2">
              {STATUSES.map(s => (
                <button key={s} onClick={() => setFilterStatus(s)}
                  className={cn("px-3 py-1.5 rounded-lg text-xs font-medium border transition-all",
                    filterStatus === s
                      ? "bg-indigo-600 border-indigo-600 text-white"
                      : dm ? "border-slate-700 text-slate-400 hover:border-slate-600 hover:text-slate-300" : "border-slate-200 text-slate-600 hover:border-slate-300 hover:bg-slate-50"
                  )}>
                  {s}
                  {stats && s !== 'Todos' && (
                    <span className="ml-1.5 opacity-60">
                      ({stats.byStatus?.find((x: any) => x.status === s)?.count || 0})
                    </span>
                  )}
                  {stats && s === 'Todos' && <span className="ml-1.5 opacity-60">({stats.total})</span>}
                </button>
              ))}
            </div>
            {targetCount > 0 && (
              <div className={cn("mt-3 flex items-center gap-2 text-xs", dm ? "text-indigo-300" : "text-indigo-600")}>
                <Users className="w-3.5 h-3.5" />
                <span><strong>{targetCount}</strong> contacto(s) recibirán este mensaje</span>
              </div>
            )}
            {targetCount === 0 && stats !== null && (
              <div className={cn("mt-3 flex items-center gap-2 text-xs", dm ? "text-amber-400" : "text-amber-600")}>
                <AlertTriangle className="w-3.5 h-3.5" />
                <span>No hay contactos con número de teléfono en este segmento</span>
              </div>
            )}
          </div>

          {/* Templates picker */}
          {templates.length > 0 && (
            <div className={cn("rounded-xl border p-4", dm ? "bg-slate-900 border-slate-800" : "bg-white border-slate-200")}>
              <p className={cn("text-xs font-medium mb-2", dm ? "text-slate-400" : "text-slate-500")}>Usar plantilla</p>
              <div className="flex flex-wrap gap-2">
                {templates.slice(0, 8).map(t => (
                  <button key={t.id} onClick={() => setMessage(t.content)}
                    className={cn("px-3 py-1.5 rounded-lg text-xs border transition-all", dm ? "border-slate-700 text-slate-400 hover:border-indigo-500 hover:text-indigo-300" : "border-slate-200 text-slate-600 hover:border-indigo-300 hover:text-indigo-600")}>
                    {t.title}
                  </button>
                ))}
              </div>
            </div>
          )}

          {/* Message */}
          <div className={cn("rounded-xl border p-4", dm ? "bg-slate-900 border-slate-800" : "bg-white border-slate-200")}>
            <label className={cn("block text-sm font-medium mb-2", dm ? "text-slate-300" : "text-slate-700")}>Mensaje</label>
            <textarea
              value={message} onChange={e => setMessage(e.target.value)}
              rows={6} placeholder="Escribe el mensaje que se enviará a todos los contactos..."
              className={cn("w-full px-3 py-2.5 rounded-lg text-sm border outline-none resize-none transition-all", dm ? "bg-slate-800 border-slate-700 text-white placeholder:text-slate-500 focus:border-indigo-500" : "bg-slate-50 border-slate-200 text-slate-900 placeholder:text-slate-400 focus:border-indigo-400 focus:bg-white focus:ring-2 focus:ring-indigo-100")}
            />
            <p className={cn("text-xs mt-1.5", dm ? "text-slate-600" : "text-slate-400")}>{message.length} caracteres</p>
          </div>

          {/* Warning */}
          <div className={cn("rounded-xl border p-4 flex gap-3", dm ? "bg-amber-500/5 border-amber-500/20" : "bg-amber-50 border-amber-200")}>
            <AlertTriangle className="w-4 h-4 text-amber-500 shrink-0 mt-0.5" />
            <div>
              <p className={cn("text-xs font-medium", dm ? "text-amber-400" : "text-amber-700")}>Importante</p>
              <p className={cn("text-xs mt-0.5", dm ? "text-amber-500/80" : "text-amber-600")}>
                Solo se enviará a contactos con número de teléfono guardado. Asegúrate de cumplir las políticas de WhatsApp Business para mensajes masivos.
              </p>
            </div>
          </div>

          {/* Result */}
          {result && !result.error && (
            <div className={cn("rounded-xl border p-4 flex items-start gap-3", dm ? "bg-emerald-500/10 border-emerald-500/20" : "bg-emerald-50 border-emerald-200")}>
              <CheckCircle2 className="w-4 h-4 text-emerald-500 shrink-0 mt-0.5" />
              <div>
                <p className={cn("text-xs font-semibold", dm ? "text-emerald-400" : "text-emerald-700")}>Envío completado</p>
                <p className={cn("text-xs mt-0.5", dm ? "text-emerald-500/80" : "text-emerald-600")}>
                  {result.sent} enviados · {result.failed} fallidos de {result.total} total
                </p>
                {result.errors?.length > 0 && (
                  <ul className="mt-1 space-y-0.5">
                    {result.errors.map((e: string, i: number) => <li key={i} className={cn("text-xs", dm ? "text-red-400" : "text-red-600")}>{e}</li>)}
                  </ul>
                )}
              </div>
            </div>
          )}
          {result?.error && (
            <div className={cn("rounded-xl border p-4 flex items-start gap-3", dm ? "bg-red-500/10 border-red-500/20" : "bg-red-50 border-red-200")}>
              <AlertTriangle className="w-4 h-4 text-red-500 shrink-0 mt-0.5" />
              <p className={cn("text-xs", dm ? "text-red-400" : "text-red-600")}>{result.error}</p>
            </div>
          )}

        </div>
      </div>
    </div>
  );
}
