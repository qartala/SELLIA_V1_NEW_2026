import { useState, useEffect } from "react";
import {
  Zap, Clock, MessageSquare, Bell, Save, ToggleLeft, ToggleRight,
  Info, Send, CheckCircle2, AlertTriangle, RefreshCw,
} from "lucide-react";
import { api } from "@/lib/api";
import { cn } from "@/lib/utils";

const VARIABLES = ["{nombre}"];

const TEMPLATES = [
  { label: "Reactivación suave", msg: "Hola {nombre}, notamos que hace un tiempo que no hablamos. ¿Podemos ayudarte con algo? Estamos aquí para lo que necesites. 😊" },
  { label: "Oferta especial", msg: "Hola {nombre} 👋, tenemos una propuesta especial para ti. ¿Te gustaría conocerla? Escríbenos cuando quieras." },
  { label: "Recordatorio directo", msg: "Hola {nombre}, ¿cómo estás? Notamos que quedó pendiente seguir avanzando juntos. ¿Hay algo en lo que podamos ayudarte?" },
  { label: "Check-in amistoso", msg: "¡Hola {nombre}! 🙌 Solo queríamos saber cómo te va y si podemos hacer algo por ti. Estamos disponibles cuando nos necesites." },
];

export default function DormantAutomation() {
  const [dm, setDm] = useState(() => localStorage.getItem("theme") === "dark");
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [saved, setSaved] = useState(false);
  const [dormantLeads, setDormantLeads] = useState<any[]>([]);

  const [config, setConfig] = useState({
    enabled: false,
    inactive_days: 3,
    message_template: TEMPLATES[0].msg,
    send_via: "whatsapp",
  });

  useEffect(() => {
    const sync = () => setDm(localStorage.getItem("theme") === "dark");
    window.addEventListener("storage", sync);
    const obs = new MutationObserver(sync);
    obs.observe(document.documentElement, { attributes: true, attributeFilter: ["class"] });
    return () => { window.removeEventListener("storage", sync); obs.disconnect(); };
  }, []);

  useEffect(() => {
    const load = async () => {
      setLoading(true);
      try {
        const [cfg, leads] = await Promise.all([
          api.getDormantAutoMessage(),
          api.getDormantLeads(),
        ]);
        setConfig({
          enabled: cfg.enabled,
          inactive_days: cfg.inactive_days,
          message_template: cfg.message_template,
          send_via: cfg.send_via,
        });
        setDormantLeads(leads);
      } catch (e) { console.error(e); }
      finally { setLoading(false); }
    };
    load();
  }, []);

  const handleSave = async () => {
    setSaving(true);
    try {
      await api.updateDormantAutoMessage(config);
      setSaved(true);
      setTimeout(() => setSaved(false), 3000);
    } catch (e) { console.error(e); }
    finally { setSaving(false); }
  };

  const preview = config.message_template.replace(/\{nombre\}/gi, "Juan Pérez");

  const card = cn("rounded-xl border p-5 shadow-sm", dm ? "bg-slate-900 border-slate-800" : "bg-white border-slate-200");

  if (loading) {
    return (
      <div className="flex-1 flex items-center justify-center h-64">
        <div className="w-8 h-8 border-2 border-indigo-500/30 border-t-indigo-500 rounded-full animate-spin" />
      </div>
    );
  }

  return (
    <div className="space-y-5 w-full">

      {/* Header */}
      <div className="flex items-center justify-between gap-4">
        <div>
          <h1 className={cn("text-2xl font-bold", dm ? "text-white" : "text-slate-900")}>
            Automatización de Leads Sin Actividad
          </h1>
          <p className={cn("text-sm mt-1", dm ? "text-slate-400" : "text-slate-500")}>
            Envía mensajes automáticos a leads que llevan días sin responder para reactivarlos.
          </p>
        </div>
        <div className="flex items-center gap-3 shrink-0">
          <div className={cn(
            "flex items-center gap-1.5 text-xs font-semibold px-3 py-1.5 rounded-full border",
            config.enabled
              ? dm ? "bg-emerald-500/15 border-emerald-500/30 text-emerald-400" : "bg-emerald-50 border-emerald-200 text-emerald-700"
              : dm ? "bg-slate-800 border-slate-700 text-slate-400" : "bg-slate-50 border-slate-200 text-slate-500"
          )}>
            <span className={cn("w-1.5 h-1.5 rounded-full", config.enabled ? "bg-emerald-500 animate-pulse" : "bg-slate-400")} />
            {config.enabled ? "Activa" : "Inactiva"}
          </div>
          <button
            onClick={handleSave}
            disabled={saving}
            className={cn(
              "flex items-center gap-2 px-4 py-1.5 rounded-xl text-sm font-semibold text-white transition-all shadow-sm",
              saving ? "bg-indigo-400 cursor-not-allowed" : "bg-indigo-600 hover:bg-indigo-700",
              saved && "!bg-emerald-600 hover:!bg-emerald-700"
            )}
          >
            {saving ? <><RefreshCw className="w-4 h-4 animate-spin" /> Guardando...</>
              : saved ? <><CheckCircle2 className="w-4 h-4" /> Guardado</>
              : <><Save className="w-4 h-4" /> Guardar</>}
          </button>
        </div>
      </div>

      {/* Row 1: Toggle + Config */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">

        {/* Toggle */}
        <div className={cn(card, "flex flex-col justify-between gap-4")}>
          <div className="flex items-center gap-3">
            <div className={cn("w-10 h-10 rounded-xl flex items-center justify-center shrink-0", dm ? "bg-indigo-500/15 text-indigo-400" : "bg-indigo-50 text-indigo-600")}>
              <Zap className="w-5 h-5" />
            </div>
            <div>
              <p className={cn("font-semibold text-sm", dm ? "text-white" : "text-slate-900")}>Activar automatización</p>
              <p className={cn("text-xs mt-0.5", dm ? "text-slate-400" : "text-slate-500")}>
                Se envía el mensaje cada 6h a leads dormidos.
              </p>
            </div>
          </div>
          <button
            onClick={() => setConfig(c => ({ ...c, enabled: !c.enabled }))}
            className="self-end transition-transform hover:scale-105"
          >
            {config.enabled
              ? <ToggleRight className="w-10 h-10 text-indigo-500" />
              : <ToggleLeft className={cn("w-10 h-10", dm ? "text-slate-600" : "text-slate-300")} />
            }
          </button>
        </div>

        {/* Config */}
        <div className={cn(card, "lg:col-span-2 space-y-4")}>
          <h2 className={cn("font-semibold text-sm", dm ? "text-white" : "text-slate-900")}>Configuración</h2>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-5">
            {/* Días */}
            <div>
              <label className={cn("text-xs font-medium mb-2 flex items-center gap-1.5", dm ? "text-slate-300" : "text-slate-700")}>
                <Clock className="w-3.5 h-3.5" /> Días sin actividad
              </label>
              <div className="flex items-center gap-3">
                <input
                  type="range" min="1" max="30"
                  value={config.inactive_days}
                  onChange={e => setConfig(c => ({ ...c, inactive_days: parseInt(e.target.value) }))}
                  className="flex-1 accent-indigo-500"
                />
                <span className={cn("text-sm font-bold w-12 text-center px-2 py-1 rounded-lg shrink-0", dm ? "bg-indigo-500/20 text-indigo-300" : "bg-indigo-50 text-indigo-700")}>
                  {config.inactive_days}d
                </span>
              </div>
              <p className={cn("text-xs mt-1.5", dm ? "text-slate-500" : "text-slate-400")}>
                1 mensaje cada 24h por lead dormido.
              </p>
            </div>

            {/* Canal */}
            <div>
              <label className={cn("text-xs font-medium mb-2 flex items-center gap-1.5", dm ? "text-slate-300" : "text-slate-700")}>
                <Send className="w-3.5 h-3.5" /> Canal de envío
              </label>
              <div className="flex flex-col gap-2">
                {[
                  { id: "whatsapp", label: "WhatsApp", icon: "💬", desc: "Requiere número configurado" },
                  { id: "notification", label: "Notificación interna", icon: "🔔", desc: "Solo aviso en el panel" },
                ].map(opt => (
                  <button
                    key={opt.id}
                    onClick={() => setConfig(c => ({ ...c, send_via: opt.id }))}
                    className={cn(
                      "flex items-center gap-2.5 p-2.5 rounded-xl border text-left transition-all",
                      config.send_via === opt.id
                        ? dm ? "border-indigo-500/50 bg-indigo-500/10" : "border-indigo-500 bg-indigo-50"
                        : dm ? "border-slate-700 hover:border-slate-600" : "border-slate-200 hover:border-slate-300"
                    )}
                  >
                    <span className="text-base">{opt.icon}</span>
                    <div>
                      <p className={cn("text-xs font-semibold", dm ? "text-white" : "text-slate-900")}>{opt.label}</p>
                      <p className={cn("text-[10px]", dm ? "text-slate-500" : "text-slate-400")}>{opt.desc}</p>
                    </div>
                  </button>
                ))}
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* Row 2: Mensaje + Leads dormidos */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">

        {/* Mensaje */}
        <div className={card}>
          <div className="flex items-center justify-between mb-3">
            <h2 className={cn("font-semibold text-sm flex items-center gap-2", dm ? "text-white" : "text-slate-900")}>
              <MessageSquare className="w-4 h-4 text-indigo-500" /> Mensaje de reactivación
            </h2>
            <span className={cn("text-xs", dm ? "text-slate-500" : "text-slate-400")}>
              Variable: <code className={cn("px-1 py-0.5 rounded text-[11px]", dm ? "bg-slate-800" : "bg-slate-100")}>{"{nombre}"}</code>
            </span>
          </div>

          <div className="flex flex-wrap gap-1.5 mb-3">
            {TEMPLATES.map(t => (
              <button
                key={t.label}
                onClick={() => setConfig(c => ({ ...c, message_template: t.msg }))}
                className={cn(
                  "text-xs px-2.5 py-1 rounded-lg border transition-colors",
                  config.message_template === t.msg
                    ? dm ? "bg-indigo-500/20 border-indigo-500/40 text-indigo-300" : "bg-indigo-50 border-indigo-300 text-indigo-700"
                    : dm ? "border-slate-700 text-slate-400 hover:bg-slate-800" : "border-slate-200 text-slate-600 hover:bg-slate-50"
                )}
              >
                {t.label}
              </button>
            ))}
          </div>

          <textarea
            value={config.message_template}
            onChange={e => setConfig(c => ({ ...c, message_template: e.target.value }))}
            rows={4}
            placeholder="Escribe el mensaje de reactivación..."
            className={cn(
              "w-full text-sm rounded-xl border p-3 resize-none outline-none focus:ring-2 focus:ring-indigo-500 transition-all",
              dm ? "bg-slate-800 border-slate-700 text-white placeholder-slate-500" : "bg-white border-slate-200 text-slate-900 placeholder-slate-400"
            )}
          />

          <div className={cn("mt-3 rounded-xl p-3 border", dm ? "bg-slate-800/50 border-slate-700" : "bg-slate-50 border-slate-200")}>
            <p className={cn("text-[10px] font-semibold uppercase tracking-wide mb-1.5", dm ? "text-slate-500" : "text-slate-400")}>
              Vista previa — "Juan Pérez"
            </p>
            <div className={cn("inline-block max-w-xs text-sm rounded-2xl rounded-tl-sm px-3 py-2", dm ? "bg-slate-700 text-white" : "bg-white border border-slate-200 text-slate-800")}>
              {preview}
            </div>
          </div>
        </div>

        {/* Leads dormidos */}
        <div className={card}>
          <div className="flex items-center justify-between mb-4">
            <div className="flex items-center gap-2">
              <AlertTriangle className={cn("w-4 h-4", dm ? "text-amber-400" : "text-amber-600")} />
              <h2 className={cn("font-semibold text-sm", dm ? "text-white" : "text-slate-900")}>
                Leads que recibirían el mensaje
              </h2>
            </div>
            <span className={cn("text-xs font-bold px-2 py-0.5 rounded-full", dm ? "bg-amber-500/15 text-amber-400" : "bg-amber-50 text-amber-700")}>
              {dormantLeads.length} leads
            </span>
          </div>

          {dormantLeads.length === 0 ? (
            <div className="flex items-center gap-3 py-6">
              <CheckCircle2 className={cn("w-5 h-5 shrink-0", dm ? "text-emerald-400" : "text-emerald-500")} />
              <p className={cn("text-sm", dm ? "text-slate-400" : "text-slate-500")}>
                No hay leads dormidos con {config.inactive_days}+ días de inactividad.
              </p>
            </div>
          ) : (
            <div className="space-y-2 max-h-64 overflow-y-auto pr-1">
              {dormantLeads.map(l => (
                <div key={l.id} className={cn("flex items-center gap-3 px-3 py-2 rounded-lg", dm ? "bg-slate-800" : "bg-slate-50")}>
                  <div className={cn("w-7 h-7 rounded-full flex items-center justify-center text-xs font-bold shrink-0", dm ? "bg-amber-500/20 text-amber-300" : "bg-amber-100 text-amber-700")}>
                    {(l.name || "?")[0].toUpperCase()}
                  </div>
                  <div className="flex-1 min-w-0">
                    <p className={cn("text-xs font-medium truncate", dm ? "text-white" : "text-slate-900")}>{l.name}</p>
                    <p className={cn("text-[10px]", dm ? "text-slate-500" : "text-slate-400")}>{l.status}</p>
                  </div>
                  <span className={cn("text-xs font-semibold shrink-0", dm ? "text-amber-400" : "text-amber-700")}>
                    {l.days_inactive}d
                  </span>
                  {l.phone_number ? (
                    <span className="text-[10px] text-emerald-500">💬</span>
                  ) : (
                    <span className={cn("text-[10px]", dm ? "text-slate-600" : "text-slate-400")} title="Sin número">📵</span>
                  )}
                </div>
              ))}
            </div>
          )}

          {config.send_via === "whatsapp" && dormantLeads.some(l => !l.phone_number) && (
            <div className={cn("flex items-start gap-2 mt-3 px-3 py-2.5 rounded-lg border", dm ? "bg-amber-500/10 border-amber-500/20" : "bg-amber-50 border-amber-200")}>
              <Info className={cn("w-3.5 h-3.5 shrink-0 mt-0.5", dm ? "text-amber-400" : "text-amber-600")} />
              <p className={cn("text-xs", dm ? "text-amber-300" : "text-amber-700")}>
                Algunos leads (📵) no tienen número — no recibirán el mensaje por WhatsApp.
              </p>
            </div>
          )}
        </div>
      </div>


    </div>
  );
}
