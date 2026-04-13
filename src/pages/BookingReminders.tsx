import { useState, useEffect } from "react";
import {
  CalendarClock, Save, ToggleLeft, ToggleRight,
  RefreshCw, CheckCircle2, Clock, MessageSquare, Info, Phone,
} from "lucide-react";
import { api } from "@/lib/api";
import { cn } from "@/lib/utils";

const TEMPLATES_24H = [
  { label: "Recordatorio amigable", msg: "Hola {nombre} 👋 Te recordamos que mañana tienes tu reserva: *{evento}*. ¡Te esperamos!" },
  { label: "Formal", msg: "Hola {nombre}, te confirmamos tu reserva de *{evento}* programada para mañana ({fecha}). Cualquier consulta, escríbenos." },
  { label: "Casual", msg: "¡Hola {nombre}! 🗓️ Mañana es tu día — te esperamos para *{evento}*. ¡Nos vemos!" },
];

const TEMPLATES_2H = [
  { label: "Recordatorio directo", msg: "Hola {nombre} ⏰ En 2 horas tienes tu reserva: *{evento}*. ¡Ya falta poco!" },
  { label: "Cálido", msg: "¡Hola {nombre}! 🙌 Tu cita de *{evento}* es en 2 horas. Te esperamos con todo listo." },
  { label: "Puntual", msg: "Recordatorio: {nombre}, en 2 horas comienza *{evento}* ({fecha}). ¡No llegues tarde! 😄" },
];

function formatDatetime(iso: string) {
  try {
    return new Date(iso).toLocaleString("es-ES", {
      weekday: "short", day: "numeric", month: "short",
      hour: "2-digit", minute: "2-digit",
    });
  } catch { return iso; }
}

