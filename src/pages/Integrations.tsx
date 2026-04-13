import { useState, useEffect } from "react";
import { RefreshCw, Mail, Calendar, Check, Plug } from "lucide-react";
import { api } from "@/lib/api";
import { cn } from "@/lib/utils";

export default function Integrations() {
  const [dm, setDm] = useState(() => localStorage.getItem("theme") === "dark");

  // Gmail
  const [gmailStatus, setGmailStatus] = useState<{ connected: boolean; email?: string } | null>(null);
  const [gmailLoading, setGmailLoading] = useState(false);
  const [gmailMsg, setGmailMsg] = useState<{ ok: boolean; text: string } | null>(null);

  // Google Calendar
  const [calendarStatus, setCalendarStatus] = useState<{ connected: boolean; calendarId?: string } | null>(null);
  const [calendarLoading, setCalendarLoading] = useState(false);
  const [calendarMsg, setCalendarMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [syncing, setSyncing] = useState(false);

  useEffect(() => {
    const sync = () => setDm(localStorage.getItem("theme") === "dark");
    window.addEventListener("storage", sync);
    const obs = new MutationObserver(sync);
    obs.observe(document.documentElement, { attributes: true, attributeFilter: ["class"] });
    return () => { window.removeEventListener("storage", sync); obs.disconnect(); };
  }, []);

  useEffect(() => {
    api.getGmailStatus().then(setGmailStatus).catch(() => {});
    api.getGoogleCalendarStatus().then(setCalendarStatus).catch(() => {});

    // Handle OAuth redirects
    const params = new URLSearchParams(window.location.search);
    if (params.get("gmail_connected")) {
      setGmailMsg({ ok: true, text: "Gmail conectado correctamente." });
      api.getGmailStatus().then(setGmailStatus).catch(() => {});
      window.history.replaceState({}, "", "/integrations");
    }
    if (params.get("google_connected")) {
      setCalendarMsg({ ok: true, text: "Google Calendar conectado correctamente." });
      api.getGoogleCalendarStatus().then(setCalendarStatus).catch(() => {});
      window.history.replaceState({}, "", "/integrations");
    }
    if (params.get("calendar_error")) {
      setCalendarMsg({ ok: false, text: "Error al conectar: " + decodeURIComponent(params.get("calendar_error")!) });
      window.history.replaceState({}, "", "/integrations");
    }
  }, []);

  const showGmailMsg = (ok: boolean, text: string) => {
    setGmailMsg({ ok, text });
    setTimeout(() => setGmailMsg(null), 4000);
  };

  const showCalendarMsg = (ok: boolean, text: string) => {
    setCalendarMsg({ ok, text });
    setTimeout(() => setCalendarMsg(null), 4000);
  };

  const handleConnectGmail = async () => {
    setGmailLoading(true);
    try {
      const { authUrl } = await api.getGmailAuthUrl();
      window.location.href = authUrl;
    } catch (e: any) {
      showGmailMsg(false, e.message);
      setGmailLoading(false);
    }
  };

  const handleDisconnectGmail = async () => {
    setGmailLoading(true);
    try {
      await api.disconnectGmail();
      setGmailStatus({ connected: false });
      showGmailMsg(true, "Gmail desconectado.");
    } catch (e: any) {
      showGmailMsg(false, e.message);
    } finally {
      setGmailLoading(false);
    }
  };

  const handleConnectCalendar = async () => {
    setCalendarLoading(true);
    try {
      const { authUrl } = await api.getGoogleAuthUrl();
      window.location.href = authUrl;
    } catch (e: any) {
      showCalendarMsg(false, e.message);
      setCalendarLoading(false);
    }
  };

  const handleSyncCalendar = async () => {
    setSyncing(true);
    try {
      const result = await api.syncGoogleCalendar();
      showCalendarMsg(true, result.message);
      api.getGoogleCalendarStatus().then(setCalendarStatus).catch(() => {});
    } catch (e: any) {
      showCalendarMsg(false, e.message);
    } finally {
      setSyncing(false);
    }
  };

  const handleDisconnectCalendar = async () => {
    if (!confirm("¿Desconectar Google Calendar? Los eventos importados quedarán en Sellia.")) return;
    setCalendarLoading(true);
    try {
      await api.disconnectGoogleCalendar();
      setCalendarStatus({ connected: false });
      showCalendarMsg(true, "Google Calendar desconectado.");
    } catch (e: any) {
      showCalendarMsg(false, e.message);
    } finally {
      setCalendarLoading(false);
    }
  };

  const card = cn(
    "rounded-xl border p-5",
    dm ? "bg-slate-900 border-slate-800" : "bg-white border-slate-200"
  );

  const GoogleLogo = () => (
    <svg className="w-4 h-4" viewBox="0 0 24 24">
      <path d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z" fill="#4285F4" />
      <path d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z" fill="#34A853" />
      <path d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.07H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.93l3.66-2.84z" fill="#FBBC05" />
      <path d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.84c.87-2.6 3.3-4.53 6.16-4.53z" fill="#EA4335" />
    </svg>
  );

  return (
    <div className="space-y-6 w-full">

      {/* Header */}
      <div>
        <div className="flex items-center gap-3 mb-1">
          <div className={cn("w-9 h-9 rounded-xl flex items-center justify-center", dm ? "bg-indigo-500/15" : "bg-indigo-50")}>
            <Plug className="w-4 h-4 text-indigo-500" />
          </div>
          <h1 className={cn("text-xl font-bold", dm ? "text-white" : "text-slate-900")}>Integraciones</h1>
        </div>
        <p className={cn("text-sm ml-12", dm ? "text-slate-400" : "text-slate-500")}>
          Conecta tu cuenta de Google para envío de correos y sincronización de calendario.
        </p>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">

        {/* Gmail */}
        <div className={card}>
          <div className="flex items-start gap-3 mb-4">
            <div className={cn("w-10 h-10 rounded-xl flex items-center justify-center shrink-0", dm ? "bg-rose-500/10" : "bg-rose-50")}>
              <Mail className="w-5 h-5 text-rose-500" />
            </div>
            <div>
              <p className={cn("font-semibold text-sm", dm ? "text-white" : "text-slate-900")}>Gmail — Envío de correos</p>
              <p className={cn("text-xs mt-0.5", dm ? "text-slate-400" : "text-slate-500")}>
                Conecta tu cuenta de Gmail para que Sellia envíe confirmaciones de citas, ventas y recordatorios directamente desde tu correo empresarial.
              </p>
            </div>
          </div>

          {gmailStatus === null ? (
            <div className="flex items-center gap-2 py-2">
              <RefreshCw className={cn("w-4 h-4 animate-spin", dm ? "text-slate-500" : "text-slate-400")} />
              <span className={cn("text-xs", dm ? "text-slate-500" : "text-slate-400")}>Cargando estado...</span>
            </div>
          ) : gmailStatus.connected ? (
            <div className="space-y-3">
              <div className="flex items-center justify-between gap-3 flex-wrap">
                <div className="flex items-center gap-2">
                  <div className="w-2 h-2 rounded-full bg-emerald-500" />
                  <span className={cn("text-sm font-medium", dm ? "text-emerald-300" : "text-emerald-700")}>
                    Conectado: {gmailStatus.email}
                  </span>
                </div>
                <button
                  disabled={gmailLoading}
                  onClick={handleDisconnectGmail}
                  className="px-3 py-1.5 text-xs rounded-lg border border-rose-300 text-rose-600 hover:bg-rose-50 transition-colors disabled:opacity-50"
                >
                  Desconectar
                </button>
              </div>
            </div>
          ) : (
            <button
              disabled={gmailLoading}
              onClick={handleConnectGmail}
              className={cn(
                "flex items-center gap-2 px-4 py-2 rounded-lg text-sm font-medium transition-colors shadow-sm disabled:opacity-50",
                dm ? "bg-slate-800 border border-slate-700 text-slate-200 hover:bg-slate-700" : "bg-white border border-slate-300 text-slate-700 hover:bg-slate-50"
              )}
            >
              {gmailLoading ? <RefreshCw className="w-4 h-4 animate-spin" /> : <GoogleLogo />}
              Conectar con Google
            </button>
          )}

          {gmailMsg && (
            <p className={cn("text-xs mt-3", gmailMsg.ok ? (dm ? "text-emerald-400" : "text-emerald-600") : (dm ? "text-red-400" : "text-red-600"))}>
              {gmailMsg.text}
            </p>
          )}
        </div>

        {/* Google Calendar */}
        <div className={card}>
          <div className="flex items-start gap-3 mb-4">
            <div className={cn("w-10 h-10 rounded-xl flex items-center justify-center shrink-0", dm ? "bg-sky-500/10" : "bg-sky-50")}>
              <Calendar className="w-5 h-5 text-sky-500" />
            </div>
            <div>
              <p className={cn("font-semibold text-sm", dm ? "text-white" : "text-slate-900")}>Google Calendar — Sincronización</p>
              <p className={cn("text-xs mt-0.5", dm ? "text-slate-400" : "text-slate-500")}>
                Sincroniza tus eventos de Google Calendar con Sellia. Los eventos se importan automáticamente y se mantienen actualizados.
              </p>
            </div>
          </div>

          {calendarStatus === null ? (
            <div className="flex items-center gap-2 py-2">
              <RefreshCw className={cn("w-4 h-4 animate-spin", dm ? "text-slate-500" : "text-slate-400")} />
              <span className={cn("text-xs", dm ? "text-slate-500" : "text-slate-400")}>Cargando estado...</span>
            </div>
          ) : calendarStatus.connected ? (
            <div className="space-y-3">
              <div className="flex items-center gap-2">
                <span className="flex items-center gap-1.5 text-xs text-emerald-500 font-medium px-3 py-1.5 rounded-lg bg-emerald-500/10 border border-emerald-500/20">
                  <Check className="w-3.5 h-3.5" />
                  Google Calendar conectado
                </span>
              </div>
              <div className="flex items-center gap-2 flex-wrap">
                <button
                  onClick={handleSyncCalendar}
                  disabled={syncing}
                  className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium bg-sky-500/10 text-sky-500 border border-sky-500/20 hover:bg-sky-500/20 transition-colors disabled:opacity-50"
                >
                  {syncing ? <RefreshCw className="w-3.5 h-3.5 animate-spin" /> : <RefreshCw className="w-3.5 h-3.5" />}
                  Sincronizar ahora
                </button>
                <button
                  disabled={calendarLoading}
                  onClick={handleDisconnectCalendar}
                  className="px-3 py-1.5 text-xs rounded-lg border border-rose-300 text-rose-600 hover:bg-rose-50 transition-colors disabled:opacity-50"
                >
                  Desconectar
                </button>
              </div>
            </div>
          ) : (
            <button
              disabled={calendarLoading}
              onClick={handleConnectCalendar}
              className={cn(
                "flex items-center gap-2 px-4 py-2 rounded-lg text-sm font-medium transition-colors shadow-sm disabled:opacity-50",
                dm ? "bg-slate-800 border border-slate-700 text-slate-200 hover:bg-slate-700" : "bg-white border border-slate-300 text-slate-700 hover:bg-slate-50"
              )}
            >
              {calendarLoading ? <RefreshCw className="w-4 h-4 animate-spin" /> : <GoogleLogo />}
              Conectar Google Calendar
            </button>
          )}

          {calendarMsg && (
            <p className={cn("text-xs mt-3", calendarMsg.ok ? (dm ? "text-emerald-400" : "text-emerald-600") : (dm ? "text-red-400" : "text-red-600"))}>
              {calendarMsg.text}
            </p>
          )}
        </div>

      </div>
    </div>
  );
}