export default function BookingReminders() {
  const [dm, setDm] = useState(() => localStorage.getItem("theme") === "dark");
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [saved, setSaved] = useState(false);
  const [upcomingBookings, setUpcomingBookings] = useState<any[]>([]);

  const [config, setConfig] = useState({
    enabled: true,
    send_24h: true,
    send_2h: true,
    message_24h: "",
    message_2h: "",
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
        const [cfg, bookings] = await Promise.all([
          api.getBookingReminderSettings(),
          api.getUpcomingBookings(),
        ]);
        setConfig(cfg);
        setUpcomingBookings(bookings);
      } catch (e) { console.error(e); }
      finally { setLoading(false); }
    };
    load();
  }, []);

  const handleSave = async () => {
    setSaving(true);
    try {
      await api.updateBookingReminderSettings(config);
      setSaved(true);
      setTimeout(() => setSaved(false), 3000);
    } catch (e) { console.error(e); }
    finally { setSaving(false); }
  };

  const preview24 = (config.message_24h.trim() || TEMPLATES_24H[0].msg)
    .replace(/\{nombre\}/gi, "Juan Pérez")
    .replace(/\{evento\}/gi, "Reserva cumpleaños")
    .replace(/\{fecha\}/gi, "mañana a las 11:00");

  const preview2 = (config.message_2h.trim() || TEMPLATES_2H[0].msg)
    .replace(/\{nombre\}/gi, "Juan Pérez")
    .replace(/\{evento\}/gi, "Reserva cumpleaños")
    .replace(/\{fecha\}/gi, "hoy a las 11:00");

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
            Recordatorios de Reserva
          </h1>
          <p className={cn("text-sm mt-1", dm ? "text-slate-400" : "text-slate-500")}>
            El agente envía automáticamente un WhatsApp al lead antes de su reserva.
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
            {config.enabled ? "Activo" : "Inactivo"}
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

      {/* Row 1: Toggle + Cuándo enviar */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">

        {/* Toggle */}
        <div className={cn(card, "flex flex-col justify-between gap-4")}>
          <div className="flex items-center gap-3">
            <div className={cn("w-10 h-10 rounded-xl flex items-center justify-center shrink-0", dm ? "bg-indigo-500/15 text-indigo-400" : "bg-indigo-50 text-indigo-600")}>
              <CalendarClock className="w-5 h-5" />
            </div>
            <div>
              <p className={cn("font-semibold text-sm", dm ? "text-white" : "text-slate-900")}>Activar recordatorios</p>
              <p className={cn("text-xs mt-0.5", dm ? "text-slate-400" : "text-slate-500")}>
                Enviados por WhatsApp. Requiere número configurado.
              </p>
            </div>
          </div>
          <button onClick={() => setConfig(c => ({ ...c, enabled: !c.enabled }))} className="self-end transition-transform hover:scale-105">
            {config.enabled
              ? <ToggleRight className="w-10 h-10 text-indigo-500" />
              : <ToggleLeft className={cn("w-10 h-10", dm ? "text-slate-600" : "text-slate-300")} />}
          </button>
        </div>

        {/* Cuándo enviar */}
        <div className={cn(card, "lg:col-span-2")}>
          <h2 className={cn("font-semibold text-sm mb-3 flex items-center gap-2", dm ? "text-white" : "text-slate-900")}>
            <Clock className="w-4 h-4 text-indigo-500" /> ¿Cuándo enviar?
          </h2>
          <div className="grid grid-cols-2 gap-3">
            {[
              { key: "send_24h" as const, label: "24 horas antes", desc: "Aviso del día anterior", icon: "🌅" },
              { key: "send_2h"  as const, label: "2 horas antes",  desc: "Aviso de último momento", icon: "⏰" },
            ].map(opt => (
              <button
                key={opt.key}
                onClick={() => setConfig(c => ({ ...c, [opt.key]: !c[opt.key] }))}
                className={cn(
                  "p-4 rounded-xl border text-left transition-all",
                  config[opt.key]
                    ? dm ? "border-indigo-500/50 bg-indigo-500/10" : "border-indigo-500 bg-indigo-50"
                    : dm ? "border-slate-700 hover:border-slate-600 opacity-60" : "border-slate-200 hover:border-slate-300 opacity-60"
                )}
              >
                <div className="text-xl mb-1">{opt.icon}</div>
                <p className={cn("text-sm font-semibold", dm ? "text-white" : "text-slate-900")}>{opt.label}</p>
                <p className={cn("text-xs mt-0.5", dm ? "text-slate-400" : "text-slate-500")}>{opt.desc}</p>
                <div className={cn("mt-2 text-xs font-medium", config[opt.key] ? "text-indigo-500" : dm ? "text-slate-600" : "text-slate-400")}>
                  {config[opt.key] ? "✓ Activo" : "Desactivado"}
                </div>
              </button>
            ))}
          </div>
        </div>
      </div>

      {/* Row 2: Mensajes lado a lado */}
      {(config.send_24h || config.send_2h) && (
        <div className={cn("grid gap-4", config.send_24h && config.send_2h ? "grid-cols-1 lg:grid-cols-2" : "grid-cols-1")}>

          {/* Mensaje 24h */}
          {config.send_24h && (
            <div className={card}>
              <div className="flex items-center justify-between mb-3">
                <h2 className={cn("font-semibold text-sm flex items-center gap-2", dm ? "text-white" : "text-slate-900")}>
                  <MessageSquare className="w-4 h-4 text-indigo-500" /> Mensaje — 24h antes
                </h2>
                <span className={cn("text-[10px]", dm ? "text-slate-500" : "text-slate-400")}>
                  <code className={cn("px-1 rounded", dm ? "bg-slate-800" : "bg-slate-100")}>{"{nombre}"}</code>{" "}
                  <code className={cn("px-1 rounded", dm ? "bg-slate-800" : "bg-slate-100")}>{"{evento}"}</code>{" "}
                  <code className={cn("px-1 rounded", dm ? "bg-slate-800" : "bg-slate-100")}>{"{fecha}"}</code>
                </span>
              </div>

              <div className="flex flex-wrap gap-1.5 mb-3">
                {TEMPLATES_24H.map(t => (
                  <button
                    key={t.label}
                    onClick={() => setConfig(c => ({ ...c, message_24h: t.msg }))}
                    className={cn(
                      "text-xs px-2.5 py-1 rounded-lg border transition-colors",
                      config.message_24h === t.msg
                        ? dm ? "bg-indigo-500/20 border-indigo-500/40 text-indigo-300" : "bg-indigo-50 border-indigo-300 text-indigo-700"
                        : dm ? "border-slate-700 text-slate-400 hover:bg-slate-800" : "border-slate-200 text-slate-600 hover:bg-slate-50"
                    )}
                  >{t.label}</button>
                ))}
              </div>

              <textarea
                value={config.message_24h}
                onChange={e => setConfig(c => ({ ...c, message_24h: e.target.value }))}
                rows={3}
                placeholder="Deja vacío para que la IA genere el mensaje..."
                className={cn(
                  "w-full text-sm rounded-xl border p-3 resize-none outline-none focus:ring-2 focus:ring-indigo-500 transition-all",
                  dm ? "bg-slate-800 border-slate-700 text-white placeholder-slate-500" : "bg-white border-slate-200 text-slate-900 placeholder-slate-400"
                )}
              />

              <div className={cn("mt-3 rounded-xl p-3 border", dm ? "bg-slate-800/50 border-slate-700" : "bg-slate-50 border-slate-200")}>
                <p className={cn("text-[10px] font-semibold uppercase tracking-wide mb-1.5", dm ? "text-slate-500" : "text-slate-400")}>Vista previa</p>
                <div className={cn("inline-block max-w-xs text-sm rounded-2xl rounded-tl-sm px-3 py-2", dm ? "bg-slate-700 text-white" : "bg-white border border-slate-200 text-slate-800")}>
                  {preview24}
                </div>
              </div>
            </div>
          )}

          {/* Mensaje 2h */}
          {config.send_2h && (
            <div className={card}>
              <div className="flex items-center justify-between mb-3">
                <h2 className={cn("font-semibold text-sm flex items-center gap-2", dm ? "text-white" : "text-slate-900")}>
                  <MessageSquare className="w-4 h-4 text-amber-500" /> Mensaje — 2h antes
                </h2>
                <span className={cn("text-[10px]", dm ? "text-slate-500" : "text-slate-400")}>
                  <code className={cn("px-1 rounded", dm ? "bg-slate-800" : "bg-slate-100")}>{"{nombre}"}</code>{" "}
                  <code className={cn("px-1 rounded", dm ? "bg-slate-800" : "bg-slate-100")}>{"{evento}"}</code>{" "}
                  <code className={cn("px-1 rounded", dm ? "bg-slate-800" : "bg-slate-100")}>{"{fecha}"}</code>
                </span>
              </div>

              <div className="flex flex-wrap gap-1.5 mb-3">
                {TEMPLATES_2H.map(t => (
                  <button
                    key={t.label}
                    onClick={() => setConfig(c => ({ ...c, message_2h: t.msg }))}
                    className={cn(
                      "text-xs px-2.5 py-1 rounded-lg border transition-colors",
                      config.message_2h === t.msg
                        ? dm ? "bg-amber-500/20 border-amber-500/40 text-amber-300" : "bg-amber-50 border-amber-300 text-amber-700"
                        : dm ? "border-slate-700 text-slate-400 hover:bg-slate-800" : "border-slate-200 text-slate-600 hover:bg-slate-50"
                    )}
                  >{t.label}</button>
                ))}
              </div>

              <textarea
                value={config.message_2h}
                onChange={e => setConfig(c => ({ ...c, message_2h: e.target.value }))}
                rows={3}
                placeholder="Deja vacío para que la IA genere el mensaje..."
                className={cn(
                  "w-full text-sm rounded-xl border p-3 resize-none outline-none focus:ring-2 focus:ring-amber-500 transition-all",
                  dm ? "bg-slate-800 border-slate-700 text-white placeholder-slate-500" : "bg-white border-slate-200 text-slate-900 placeholder-slate-400"
                )}
              />

              <div className={cn("mt-3 rounded-xl p-3 border", dm ? "bg-slate-800/50 border-slate-700" : "bg-slate-50 border-slate-200")}>
                <p className={cn("text-[10px] font-semibold uppercase tracking-wide mb-1.5", dm ? "text-slate-500" : "text-slate-400")}>Vista previa</p>
                <div className={cn("inline-block max-w-xs text-sm rounded-2xl rounded-tl-sm px-3 py-2", dm ? "bg-slate-700 text-white" : "bg-white border border-slate-200 text-slate-800")}>
                  {preview2}
                </div>
              </div>
            </div>
          )}
        </div>
      )}

      {/* Row 3: Próximas reservas */}
      <div className={card}>
        <div className="flex items-center justify-between mb-4">
          <div className="flex items-center gap-2">
            <CalendarClock className={cn("w-4 h-4", dm ? "text-indigo-400" : "text-indigo-600")} />
            <h2 className={cn("font-semibold text-sm", dm ? "text-white" : "text-slate-900")}>
              Reservas próximas (48h)
            </h2>
          </div>
          <span className={cn("text-xs font-bold px-2 py-0.5 rounded-full", dm ? "bg-indigo-500/15 text-indigo-400" : "bg-indigo-50 text-indigo-700")}>
            {upcomingBookings.length} reservas
          </span>
        </div>

        {upcomingBookings.length === 0 ? (
          <div className="flex items-center gap-3 py-3">
            <CheckCircle2 className={cn("w-5 h-5 shrink-0", dm ? "text-emerald-400" : "text-emerald-500")} />
            <p className={cn("text-sm", dm ? "text-slate-400" : "text-slate-500")}>
              No hay reservas en las próximas 48 horas.
            </p>
          </div>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2">
            {upcomingBookings.map(b => (
              <div key={b.id} className={cn("flex items-center gap-3 px-3 py-2.5 rounded-lg", dm ? "bg-slate-800" : "bg-slate-50")}>
                <div className={cn("w-8 h-8 rounded-full flex items-center justify-center text-xs font-bold shrink-0", dm ? "bg-indigo-500/20 text-indigo-300" : "bg-indigo-100 text-indigo-700")}>
                  {(b.lead_name || "?")[0].toUpperCase()}
                </div>
                <div className="flex-1 min-w-0">
                  <p className={cn("text-xs font-medium truncate", dm ? "text-white" : "text-slate-900")}>{b.lead_name}</p>
                  <p className={cn("text-[10px] truncate", dm ? "text-slate-400" : "text-slate-500")}>{b.title}</p>
                  <p className={cn("text-[10px] font-medium", dm ? "text-indigo-300" : "text-indigo-600")}>
                    {formatDatetime(b.start_datetime)}
                  </p>
                </div>
                {b.lead_phone ? (
                  <Phone className="w-3.5 h-3.5 text-emerald-500 shrink-0" />
                ) : (
                  <span className={cn("text-[10px]", dm ? "text-slate-600" : "text-slate-400")} title="Sin número">📵</span>
                )}
              </div>
            ))}
          </div>
        )}

        {upcomingBookings.some(b => !b.lead_phone) && (
          <div className={cn("flex items-start gap-2 mt-3 px-3 py-2.5 rounded-lg border", dm ? "bg-amber-500/10 border-amber-500/20" : "bg-amber-50 border-amber-200")}>
            <Info className={cn("w-3.5 h-3.5 shrink-0 mt-0.5", dm ? "text-amber-400" : "text-amber-600")} />
            <p className={cn("text-xs", dm ? "text-amber-300" : "text-amber-700")}>
              Algunos leads no tienen número (📵) — no recibirán el recordatorio por WhatsApp.
            </p>
          </div>
        )}
      </div>


    </div>
  );
}
