import { useState, useEffect, useRef } from "react";
import {
  User, Shield, CreditCard, Bell, Globe, Key, Users, Plus, CheckCircle2,
  AlertTriangle, X, Eye, EyeOff, Save, Trash2, Copy, RefreshCw, Zap,
  Edit2, Search, ToggleLeft, ToggleRight, Upload, Mail, RotateCcw, Send,
  UserPlus, Lock, ChevronDown, MessageSquare, List, GripVertical, ChevronUp,
  Bot, Clock, Target, ShieldAlert, TrendingUp, ArrowUpCircle
} from "lucide-react";
import { cn } from "@/lib/utils";
import { useAuth } from "@/lib/AuthContext";
import { api } from "@/lib/api";

// ─── helpers ──────────────────────────────────────────────────────────────────

function Toast({ msg, ok, dm }: { msg: string; ok: boolean; dm: boolean }) {
  return (
    <div className={cn(
      "fixed bottom-6 right-6 z-50 px-5 py-3 rounded-xl shadow-2xl border text-sm font-medium flex items-center gap-3",
      ok
        ? dm ? "bg-emerald-900 border-emerald-700 text-emerald-200" : "bg-emerald-50 border-emerald-200 text-emerald-700"
        : dm ? "bg-rose-900 border-rose-700 text-rose-200" : "bg-rose-50 border-rose-200 text-rose-700"
    )}>
      {ok ? <CheckCircle2 className="w-4 h-4 shrink-0" /> : <AlertTriangle className="w-4 h-4 shrink-0" />}
      {msg}
    </div>
  );
}

function SectionTitle({ title, subtitle, dm }: { title: string; subtitle?: string; dm: boolean }) {
  return (
    <div className="mb-6">
      <h2 className={cn("text-xl font-semibold", dm ? "text-white" : "text-slate-900")}>{title}</h2>
      {subtitle && <p className={cn("text-sm mt-1", dm ? "text-slate-400" : "text-slate-500")}>{subtitle}</p>}
    </div>
  );
}

// ─── Main component ───────────────────────────────────────────────────────────

export default function Settings() {
  const { user, updateUser } = useAuth();
  const [activeTab, setActiveTab] = useState("Perfil");
  const [darkMode, setDarkMode] = useState(false);
  const [toast, setToast] = useState<{ msg: string; ok: boolean } | null>(null);

  // Perfil
  const [profileName, setProfileName] = useState('');
  const [profileCompany, setProfileCompany] = useState('');
  const [profileTimezone, setProfileTimezone] = useState('');
  const [profileSaving, setProfileSaving] = useState(false);
  const [avatar, setAvatar] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  // Seguridad
  const [currentPwd, setCurrentPwd] = useState('');
  const [newPwd, setNewPwd] = useState('');
  const [confirmPwd, setConfirmPwd] = useState('');
  const [showCurrent, setShowCurrent] = useState(false);
  const [showNew, setShowNew] = useState(false);
  const [pwdSaving, setPwdSaving] = useState(false);

  // Equipo
  const [teamMembers, setTeamMembers] = useState<any[]>([]);
  const [teamLoading, setTeamLoading] = useState(true);
  const [showInviteModal, setShowInviteModal] = useState(false);
  const [inviteName, setInviteName] = useState('');
  const [inviteEmail, setInviteEmail] = useState('');
  const [inviteRole, setInviteRole] = useState('Ventas');
  const [inviteSaving, setInviteSaving] = useState(false);
  const [editingMember, setEditingMember] = useState<any | null>(null);
  const [editRole, setEditRole] = useState('');
  const [editStatus, setEditStatus] = useState('');
  const [editSaving, setEditSaving] = useState(false);
  const [teamSearch, setTeamSearch] = useState('');

  // Notificaciones
  const [notifPrefs, setNotifPrefs] = useState({ newLeadsEmail: true, dailySummary: true, billingAlerts: true, pushNotifications: false, bookingEmail: true, saleEmail: true, humanEmail: true, paymentEmail: true, notifyEmail: '', newLeadNotifyEmail: '', bookingNotifyEmail: '', saleNotifyEmail: '', humanNotifyEmail: '', paymentNotifyEmail: '' });
  const [tplTestLoading, setTplTestLoading] = useState(false);
  const [tplTestResult, setTplTestResult] = useState<{ ok: boolean; msg: string } | null>(null);
  const [notifSaving, setNotifSaving] = useState(false);



  // Dormant alerts
  const [dormantEnabled, setDormantEnabled] = useState(true);
  const [dormantDays, setDormantDays] = useState(3);
  const [dormantSaving, setDormantSaving] = useState(false);

  // Weekly summary
  const [weeklySummaryEnabled, setWeeklySummaryEnabled] = useState(true);
  const [weeklySummaryEmail, setWeeklySummaryEmail] = useState('');
  const [weeklySendingNow, setWeeklySendingNow] = useState(false);


  // API Keys
  const [apiKeys, setApiKeys] = useState<any[]>([]);
  const [newKeyName, setNewKeyName] = useState('');
  const [newKeyCreated, setNewKeyCreated] = useState<{ key: string; name: string } | null>(null);
  const [keySaving, setKeySaving] = useState(false);

  // Business Users (sub-usuarios del negocio)
  const [businessUsers, setBusinessUsers] = useState<any[]>([]);
  const [buLoading, setBuLoading] = useState(false);
  const [showCreateUser, setShowCreateUser] = useState(false);
  const [editingUser, setEditingUser] = useState<any | null>(null);
  const [buForm, setBuForm] = useState({
    name: '', email: '', password: '', member_label: 'Vendedor',
    permissions: { dashboard: true, chats: true, calendar: true, reactivia: false, reminders: false, settings: false, edit_goals: false, show_stats: true, show_goals: true, show_lead_status: true, show_charts: true, show_insights: true, show_recent_leads: true }
  });
  const [buSaving, setBuSaving] = useState(false);
  const [buSearch, setBuSearch] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [copiedCreds, setCopiedCreds] = useState<{ name: string; email: string; password: string } | null>(null);

  // Activity log
  const [activityLogs, setActivityLogs] = useState<any[]>([]);

  // Interactive Menus
  const [interactiveMenus, setInteractiveMenus] = useState<any[]>([]);
  const [menusLoading, setMenusLoading] = useState(false);
  const [showMenuModal, setShowMenuModal] = useState(false);
  const [editingMenu, setEditingMenu] = useState<any | null>(null);
  const [menuSaving, setMenuSaving] = useState(false);
  const emptyMenuForm = {
    name: '', type: 'list' as 'list' | 'buttons',
    trigger_type: 'first_message', trigger_value: '',
    header_text: '', body_text: '', footer_text: '',
    button_label: 'Elige una opción',
    options: [{ id: 'op1', title: '', description: '' }],
    enabled: true,
  };
  const [menuForm, setMenuForm] = useState(emptyMenuForm);

  // Agente Sellia
  const [agentLoading, setAgentLoading] = useState(false);
  const [agentSaving, setAgentSaving] = useState(false);
  const [agentName, setAgentName] = useState('Agente Sellia');
  const [agentSystemPrompt, setAgentSystemPrompt] = useState('');
  const [agentContent, setAgentContent] = useState('');
  const [agentBusinessHours, setAgentBusinessHours] = useState('');
  const [agentFewShot, setAgentFewShot] = useState('');
  const [agentBusinessType, setAgentBusinessType] = useState('general');
  const [agentDelayMin, setAgentDelayMin] = useState(0);
  const [agentDelayMax, setAgentDelayMax] = useState(0);
  const [agentVirtualMeetings, setAgentVirtualMeetings] = useState(false);
  const [agentObjective, setAgentObjective] = useState('agendar');
  const [agentObjections, setAgentObjections] = useState('');
  const [agentRestrictions, setAgentRestrictions] = useState('');
  const [agentCrossSelling, setAgentCrossSelling] = useState('');
  const [agentUpselling, setAgentUpselling] = useState('');
  const [agentOpenaiKey, setAgentOpenaiKey] = useState('');
  const [agentShowKey, setAgentShowKey] = useState(false);

  // Email Templates
  type TplMap = Record<string, { subject: string; html_body: string }>;
  type VisualCfg = { accentColor: string; headerText: string; bodyText: string; ctaText: string; footerText: string };
  const defaultVisual: VisualCfg = { accentColor: '#4f46e5', headerText: '', bodyText: '', ctaText: '', footerText: '' };
  const [emailTemplates, setEmailTemplates] = useState<TplMap>({});
  const [activeTpl, setActiveTpl] = useState('sale_client');
  const [tplSubject, setTplSubject] = useState('');
  const [tplBody, setTplBody] = useState('');
  const [tplPreview, setTplPreview] = useState(false);
  const [tplSaving, setTplSaving] = useState(false);
  const [htmlMode, setHtmlMode] = useState(false);
  const [visualCfg, setVisualCfg] = useState<VisualCfg>(defaultVisual);
  const [focusedTplField, setFocusedTplField] = useState<keyof VisualCfg>('bodyText');
  const tplBodyRef = useRef<HTMLTextAreaElement>(null);


  // Dark mode sync
  useEffect(() => {
    const sync = () => {
      setDarkMode(localStorage.getItem("theme") === "dark" || document.documentElement.classList.contains("dark"));
    };
    sync();
    const obs = new MutationObserver(sync);
    obs.observe(document.documentElement, { attributes: true, attributeFilter: ["class"] });
    const iv = setInterval(sync, 300);
    return () => { obs.disconnect(); clearInterval(iv); };
  }, []);

  // Load initial data
  useEffect(() => {
    if (user) {
      setProfileName(user.name || '');
      setProfileCompany(user.company || '');
      setProfileTimezone((user as any).timezone || 'America/Santiago');
      setAvatar(user.avatar_url || null);
    }
    setTeamLoading(true);
    api.getTeam().then(setTeamMembers).catch(console.error).finally(() => setTeamLoading(false));
    api.getApiKeys().then(setApiKeys).catch(console.error);
    api.getNotificationPrefs().then(setNotifPrefs).catch(console.error);
    api.getActivityLogs().then((logs: any[]) =>
      setActivityLogs(logs.map(l => ({ ...l, user: l.actor || l.user })))
    ).catch(console.error);
    api.getDormantSettings().then(s => { setDormantEnabled(!!s.enabled); setDormantDays(s.inactive_days || 3); }).catch(console.error);
    // Load business sub-users and interactive menus (only for business owners)
    if (user?.role === 'Admin') {
      setBuLoading(true);
      api.getBusinessUsers().then(setBusinessUsers).catch(console.error).finally(() => setBuLoading(false));
      setMenusLoading(true);
      api.getInteractiveMenus().then(setInteractiveMenus).catch(console.error).finally(() => setMenusLoading(false));
    }
    api.getEmailTemplates().then(tpls => {
      setEmailTemplates(tpls);
      // Sync visual form for the default active tab (sale_client)
      const saved = tpls['sale_client'];
      setTplSubject(saved?.subject || '¡Gracias por tu compra, {{leadName}}!');
      if (saved?.html_body) {
        const m = saved.html_body.match(/<!-- SELLIA_VISUAL:(.+?) -->/);
        if (m) { try { setVisualCfg(JSON.parse(m[1])); setHtmlMode(false); } catch { setTplBody(saved.html_body); setHtmlMode(true); } }
        else { setTplBody(saved.html_body); setHtmlMode(true); setVisualCfg(defaultVisual); }
      }
    }).catch(console.error);
    api.getNotificationPrefs().then((p: any) => {
      if (p.weekly_summary !== undefined) setWeeklySummaryEnabled(!!p.weekly_summary);
      if (p.weekly_summary_email) setWeeklySummaryEmail(p.weekly_summary_email);
    }).catch(console.error);

  }, [user?.id]);

  // Load agent config when tab is activated
  useEffect(() => {
    if (activeTab !== 'Agente Sellia' || user?.role !== 'Admin') return;
    setAgentLoading(true);
    api.getKnowledge().then(kb => {
      setAgentName(kb.agentName || 'Agente Sellia');
      setAgentSystemPrompt(kb.systemPrompt || '');
      setAgentContent(kb.content || '');
      setAgentBusinessHours(kb.businessHours || '');
      setAgentFewShot(kb.fewShotExamples || '');
      setAgentBusinessType(kb.businessType || 'general');
      setAgentDelayMin(kb.responseDelayMin ?? 0);
      setAgentDelayMax(kb.responseDelayMax ?? 0);
      setAgentVirtualMeetings(!!kb.virtualMeetingsEnabled);
      setAgentObjective(kb.agentObjective || 'agendar');
      setAgentObjections(kb.agentObjections || '');
      setAgentRestrictions(kb.agentRestrictions || '');
      setAgentCrossSelling(kb.crossSellingStrategy || '');
      setAgentUpselling(kb.upsellingStrategy || '');
      setAgentOpenaiKey(kb.openaiApiKey || '');
    }).catch(console.error).finally(() => setAgentLoading(false));
  }, [activeTab, user?.id]);

  const handleSaveAgent = async () => {
    setAgentSaving(true);
    try {
      await api.updateKnowledge({
        content: agentContent,
        agentName,
        systemPrompt: agentSystemPrompt,
        businessHours: agentBusinessHours,
        fewShotExamples: agentFewShot,
        businessType: agentBusinessType,
        responseDelayMin: agentDelayMin,
        responseDelayMax: agentDelayMax,
        virtualMeetingsEnabled: agentVirtualMeetings,
        agentObjective,
        agentObjections,
        agentRestrictions,
        crossSellingStrategy: agentCrossSelling,
        upsellingStrategy: agentUpselling,
        openaiApiKey: agentOpenaiKey,
      });
      showMsg('Agente Sellia guardado correctamente.');
    } catch (e: any) {
      showMsg(e.message || 'Error al guardar', false);
    } finally {
      setAgentSaving(false);
    }
  };

  const showMsg = (msg: string, ok = true) => {
    setToast({ msg, ok });
    setTimeout(() => setToast(null), 3500);
  };

  const dm = darkMode;

  const inputCls = cn(
    "w-full px-3.5 py-2.5 border rounded-xl text-sm outline-none transition-all",
    dm ? "bg-white/5 border-white/10 text-white placeholder:text-slate-500 focus:border-indigo-500/70 focus:ring-2 focus:ring-indigo-500/20"
      : "bg-white border-slate-200 text-slate-900 focus:border-indigo-400 focus:ring-2 focus:ring-indigo-100 hover:border-slate-300"
  );

  const selectCls = cn(inputCls, "cursor-pointer");

  const tabs = [
    { name: "Perfil", icon: User },
    { name: "Seguridad", icon: Shield },
    ...(user?.role === 'Admin' ? [{ name: "Agente Sellia", icon: Bot }] : []),
    ...(user?.role === 'Admin' ? [{ name: "Usuarios", icon: Users }] : []),
    ...(user?.role === 'Admin' ? [{ name: "Notificaciones", icon: Bell }] : []),
    ...(user?.role === 'Admin' ? [{ name: "Plantillas Email", icon: Mail }] : []),
  ];

  // ─── Handlers ────────────────────────────────────────────────────────────────

  const handleSaveProfile = async () => {
    setProfileSaving(true);
    try {
      await api.updateProfile({ name: profileName, company: profileCompany, timezone: profileTimezone });
      updateUser({ name: profileName, company: profileCompany });
      showMsg('Perfil actualizado correctamente.');
    } catch (e: any) {
      showMsg(e.message || 'Error al guardar', false);
    } finally {
      setProfileSaving(false);
    }
  };

  const handleChangePassword = async () => {
    if (!currentPwd || !newPwd || !confirmPwd) { showMsg('Completa todos los campos.', false); return; }
    if (newPwd !== confirmPwd) { showMsg('Las contraseñas no coinciden.', false); return; }
    if (newPwd.length < 6) { showMsg('La nueva contraseña debe tener al menos 6 caracteres.', false); return; }
    setPwdSaving(true);
    try {
      await api.changePassword({ currentPassword: currentPwd, newPassword: newPwd });
      setCurrentPwd(''); setNewPwd(''); setConfirmPwd('');
      showMsg('Contraseña actualizada correctamente.');
    } catch (e: any) {
      showMsg(e.message || 'Error al cambiar contraseña', false);
    } finally {
      setPwdSaving(false);
    }
  };

  // ─── Business Users Handlers ──────────────────────────────────────────────────

  const generatePassword = () => {
    const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZabcdefghjkmnpqrstuvwxyz23456789!@#$';
    return Array.from({ length: 12 }, () => chars[Math.floor(Math.random() * chars.length)]).join('');
  };

  const openCreateUser = () => {
    const pwd = generatePassword();
    setBuForm({ name: '', email: '', password: pwd, member_label: 'Vendedor', permissions: { dashboard: true, chats: true, calendar: true, reactivia: false, reminders: false, settings: false, edit_goals: false, show_stats: true, show_goals: true, show_lead_status: true, show_charts: true, show_insights: true, show_recent_leads: true } });
    setShowPassword(true);
    setEditingUser(null);
    setShowCreateUser(true);
  };

  const openEditUser = (u: any) => {
    setBuForm({ name: u.name, email: u.email, password: '', member_label: u.member_label || 'Miembro', permissions: { ...{ dashboard: true, chats: true, calendar: true, reactivia: false, reminders: false, settings: false, edit_goals: false, show_stats: true, show_goals: true, show_lead_status: true, show_charts: true, show_insights: true, show_recent_leads: true }, ...u.permissions } });
    setShowPassword(false);
    setEditingUser(u);
    setShowCreateUser(true);
  };

  const handleSaveBusinessUser = async () => {
    if (!buForm.name.trim()) { showMsg('El nombre es obligatorio.', false); return; }
    if (!buForm.email.trim()) { showMsg('El email es obligatorio.', false); return; }
    if (!editingUser && buForm.password.length < 6) { showMsg('La contraseña debe tener al menos 6 caracteres.', false); return; }
    setBuSaving(true);
    try {
      if (editingUser) {
        const payload: any = { name: buForm.name, email: buForm.email, member_label: buForm.member_label, permissions: buForm.permissions };
        if (buForm.password) payload.password = buForm.password;
        const updated = await api.updateBusinessUser(editingUser.id, payload);
        setBusinessUsers(prev => prev.map(u => u.id === editingUser.id ? { ...u, ...updated } : u));
        showMsg('Usuario actualizado correctamente.');
      } else {
        const created = await api.createBusinessUser({ name: buForm.name, email: buForm.email, password: buForm.password, member_label: buForm.member_label, permissions: buForm.permissions });
        setBusinessUsers(prev => [created, ...prev]);
        setCopiedCreds({ name: buForm.name, email: buForm.email, password: buForm.password });
        showMsg('Usuario creado. Guarda las credenciales.');
      }
      setShowCreateUser(false);
    } catch (e: any) {
      showMsg(e.message || 'Error al guardar', false);
    } finally {
      setBuSaving(false);
    }
  };

  const handleDeleteBusinessUser = async (id: number) => {
    if (!confirm('¿Eliminar este usuario? Perderá el acceso al sistema inmediatamente.')) return;
    try {
      await api.deleteBusinessUser(id);
      setBusinessUsers(prev => prev.filter(u => u.id !== id));
      showMsg('Usuario eliminado.');
    } catch (e: any) {
      showMsg(e.message || 'Error al eliminar', false);
    }
  };

  // Modules (sidebar navigation access)
  const MODULE_LABELS: Record<string, string> = {
    dashboard: 'Dashboard',
    chats: 'Leads & Pipeline',
    calendar: 'Calendario',
    reactivia: 'ReactivIA',
    reminders: 'Recordatorios',
    settings: 'Configuración',
  };

  // Action-level permissions (within modules)
  const ACTION_LABELS: Record<string, string> = {
    edit_goals: 'Editar objetivos del mes',
    show_stats: 'Ver tarjetas de métricas',
    show_goals: 'Ver objetivos del mes',
    show_lead_status: 'Ver estado de leads y pérdidas',
    show_charts: 'Ver gráficas (Volumen, Canales, Embudo)',
    show_insights: 'Ver Sellia Insights y Audiencia',
    show_recent_leads: 'Ver leads recientes',
  };

  const handleInvite = async () => {
    if (!inviteEmail) { showMsg('El email es obligatorio.', false); return; }
    setInviteSaving(true);
    try {
      const m = await api.inviteTeamMember({ name: inviteName, email: inviteEmail, role: inviteRole });
      setTeamMembers(prev => [...prev, m]);
      setInviteName(''); setInviteEmail(''); setInviteRole('Ventas');
      setShowInviteModal(false);
      showMsg(`Invitación enviada a ${inviteEmail}`);
    } catch (e: any) {
      showMsg(e.message || 'Error al invitar', false);
    } finally {
      setInviteSaving(false);
    }
  };

  const handleDeleteMember = async (id: number, email: string) => {
    if (email === user?.email) { showMsg('No puedes eliminarte a ti mismo.', false); return; }
    if (!confirm('¿Eliminar este miembro del equipo? Perderá el acceso inmediatamente.')) return;
    try {
      await api.deleteTeamMember(id);
      setTeamMembers(prev => prev.filter(m => m.id !== id));
      showMsg('Miembro eliminado.');
    } catch (e: any) {
      showMsg(e.message || 'Error al eliminar', false);
    }
  };

  const openEditMember = (m: any) => {
    setEditingMember(m);
    setEditRole(m.role);
    setEditStatus(m.status);
  };

  const handleUpdateMember = async () => {
    if (!editingMember) return;
    setEditSaving(true);
    try {
      await api.updateTeamMember(editingMember.id, { role: editRole, status: editStatus });
      setTeamMembers(prev => prev.map(m => m.id === editingMember.id ? { ...m, role: editRole, status: editStatus } : m));
      setEditingMember(null);
      showMsg('Miembro actualizado correctamente.');
    } catch (e: any) {
      showMsg(e.message || 'Error al actualizar', false);
    } finally {
      setEditSaving(false);
    }
  };

  const handleSaveNotifs = async () => {
    setNotifSaving(true);
    try {
      await api.updateNotificationPrefs(notifPrefs);
      showMsg('Preferencias de notificación guardadas.');
    } catch (e: any) {
      showMsg(e.message || 'Error', false);
    } finally {
      setNotifSaving(false);
    }
  };


  const handleCreateApiKey = async () => {
    if (!newKeyName.trim()) { showMsg('Ingresa un nombre para la key.', false); return; }
    setKeySaving(true);
    try {
      const result = await api.createApiKey(newKeyName.trim());
      setApiKeys(prev => [...prev, result]);
      setNewKeyCreated({ key: result.key, name: result.name });
      setNewKeyName('');
      showMsg('API Key creada. Cópiala ahora, no se mostrará de nuevo.');
    } catch (e: any) {
      showMsg(e.message || 'Error al crear', false);
    } finally {
      setKeySaving(false);
    }
  };

  const handleDeleteApiKey = async (id: number) => {
    if (!confirm('¿Eliminar esta API Key? Dejará de funcionar inmediatamente.')) return;
    try {
      await api.deleteApiKey(id);
      setApiKeys(prev => prev.filter(k => k.id !== id));
      showMsg('API Key eliminada.');
    } catch (e: any) {
      showMsg(e.message || 'Error', false);
    }
  };

  const handleAvatarChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    const reader = new FileReader();
    reader.onloadend = async () => {
      const dataUrl = reader.result as string;
      setAvatar(dataUrl);
      updateUser({ avatar_url: dataUrl }); // Update UI immediately
      try {
        await api.updateAvatar(dataUrl);
        showMsg('Avatar guardado correctamente');
      } catch (err: any) {
        showMsg(err.message || 'Error al guardar el avatar', false);
      }
    };
    reader.readAsDataURL(file);
  };

  // ─── Plan info ────────────────────────────────────────────────────────────────

  const plans = [
    {
      name: 'Básico', price: '$29', color: 'slate',
      features: ['Dashboard', 'Leads & Chats', 'Integraciones', 'Configuración', '1.000 leads/mes'],
    },
    {
      name: 'Pro', price: '$79', color: 'indigo',
      features: ['Todo el plan Básico', 'Automatizaciones de Flujos', 'Editor visual de flows', '5.000 leads/mes', 'Soporte prioritario'],
    },
    {
      name: 'Enterprise', price: '$149', color: 'amber',
      features: ['Todo el plan Pro', 'AnuncIA (análisis de ads)', 'Leads ilimitados', 'Acceso a API', 'Manager dedicado'],
    },
  ];

  const planColors: Record<string, { badge: string; border: string; btn: string }> = {
    slate: {
      badge: dm ? 'bg-slate-700 text-slate-300' : 'bg-slate-100 text-slate-700',
      border: dm ? 'border-slate-700' : 'border-slate-200',
      btn: dm ? 'bg-slate-700 hover:bg-slate-600 text-white' : 'bg-slate-900 hover:bg-slate-700 text-white',
    },
    indigo: {
      badge: 'bg-indigo-500/15 text-indigo-400',
      border: 'border-indigo-500',
      btn: 'bg-indigo-600 hover:bg-indigo-500 text-white',
    },
    amber: {
      badge: 'bg-amber-500/15 text-amber-400',
      border: 'border-amber-500',
      btn: 'bg-amber-600 hover:bg-amber-500 text-white',
    },
  };

  // ─── Email template helpers ───────────────────────────────────────────────────

  // System templates — always present, triggered automatically by the platform
  const SYSTEM_TPL_DEFS: Record<string, { label: string; desc: string; defaultSubject: string; vars: string[]; varLabels: Record<string, string> }> = {
    sale_client:      { label: 'Venta cerrada → Cliente',         desc: 'Email que recibe el cliente cuando se confirma su compra.',                                                     defaultSubject: '¡Gracias por tu compra, {{leadName}}!',       vars: ['leadName','phone','monto','descripcion','company'],                                              varLabels: { leadName:'Nombre del cliente', phone:'Teléfono', monto:'Monto pagado', descripcion:'Descripción / producto', company:'Tu empresa' } },
    sale_admin:       { label: 'Venta cerrada → Negocio',         desc: 'Notificación que recibes tú cuando el agente cierra una venta.',                                               defaultSubject: '🎉 Venta cerrada con {{leadName}}',            vars: ['leadName','phone','monto','descripcion','company'],                                              varLabels: { leadName:'Nombre del cliente', phone:'Teléfono', monto:'Monto pagado', descripcion:'Descripción / producto', company:'Tu empresa' } },
    booking_client:   { label: 'Cita confirmada → Cliente',       desc: 'Email que recibe el cliente al agendar una cita.',                                                             defaultSubject: '✅ Cita confirmada: {{titulo}}',               vars: ['leadName','fecha','horaInicio','horaFin','titulo','descripcion','monto','ubicacion','personas','company'], varLabels: { leadName:'Nombre del cliente', fecha:'Fecha', horaInicio:'Hora inicio', horaFin:'Hora fin', titulo:'Título de la cita', descripcion:'Descripción', monto:'Precio / monto', ubicacion:'Ubicación', personas:'N° personas', company:'Tu empresa' } },
    booking_admin:    { label: 'Cita confirmada → Negocio',       desc: 'Notificación que recibes tú cuando el agente agenda una cita.',                                               defaultSubject: '📅 Nueva cita: {{leadName}} - {{fecha}}',      vars: ['leadName','fecha','horaInicio','horaFin','titulo','descripcion','monto','ubicacion','personas','company'], varLabels: { leadName:'Nombre del cliente', fecha:'Fecha', horaInicio:'Hora inicio', horaFin:'Hora fin', titulo:'Título de la cita', descripcion:'Descripción', monto:'Precio / monto', ubicacion:'Ubicación', personas:'N° personas', company:'Tu empresa' } },
    new_lead_admin:   { label: 'Nuevo lead → Negocio',            desc: 'Notificación que recibes tú cuando llega un nuevo contacto por WhatsApp.',                                   defaultSubject: '📱 Nuevo lead: {{leadName}}',                  vars: ['leadName','phone','company'],                                                                    varLabels: { leadName:'Nombre del lead', phone:'Teléfono', company:'Tu empresa' } },
    human_escalation: { label: 'Chat derivado a humano → Negocio', desc: 'Aviso que recibes tú cuando el agente no puede responder y necesita intervención humana.',                  defaultSubject: '👤 Chat derivado: {{leadName}}',               vars: ['leadName','phone','lastMessage','company'],                                                      varLabels: { leadName:'Nombre del cliente', phone:'Teléfono', lastMessage:'Último mensaje del cliente', company:'Tu empresa' } },
  };

  // Custom templates state (created by the user for their specific business needs)
  const [showNewTplModal, setShowNewTplModal] = useState(false);
  const [newTplName, setNewTplName] = useState('');
  const [newTplSaving, setNewTplSaving] = useState(false);

  // Derived: custom template definitions extracted from emailTemplates (those with type starting 'custom_')
  const customTplDefs = Object.entries(emailTemplates)
    .filter(([type]) => type.startsWith('custom_'))
    .map(([type, data]) => ({ type, label: (data as any).label || type, data }));

  // Combined for rendering — system first, then custom
  const TPL_DEFS = SYSTEM_TPL_DEFS;

  const VISUAL_MARKER = 'SELLIA_VISUAL:';

  const buildHtmlFromVisual = (cfg: ReturnType<typeof useState<any>>[0] extends never ? never : any) => {
    const { accentColor, headerText, bodyText, ctaText, footerText } = cfg as { accentColor: string; headerText: string; bodyText: string; ctaText: string; footerText: string };
    const encoded = JSON.stringify(cfg);
    const bodyHtml = (bodyText || '').replace(/\n/g, '<br>');
    return `<!-- ${VISUAL_MARKER}${encoded} -->
<!DOCTYPE html><html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"></head>
<body style="margin:0;padding:0;background:#f4f4f5;font-family:Arial,Helvetica,sans-serif;">
<table width="100%" cellpadding="0" cellspacing="0" style="background:#f4f4f5;padding:32px 16px">
<tr><td align="center">
<table width="600" cellpadding="0" cellspacing="0" style="max-width:600px;width:100%;background:#ffffff;border-radius:12px;overflow:hidden;box-shadow:0 2px 8px rgba(0,0,0,0.08)">
<tr><td style="background:${accentColor};padding:28px 40px">
  <h1 style="margin:0;color:#ffffff;font-size:22px;font-weight:700;line-height:1.3">${headerText || 'Hola {{leadName}}'}</h1>
</td></tr>
<tr><td style="padding:32px 40px;color:#374151;font-size:15px;line-height:1.75">
  ${bodyHtml || '<p style="margin:0">Aquí va el contenido de tu correo.</p>'}
  ${ctaText ? `<div style="text-align:center;margin-top:28px"><a href="#" style="display:inline-block;background:${accentColor};color:#ffffff;text-decoration:none;padding:12px 32px;border-radius:8px;font-weight:600;font-size:14px">${ctaText}</a></div>` : ''}
</td></tr>
${footerText ? `<tr><td style="background:#f9fafb;padding:16px 40px;border-top:1px solid #e5e7eb;color:#9ca3af;font-size:12px;text-align:center">${footerText}</td></tr>` : ''}
</table>
</td></tr>
</table>
</body></html>`;
  };

  const extractVisualConfig = (html: string): ReturnType<typeof useState<any>>[0] | null => {
    const m = html.match(new RegExp(`<!-- ${VISUAL_MARKER}(.+?) -->`));
    if (!m) return null;
    try { return JSON.parse(m[1]); } catch { return null; }
  };

  const loadTpl = (type: string) => {
    setActiveTpl(type);
    const saved = emailTemplates[type];
    setTplSubject(saved?.subject || TPL_DEFS[type]?.defaultSubject || '');
    const html = saved?.html_body || '';
    const visual = extractVisualConfig(html);
    if (visual) {
      setVisualCfg(visual as any);
      setTplBody(html);
      setHtmlMode(false);
    } else if (html) {
      setTplBody(html);
      setHtmlMode(true);
      setVisualCfg(defaultVisual);
    } else {
      setVisualCfg(defaultVisual);
      setTplBody('');
      setHtmlMode(false);
    }
    setTplPreview(false);
    setFocusedTplField('bodyText');
  };

  const handleSaveTpl = async () => {
    setTplSaving(true);
    try {
      const html = htmlMode ? tplBody : buildHtmlFromVisual(visualCfg);
      const isCustom = activeTpl.startsWith('custom_');
      const customLabel = isCustom ? ((emailTemplates[activeTpl] as any)?.label || activeTpl) : undefined;
      await api.saveEmailTemplate(activeTpl, tplSubject, html, customLabel);
      setEmailTemplates(prev => ({ ...prev, [activeTpl]: { ...prev[activeTpl], subject: tplSubject, html_body: html } }));
      showMsg('Plantilla guardada');
    } catch { showMsg('Error al guardar', false); }
    finally { setTplSaving(false); }
  };

  const handleResetTpl = async () => {
    const isCustom = activeTpl.startsWith('custom_');
    const confirmMsg = isCustom
      ? '¿Eliminar esta plantilla personalizada? Esta acción no se puede deshacer.'
      : '¿Restablecer a la plantilla por defecto? Se perderá tu personalización.';
    if (!confirm(confirmMsg)) return;
    await api.resetEmailTemplate(activeTpl).catch(() => { });
    setEmailTemplates(prev => { const n = { ...prev }; delete n[activeTpl]; return n; });
    if (!isCustom) {
      setTplSubject(TPL_DEFS[activeTpl]?.defaultSubject || '');
      showMsg('Plantilla restablecida');
    } else {
      showMsg('Plantilla eliminada');
    }
    setTplBody('');
    setVisualCfg(defaultVisual);
    setHtmlMode(false);
    // Switch to first system template if active was deleted
    if (isCustom) setActiveTpl('sale_client');
  };

  const handleCreateCustomTpl = async () => {
    if (!newTplName.trim()) return;
    setNewTplSaving(true);
    try {
      const result = await api.createEmailTemplate(newTplName.trim()) as any;
      const newType = result.type;
      setEmailTemplates(prev => ({ ...prev, [newType]: { subject: '', html_body: '', label: newTplName.trim() } as any }));
      setShowNewTplModal(false);
      setNewTplName('');
      loadTpl(newType);
      showMsg('Plantilla creada');
    } catch { showMsg('Error al crear la plantilla', false); }
    finally { setNewTplSaving(false); }
  };

  const insertTplVar = (varName: string) => {
    const tag = `{{${varName}}}`;
    if (focusedTplField === 'bodyText') {
      const el = tplBodyRef.current;
      if (el) {
        const start = el.selectionStart ?? el.value.length;
        const end = el.selectionEnd ?? start;
        const newVal = el.value.slice(0, start) + tag + el.value.slice(end);
        setVisualCfg((prev: any) => ({ ...prev, bodyText: newVal }));
        setTimeout(() => { el.focus(); el.setSelectionRange(start + tag.length, start + tag.length); }, 0);
        return;
      }
    }
    setVisualCfg((prev: any) => ({ ...prev, [focusedTplField]: (prev[focusedTplField] || '') + tag }));
  };

  // ─── Render ───────────────────────────────────────────────────────────────────

  return (
    <div className="w-full h-full flex flex-col">
      <div className="shrink-0 mb-5 md:mb-7 px-1">
        <h1 className={cn("text-xl md:text-2xl font-bold tracking-tight", dm ? "text-white" : "text-slate-900")}>Configuración</h1>
        <p className={cn("mt-1.5 text-sm", dm ? "text-slate-400" : "text-slate-500")}>Administra tu cuenta y preferencias de la plataforma.</p>
      </div>

      <div className={cn("flex-1 min-h-0 rounded-2xl border shadow-sm overflow-hidden", dm ? "bg-slate-900 border-slate-800/80" : "bg-white border-slate-200")}>

        {/* Mobile tab bar — horizontal scroll */}
        <div className={cn("flex overflow-x-auto border-b md:hidden", dm ? "border-slate-800 bg-slate-950/50" : "border-slate-200 bg-slate-50/60")}>
          {tabs.map((tab) => (
            <button
              key={tab.name}
              onClick={() => setActiveTab(tab.name)}
              className={cn(
                "flex items-center gap-2 px-4 py-3 text-sm font-medium whitespace-nowrap shrink-0 border-b-2 transition-colors",
                activeTab === tab.name
                  ? dm ? "border-indigo-400 text-indigo-300 bg-indigo-500/10" : "border-indigo-600 text-indigo-700 bg-indigo-50"
                  : dm ? "border-transparent text-slate-400 hover:text-white" : "border-transparent text-slate-600 hover:text-slate-900"
              )}
            >
              <tab.icon className="w-4 h-4 shrink-0" />
              {tab.name}
            </button>
          ))}
        </div>

        <div className="flex overflow-hidden h-full">
          {/* Sidebar — desktop only */}
          <div className={cn("hidden md:block w-52 border-r p-2.5 space-y-0.5 shrink-0", dm ? "border-slate-800/80 bg-slate-950/40" : "border-slate-200 bg-slate-50/80")}>
            {tabs.map((tab) => (
              <button
                key={tab.name}
                onClick={() => setActiveTab(tab.name)}
                className={cn(
                  "w-full flex items-center gap-2.5 px-3 py-2.5 rounded-xl text-sm font-medium transition-all duration-150",
                  activeTab === tab.name
                    ? dm ? "bg-indigo-500/15 text-indigo-300 shadow-[inset_3px_0_0_#818cf8]" : "bg-indigo-600/10 text-indigo-700 shadow-[inset_3px_0_0_#4f46e5]"
                    : dm ? "text-slate-400 hover:bg-white/5 hover:text-slate-200" : "text-slate-600 hover:bg-slate-100 hover:text-slate-900"
                )}
              >
                <tab.icon className={cn("w-4 h-4 shrink-0", activeTab === tab.name ? (dm ? "text-indigo-300" : "text-indigo-600") : (dm ? "text-slate-500" : "text-slate-400"))} />
                {tab.name}
              </button>
            ))}
          </div>

          {/* Content */}
          <div className="flex-1 p-4 md:p-8 overflow-y-auto">

            {/* ─── Agente Sellia ─── */}
            {activeTab === "Agente Sellia" && (
              <div className="max-w-3xl">
                <SectionTitle title="Configuración del Agente Sellia" subtitle="Personaliza cómo responde tu agente. Los cambios que hagas aquí se aplican de inmediato sobre la configuración base de Sellia." dm={dm} />

                {agentLoading ? (
                  <div className={cn("flex items-center justify-center py-20", dm ? "text-slate-500" : "text-slate-400")}>
                    <RefreshCw className="w-6 h-6 animate-spin mr-3" />
                    <span className="text-sm">Cargando configuración...</span>
                  </div>
                ) : (
                  <div className="space-y-6">
                    {/* Identidad */}
                    <div className={cn("rounded-2xl border p-5 space-y-4", dm ? "border-slate-700 bg-slate-800/40" : "border-slate-200 bg-slate-50")}>
                      <h3 className={cn("text-sm font-semibold flex items-center gap-2", dm ? "text-white" : "text-slate-900")}>
                        <Bot className={cn("w-4 h-4", dm ? "text-indigo-400" : "text-indigo-600")} /> Identidad del Agente
                      </h3>
                      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                        <div>
                          <label className={cn("block text-xs font-semibold mb-1.5", dm ? "text-slate-300" : "text-slate-700")}>Nombre del agente</label>
                          <input value={agentName} onChange={e => setAgentName(e.target.value)} placeholder="Ej: Sofía, Max, Luna..." className={inputCls} />
                        </div>
                        <div>
                          <label className={cn("block text-xs font-semibold mb-1.5", dm ? "text-slate-300" : "text-slate-700")}>Tipo de negocio</label>
                          <select value={agentBusinessType} onChange={e => setAgentBusinessType(e.target.value)} className={selectCls}>
                            <option value="general">General</option>
                            <option value="restaurante">Restaurante</option>
                            <option value="spa_belleza">Spa / Belleza</option>
                            <option value="inmobiliaria">Inmobiliaria</option>
                            <option value="clinica">Clínica / Salud</option>
                            <option value="ecommerce">E-commerce</option>
                            <option value="educacion">Educación</option>
                            <option value="fitness">Fitness / Gym</option>
                          </select>
                        </div>
                      </div>
                      <div>
                        <label className={cn("block text-xs font-semibold mb-1.5", dm ? "text-slate-300" : "text-slate-700")}>Prompt del sistema</label>
                        <textarea value={agentSystemPrompt} onChange={e => setAgentSystemPrompt(e.target.value)} rows={4} placeholder="Instrucciones base de comportamiento del agente. Ej: Eres {agentName}, asistente de {company}. Sé amable y conciso..." className={cn(inputCls, "resize-y")} />
                        <p className={cn("text-xs mt-1", dm ? "text-slate-500" : "text-slate-400")}>Usa {"{agentName}"} y {"{company}"} para insertar valores dinámicos.</p>
                      </div>
                    </div>

                    {/* Base de conocimiento */}
                    <div className={cn("rounded-2xl border p-5 space-y-4", dm ? "border-slate-700 bg-slate-800/40" : "border-slate-200 bg-slate-50")}>
                      <h3 className={cn("text-sm font-semibold flex items-center gap-2", dm ? "text-white" : "text-slate-900")}>
                        <MessageSquare className={cn("w-4 h-4", dm ? "text-indigo-400" : "text-indigo-600")} /> Base de Conocimiento
                      </h3>
                      <div>
                        <label className={cn("block text-xs font-semibold mb-1.5", dm ? "text-slate-300" : "text-slate-700")}>Información del negocio</label>
                        <textarea value={agentContent} onChange={e => setAgentContent(e.target.value)} rows={8} placeholder="Describe tu negocio: servicios, precios, horarios, ubicación, políticas de cancelación, preguntas frecuentes..." className={cn(inputCls, "resize-y leading-relaxed")} />
                        <p className={cn("text-xs mt-1", dm ? "text-slate-500" : "text-slate-400")}>Cuanta más información proporciones, más preciso y útil será tu agente.</p>
                      </div>
                      <div>
                        <label className={cn("block text-xs font-semibold mb-1.5", dm ? "text-slate-300" : "text-slate-700")}>Horario de atención</label>
                        <input value={agentBusinessHours} onChange={e => setAgentBusinessHours(e.target.value)} placeholder="Ej: Lunes a Viernes de 9:00 a 18:00, Sábados de 10:00 a 14:00" className={inputCls} />
                      </div>
                    </div>

                    {/* Objetivo y estrategia */}
                    <div className={cn("rounded-2xl border p-5 space-y-4", dm ? "border-slate-700 bg-slate-800/40" : "border-slate-200 bg-slate-50")}>
                      <h3 className={cn("text-sm font-semibold flex items-center gap-2", dm ? "text-white" : "text-slate-900")}>
                        <Target className={cn("w-4 h-4", dm ? "text-indigo-400" : "text-indigo-600")} /> Objetivo y Estrategia de Ventas
                      </h3>
                      <div>
                        <label className={cn("block text-xs font-semibold mb-1.5", dm ? "text-slate-300" : "text-slate-700")}>Objetivo principal del agente</label>
                        <select value={agentObjective} onChange={e => setAgentObjective(e.target.value)} className={selectCls}>
                          <option value="agendar">Agendar citas / reservas</option>
                          <option value="vender">Cerrar ventas directas</option>
                          <option value="informar">Informar y derivar</option>
                          <option value="soporte">Soporte al cliente</option>
                          <option value="calificar">Calificar leads</option>
                        </select>
                      </div>
                      <div>
                        <label className={cn("block text-xs font-semibold mb-1.5 flex items-center gap-1", dm ? "text-slate-300" : "text-slate-700")}>
                          <TrendingUp className="w-3 h-3" /> Estrategia de venta cruzada (Cross-selling)
                        </label>
                        <textarea value={agentCrossSelling} onChange={e => setAgentCrossSelling(e.target.value)} rows={2} placeholder="Ej: Cuando el cliente pida un corte de cabello, sugerir también un tratamiento de keratina con 10% de descuento." className={cn(inputCls, "resize-y")} />
                      </div>
                      <div>
                        <label className={cn("block text-xs font-semibold mb-1.5 flex items-center gap-1", dm ? "text-slate-300" : "text-slate-700")}>
                          <ArrowUpCircle className="w-3 h-3" /> Estrategia de upselling
                        </label>
                        <textarea value={agentUpselling} onChange={e => setAgentUpselling(e.target.value)} rows={2} placeholder="Ej: Si el cliente elige el plan básico, mencionar las ventajas del plan premium por solo $X más al mes." className={cn(inputCls, "resize-y")} />
                      </div>
                    </div>

                    {/* Manejo de objeciones y restricciones */}
                    <div className={cn("rounded-2xl border p-5 space-y-4", dm ? "border-slate-700 bg-slate-800/40" : "border-slate-200 bg-slate-50")}>
                      <h3 className={cn("text-sm font-semibold flex items-center gap-2", dm ? "text-white" : "text-slate-900")}>
                        <ShieldAlert className={cn("w-4 h-4", dm ? "text-indigo-400" : "text-indigo-600")} /> Objeciones y Restricciones
                      </h3>
                      <div>
                        <label className={cn("block text-xs font-semibold mb-1.5", dm ? "text-slate-300" : "text-slate-700")}>Manejo de objeciones frecuentes</label>
                        <textarea value={agentObjections} onChange={e => setAgentObjections(e.target.value)} rows={3} placeholder="Ej: Si el cliente dice que es caro → mencionar el plan de pagos en cuotas sin interés y la garantía de satisfacción de 30 días." className={cn(inputCls, "resize-y")} />
                      </div>
                      <div>
                        <label className={cn("block text-xs font-semibold mb-1.5", dm ? "text-slate-300" : "text-slate-700")}>Restricciones del agente</label>
                        <textarea value={agentRestrictions} onChange={e => setAgentRestrictions(e.target.value)} rows={3} placeholder="Ej: No hacer descuentos mayores al 20%. No prometer entregas en menos de 3 días hábiles. No hablar de competidores." className={cn(inputCls, "resize-y")} />
                      </div>
                    </div>

                    {/* Comportamiento */}
                    <div className={cn("rounded-2xl border p-5 space-y-4", dm ? "border-slate-700 bg-slate-800/40" : "border-slate-200 bg-slate-50")}>
                      <h3 className={cn("text-sm font-semibold flex items-center gap-2", dm ? "text-white" : "text-slate-900")}>
                        <Clock className={cn("w-4 h-4", dm ? "text-indigo-400" : "text-indigo-600")} /> Comportamiento y Tiempos
                      </h3>
                      <div className="grid grid-cols-2 gap-4">
                        <div>
                          <label className={cn("block text-xs font-semibold mb-1.5", dm ? "text-slate-300" : "text-slate-700")}>Retardo mínimo (seg)</label>
                          <input type="number" min={0} max={300} value={agentDelayMin} onChange={e => setAgentDelayMin(Number(e.target.value))} className={inputCls} />
                        </div>
                        <div>
                          <label className={cn("block text-xs font-semibold mb-1.5", dm ? "text-slate-300" : "text-slate-700")}>Retardo máximo (seg)</label>
                          <input type="number" min={0} max={300} value={agentDelayMax} onChange={e => setAgentDelayMax(Number(e.target.value))} className={inputCls} />
                        </div>
                      </div>
                      <p className={cn("text-xs", dm ? "text-slate-500" : "text-slate-400")}>El agente esperará un tiempo aleatorio entre estos valores antes de responder, simulando escritura humana.</p>
                      <button onClick={() => setAgentVirtualMeetings(v => !v)} className={cn("flex items-center gap-2 text-sm transition-colors", agentVirtualMeetings ? (dm ? "text-emerald-400" : "text-emerald-600") : (dm ? "text-slate-500" : "text-slate-400"))}>
                        {agentVirtualMeetings ? <ToggleRight className="w-5 h-5" /> : <ToggleLeft className="w-5 h-5" />}
                        Permitir reuniones virtuales / videollamadas
                      </button>
                    </div>

                    {/* Ejemplos few-shot */}
                    <div className={cn("rounded-2xl border p-5 space-y-4", dm ? "border-slate-700 bg-slate-800/40" : "border-slate-200 bg-slate-50")}>
                      <h3 className={cn("text-sm font-semibold", dm ? "text-white" : "text-slate-900")}>Ejemplos de conversación (Few-shot)</h3>
                      <textarea value={agentFewShot} onChange={e => setAgentFewShot(e.target.value)} rows={5} placeholder={"Cliente: ¿Cuánto cuesta el plan premium?\nAgente: El plan premium tiene un valor de $99/mes e incluye..."} className={cn(inputCls, "resize-y font-mono text-xs leading-relaxed")} />
                      <p className={cn("text-xs", dm ? "text-slate-500" : "text-slate-400")}>Proporciona ejemplos de cómo quieres que responda el agente. Formato: "Cliente: ...\nAgente: ..."</p>
                    </div>

                    {/* API Key OpenAI */}
                    <div className={cn("rounded-2xl border p-5 space-y-4", dm ? "border-slate-700 bg-slate-800/40" : "border-slate-200 bg-slate-50")}>
                      <h3 className={cn("text-sm font-semibold flex items-center gap-2", dm ? "text-white" : "text-slate-900")}>
                        <Key className={cn("w-4 h-4", dm ? "text-indigo-400" : "text-indigo-600")} /> Clave OpenAI propia <span className={cn("text-xs font-normal", dm ? "text-slate-400" : "text-slate-500")}>(opcional)</span>
                      </h3>
                      <div className="relative">
                        <input type={agentShowKey ? 'text' : 'password'} value={agentOpenaiKey} onChange={e => setAgentOpenaiKey(e.target.value)} placeholder="sk-..." className={cn(inputCls, "pr-10")} />
                        <button type="button" onClick={() => setAgentShowKey(v => !v)} className={cn("absolute right-3 top-1/2 -translate-y-1/2", dm ? "text-slate-400 hover:text-white" : "text-slate-400 hover:text-slate-700")}>
                          {agentShowKey ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                        </button>
                      </div>
                      <p className={cn("text-xs", dm ? "text-slate-500" : "text-slate-400")}>Si configuras tu propia clave, el agente usará tu cuenta de OpenAI en vez de la global de Sellia.</p>
                    </div>

                    {/* Save button */}
                    <div className="flex justify-end pt-2">
                      <button onClick={handleSaveAgent} disabled={agentSaving} className="px-6 py-2.5 bg-indigo-600 hover:bg-indigo-500 disabled:opacity-50 text-white text-sm font-semibold rounded-xl transition-colors flex items-center gap-2">
                        {agentSaving ? <RefreshCw className="w-4 h-4 animate-spin" /> : <Save className="w-4 h-4" />}
                        {agentSaving ? 'Guardando...' : 'Guardar configuración'}
                      </button>
                    </div>
                  </div>
                )}
              </div>
            )}

            {/* ─── Perfil ─── */}
            {activeTab === "Perfil" && (
              <div className="max-w-xl">
                <SectionTitle title="Información del Perfil" subtitle="Actualiza tu nombre, empresa y zona horaria." dm={dm} />

                <div
                  className="flex items-center gap-5 mb-8 p-4 rounded-xl border"
                  style={{
                    borderColor: dm ? '#334155' : '#e2e8f0',
                    background: dm ? 'rgba(30,41,59,0.5)' : '#f8fafc'
                  }}
                >
                  <div className="relative">
                    <div
                      className={cn(
                        "w-16 h-16 rounded-full overflow-hidden flex items-center justify-center font-bold text-2xl border-2",
                        dm
                          ? "bg-indigo-500/15 text-indigo-300 border-indigo-500/20"
                          : "bg-indigo-100 text-indigo-700 border-white shadow-sm"
                      )}
                    >
                      {avatar ? (
                        <img src={avatar} alt="Avatar" className="w-full h-full object-cover" />
                      ) : (
                        (profileName || user?.email || 'U').charAt(0).toUpperCase()
                      )}
                    </div>

                    <button
                      type="button"
                      onClick={() => fileInputRef.current?.click()}
                      className="absolute -bottom-1 -right-1 bg-indigo-600 hover:bg-indigo-500 text-white rounded-full p-1.5 shadow-md transition-colors"
                      title="Subir avatar"
                    >
                      <Upload className="w-3.5 h-3.5" />
                    </button>

                    <input
                      ref={fileInputRef}
                      type="file"
                      accept="image/*"
                      className="hidden"
                      onChange={handleAvatarChange}
                    />
                  </div>

                  <div>
                    <p className={cn("font-semibold", dm ? "text-white" : "text-slate-900")}>
                      {user?.email}
                    </p>
                    <p className={cn("text-xs mt-0.5", dm ? "text-slate-400" : "text-slate-500")}>
                      Plan: <span className="text-indigo-500 font-medium">{user?.plan || 'Básico'}</span>
                    </p>
                  </div>
                </div>

                <div className="space-y-5">
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <div>
                      <label className={cn("block text-sm font-medium mb-1.5", dm ? "text-slate-300" : "text-slate-700")}>Nombre completo</label>
                      <input value={profileName} onChange={e => setProfileName(e.target.value)} placeholder="Tu nombre" className={inputCls} />
                    </div>
                    <div>
                      <label className={cn("block text-sm font-medium mb-1.5", dm ? "text-slate-300" : "text-slate-700")}>Empresa</label>
                      <input value={profileCompany} onChange={e => setProfileCompany(e.target.value)} placeholder="Tu empresa" className={inputCls} />
                    </div>
                  </div>
                  <div>
                    <label className={cn("block text-sm font-medium mb-1.5", dm ? "text-slate-300" : "text-slate-700")}>Correo Electrónico</label>
                    <input type="email" value={user?.email || ''} disabled className={cn(inputCls, "opacity-50 cursor-not-allowed")} />
                    <p className={cn("text-xs mt-1", dm ? "text-slate-500" : "text-slate-400")}>El email no se puede cambiar. Contacta a soporte.</p>
                  </div>
                  <div>
                    <label className={cn("block text-sm font-medium mb-1.5", dm ? "text-slate-300" : "text-slate-700")}>Zona Horaria</label>
                    <select value={profileTimezone} onChange={e => setProfileTimezone(e.target.value)} className={selectCls}>
                      <option value="America/Santiago">América/Santiago (GMT-4)</option>
                      <option value="America/Mexico_City">América/México_City (GMT-6)</option>
                      <option value="America/Bogota">América/Bogotá (GMT-5)</option>
                      <option value="America/Buenos_Aires">América/Buenos_Aires (GMT-3)</option>
                      <option value="America/Lima">América/Lima (GMT-5)</option>
                      <option value="Europe/Madrid">Europa/Madrid (GMT+1)</option>
                      <option value="America/New_York">América/New_York (GMT-5)</option>
                    </select>
                  </div>
                </div>

                <div className={cn("mt-8 pt-6 border-t flex justify-end", dm ? "border-slate-800" : "border-slate-100")}>
                  <button onClick={handleSaveProfile} disabled={profileSaving} className="w-full sm:w-auto px-5 py-2.5 bg-indigo-600 hover:bg-indigo-500 active:scale-[0.98] text-white rounded-xl text-sm font-medium flex items-center justify-center gap-2 disabled:opacity-50 transition-all shadow-sm shadow-indigo-500/20">
                    {profileSaving ? <RefreshCw className="w-4 h-4 animate-spin" /> : <Save className="w-4 h-4" />}
                    Guardar Cambios
                  </button>
                </div>
              </div>
            )}

            {/* ─── Seguridad ─── */}
            {activeTab === "Seguridad" && (
              <div className="max-w-md">
                <SectionTitle title="Seguridad" subtitle="Cambia tu contraseña para mantener tu cuenta protegida." dm={dm} />

                <div className={cn("p-5 rounded-xl border space-y-4", dm ? "bg-slate-800/50 border-slate-700" : "bg-slate-50 border-slate-200")}>
                  <div>
                    <label className={cn("block text-sm font-medium mb-1.5", dm ? "text-slate-300" : "text-slate-700")}>Contraseña actual</label>
                    <div className="relative">
                      <input type={showCurrent ? 'text' : 'password'} value={currentPwd} onChange={e => setCurrentPwd(e.target.value)} placeholder="••••••••" className={cn(inputCls, "pr-10")} />
                      <button type="button" onClick={() => setShowCurrent(!showCurrent)} className={cn("absolute right-3 top-1/2 -translate-y-1/2", dm ? "text-slate-400 hover:text-white" : "text-slate-400 hover:text-slate-700")}>
                        {showCurrent ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                      </button>
                    </div>
                  </div>
                  <div>
                    <label className={cn("block text-sm font-medium mb-1.5", dm ? "text-slate-300" : "text-slate-700")}>Nueva contraseña</label>
                    <div className="relative">
                      <input type={showNew ? 'text' : 'password'} value={newPwd} onChange={e => setNewPwd(e.target.value)} placeholder="Mínimo 6 caracteres" className={cn(inputCls, "pr-10")} />
                      <button type="button" onClick={() => setShowNew(!showNew)} className={cn("absolute right-3 top-1/2 -translate-y-1/2", dm ? "text-slate-400 hover:text-white" : "text-slate-400 hover:text-slate-700")}>
                        {showNew ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                      </button>
                    </div>
                    {/* Strength indicator */}
                    {newPwd && (
                      <div className="mt-2">
                        <div className="flex gap-1 mb-1">
                          {[1, 2, 3, 4].map(i => (
                            <div key={i} className={cn("h-1 flex-1 rounded-full transition-colors",
                              newPwd.length >= i * 2 ? (newPwd.length >= 8 ? "bg-emerald-500" : "bg-amber-500") : (dm ? "bg-slate-700" : "bg-slate-200")
                            )} />
                          ))}
                        </div>
                        <p className={cn("text-xs", dm ? "text-slate-500" : "text-slate-400")}>
                          {newPwd.length < 6 ? "Muy corta" : newPwd.length < 8 ? "Débil" : newPwd.length < 12 ? "Moderada" : "Fuerte"}
                        </p>
                      </div>
                    )}
                  </div>
                  <div>
                    <label className={cn("block text-sm font-medium mb-1.5", dm ? "text-slate-300" : "text-slate-700")}>Confirmar nueva contraseña</label>
                    <input type="password" value={confirmPwd} onChange={e => setConfirmPwd(e.target.value)} placeholder="••••••••" className={inputCls} />
                    {confirmPwd && newPwd !== confirmPwd && (
                      <p className="text-xs text-rose-500 mt-1">Las contraseñas no coinciden.</p>
                    )}
                  </div>
                </div>

                <div className="mt-6 flex justify-end">
                  <button onClick={handleChangePassword} disabled={pwdSaving} className="w-full sm:w-auto px-5 py-2.5 bg-indigo-600 hover:bg-indigo-500 text-white rounded-lg text-sm font-medium flex items-center justify-center gap-2 disabled:opacity-50 transition-colors">
                    {pwdSaving ? <RefreshCw className="w-4 h-4 animate-spin" /> : <Shield className="w-4 h-4" />}
                    Actualizar Contraseña
                  </button>
                </div>

                {/* Sessions info */}
                <div className={cn("mt-8 p-4 rounded-xl border", dm ? "border-slate-700 bg-slate-800/40" : "border-slate-200 bg-slate-50")}>
                  <p className={cn("text-sm font-medium mb-1", dm ? "text-slate-300" : "text-slate-700")}>Sesión activa</p>
                  <p className={cn("text-xs", dm ? "text-slate-400" : "text-slate-500")}>Sesión iniciada como <strong>{user?.email}</strong>. El token JWT expira en 7 días.</p>
                </div>
              </div>
            )}

            {/* ─── Equipo y Roles ─── */}
            {activeTab === "Equipo y Roles" && (
              <div>
                {/* Header */}
                <div className="flex justify-between items-start mb-5">
                  <SectionTitle title="Equipo y Roles" subtitle="Administra los accesos y permisos de tu equipo." dm={dm} />
                  <button
                    onClick={() => setShowInviteModal(true)}
                    className="px-4 py-2 bg-indigo-600 hover:bg-indigo-500 text-white rounded-lg text-sm font-medium flex items-center gap-2 shrink-0 ml-4 transition-colors"
                  >
                    <Plus className="w-4 h-4" /> Invitar miembro
                  </button>
                </div>

                {/* Search */}
                <div className="relative mb-4">
                  <Search className={cn("absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4", dm ? "text-slate-500" : "text-slate-400")} />
                  <input
                    value={teamSearch}
                    onChange={e => setTeamSearch(e.target.value)}
                    placeholder="Buscar por nombre o email..."
                    className={cn(
                      "w-full pl-9 pr-4 py-2.5 rounded-lg text-sm border outline-none transition-colors",
                      dm ? "bg-slate-800 border-slate-700 text-white placeholder:text-slate-500 focus:border-indigo-500"
                        : "bg-white border-slate-200 text-slate-900 focus:border-indigo-500"
                    )}
                  />
                </div>

                {/* Loading */}
                {teamLoading ? (
                  <div className={cn("text-center py-12", dm ? "text-slate-500" : "text-slate-400")}>
                    <RefreshCw className="w-6 h-6 animate-spin mx-auto mb-2" />
                    <p className="text-sm">Cargando equipo...</p>
                  </div>
                ) : teamMembers.filter(m =>
                  m.name?.toLowerCase().includes(teamSearch.toLowerCase()) ||
                  m.email?.toLowerCase().includes(teamSearch.toLowerCase())
                ).length === 0 ? (
                  <div className={cn("text-center py-12 rounded-xl border border-dashed", dm ? "border-slate-700 text-slate-500" : "border-slate-300 text-slate-400")}>
                    <Users className="w-10 h-10 mx-auto mb-3 opacity-40" />
                    <p className="font-medium mb-1">
                      {teamSearch ? 'Sin resultados para esa búsqueda' : 'Sin miembros de equipo'}
                    </p>
                    <p className="text-sm">
                      {teamSearch ? 'Prueba con otro término.' : 'Invita a tu equipo para colaborar en Sellia.'}
                    </p>
                  </div>
                ) : (
                  <div className={cn("rounded-xl border overflow-hidden", dm ? "border-slate-700" : "border-slate-200")}>
                    <table className="w-full text-sm">
                      <thead className={cn("border-b text-xs uppercase", dm ? "bg-slate-800 border-slate-700 text-slate-400" : "bg-slate-50 border-slate-200 text-slate-500")}>
                        <tr>
                          <th className="px-5 py-3 text-left font-medium">Miembro</th>
                          <th className="px-5 py-3 text-left font-medium">Rol</th>
                          <th className="px-5 py-3 text-left font-medium">Estado</th>
                          <th className="px-5 py-3 text-right font-medium">Acciones</th>
                        </tr>
                      </thead>
                      <tbody className={cn("divide-y", dm ? "divide-slate-800" : "divide-slate-100")}>
                        {teamMembers
                          .filter(m =>
                            m.name?.toLowerCase().includes(teamSearch.toLowerCase()) ||
                            m.email?.toLowerCase().includes(teamSearch.toLowerCase())
                          )
                          .map(m => {
                            const isSelf = m.email === user?.email;
                            return (
                              <tr key={m.id} className={cn("transition-colors", dm ? "hover:bg-slate-800/50" : "hover:bg-slate-50")}>
                                {/* Miembro */}
                                <td className="px-5 py-3.5">
                                  <div className="flex items-center gap-3">
                                    <div className={cn(
                                      "w-8 h-8 rounded-full flex items-center justify-center font-bold text-xs shrink-0",
                                      dm ? "bg-indigo-500/15 text-indigo-300" : "bg-indigo-100 text-indigo-700"
                                    )}>
                                      {(m.name || m.email || '?').charAt(0).toUpperCase()}
                                    </div>
                                    <div>
                                      <div className="flex items-center gap-2">
                                        <p className={cn("font-medium", dm ? "text-white" : "text-slate-900")}>{m.name || '—'}</p>
                                        {isSelf && (
                                          <span className={cn("text-[10px] px-1.5 py-0.5 rounded font-semibold", dm ? "bg-indigo-500/20 text-indigo-300" : "bg-indigo-100 text-indigo-600")}>
                                            Tú
                                          </span>
                                        )}
                                      </div>
                                      <p className={cn("text-xs", dm ? "text-slate-400" : "text-slate-500")}>{m.email}</p>
                                    </div>
                                  </div>
                                </td>

                                {/* Rol */}
                                <td className="px-5 py-3.5">
                                  <span className={cn("text-xs px-2.5 py-1 rounded-full font-medium",
                                    m.role === 'Admin' ? (dm ? "bg-purple-500/15 text-purple-300" : "bg-purple-100 text-purple-700") :
                                      m.role === 'Ventas' ? (dm ? "bg-blue-500/15 text-blue-300" : "bg-blue-100 text-blue-700") :
                                        m.role === 'Marketing' ? (dm ? "bg-pink-500/15 text-pink-300" : "bg-pink-100 text-pink-700") :
                                          m.role === 'Soporte' ? (dm ? "bg-teal-500/15 text-teal-300" : "bg-teal-100 text-teal-700") :
                                            dm ? "bg-slate-700 text-slate-300" : "bg-slate-100 text-slate-600"
                                  )}>
                                    {m.role}
                                  </span>
                                </td>

                                {/* Estado — clickeable para toggle */}
                                <td className="px-5 py-3.5">
                                  <button
                                    disabled={isSelf}
                                    onClick={async () => {
                                      const next = m.status === 'Activo' ? 'Inactivo' : 'Activo';
                                      try {
                                        await api.updateTeamMember(m.id, { status: next });
                                        setTeamMembers(prev => prev.map(x => x.id === m.id ? { ...x, status: next } : x));
                                      } catch (e: any) {
                                        showMsg(e.message || 'Error al cambiar estado', false);
                                      }
                                    }}
                                    className={cn(
                                      "flex items-center gap-1.5 text-xs px-2.5 py-1 rounded-full font-medium transition-colors",
                                      m.status === 'Activo'
                                        ? (dm ? "bg-emerald-500/15 text-emerald-300 hover:bg-emerald-500/25" : "bg-emerald-100 text-emerald-700 hover:bg-emerald-200")
                                        : m.status === 'Inactivo'
                                          ? (dm ? "bg-rose-500/15 text-rose-300 hover:bg-rose-500/25" : "bg-rose-100 text-rose-700 hover:bg-rose-200")
                                          : (dm ? "bg-amber-500/15 text-amber-300 hover:bg-amber-500/25" : "bg-amber-100 text-amber-700 hover:bg-amber-200"),
                                      isSelf && "cursor-default opacity-60"
                                    )}
                                    title={isSelf ? undefined : m.status === 'Activo' ? 'Clic para desactivar' : 'Clic para activar'}
                                  >
                                    {m.status === 'Activo'
                                      ? <ToggleRight className="w-3.5 h-3.5" />
                                      : <ToggleLeft className="w-3.5 h-3.5" />}
                                    {m.status}
                                  </button>
                                </td>

                                {/* Acciones */}
                                <td className="px-5 py-3.5 text-right">
                                  <div className="flex items-center justify-end gap-1">
                                    <button
                                      onClick={() => openEditMember(m)}
                                      title="Editar rol y estado"
                                      className={cn("p-1.5 rounded-lg transition-colors", dm ? "text-slate-500 hover:text-indigo-300 hover:bg-indigo-500/10" : "text-slate-400 hover:text-indigo-600 hover:bg-indigo-50")}
                                    >
                                      <Edit2 className="w-4 h-4" />
                                    </button>
                                    <button
                                      onClick={() => handleDeleteMember(m.id, m.email)}
                                      title={isSelf ? 'No puedes eliminarte a ti mismo' : 'Eliminar miembro'}
                                      disabled={isSelf}
                                      className={cn("p-1.5 rounded-lg transition-colors disabled:opacity-30 disabled:cursor-not-allowed", dm ? "text-slate-500 hover:text-rose-400 hover:bg-rose-500/10" : "text-slate-400 hover:text-rose-600 hover:bg-rose-50")}
                                    >
                                      <Trash2 className="w-4 h-4" />
                                    </button>
                                  </div>
                                </td>
                              </tr>
                            );
                          })}
                      </tbody>
                    </table>

                    {/* Footer count */}
                    <div className={cn("px-5 py-2.5 border-t text-xs", dm ? "border-slate-700 text-slate-500" : "border-slate-100 text-slate-400")}>
                      {teamMembers.length} miembro{teamMembers.length !== 1 ? 's' : ''} en el equipo
                    </div>
                  </div>
                )}
              </div>
            )}

            {/* ─── Edit member modal ─── */}
            {editingMember && (
              <div className="fixed inset-0 bg-black/50 backdrop-blur-sm flex items-center justify-center z-50 p-4">
                <div className={cn("w-full max-w-sm rounded-2xl shadow-2xl border", dm ? "bg-slate-900 border-slate-700" : "bg-white border-slate-200")}>
                  <div className={cn("px-6 py-4 border-b flex justify-between items-center", dm ? "border-slate-800" : "border-slate-100")}>
                    <div>
                      <h3 className={cn("font-semibold", dm ? "text-white" : "text-slate-900")}>Editar miembro</h3>
                      <p className={cn("text-xs mt-0.5", dm ? "text-slate-400" : "text-slate-500")}>{editingMember.email}</p>
                    </div>
                    <button onClick={() => setEditingMember(null)} className={cn("p-1.5 rounded-lg transition-colors", dm ? "text-slate-400 hover:bg-slate-800" : "text-slate-400 hover:bg-slate-100")}>
                      <X className="w-4 h-4" />
                    </button>
                  </div>
                  <div className="p-6 space-y-4">
                    <div>
                      <label className={cn("block text-sm font-medium mb-1.5", dm ? "text-slate-300" : "text-slate-700")}>Rol</label>
                      <select
                        value={editRole}
                        onChange={e => setEditRole(e.target.value)}
                        className={cn("w-full px-3 py-2.5 rounded-lg text-sm border outline-none", dm ? "bg-slate-800 border-slate-700 text-white focus:border-indigo-500" : "bg-white border-slate-200 focus:border-indigo-500")}
                      >
                        <option value="Admin">Admin</option>
                        <option value="Ventas">Ventas</option>
                        <option value="Marketing">Marketing</option>
                        <option value="Soporte">Soporte</option>
                      </select>
                    </div>
                    <div>
                      <label className={cn("block text-sm font-medium mb-1.5", dm ? "text-slate-300" : "text-slate-700")}>Estado</label>
                      <div className="grid grid-cols-3 gap-2">
                        {['Activo', 'Invitado', 'Inactivo'].map(s => (
                          <button
                            key={s}
                            onClick={() => setEditStatus(s)}
                            className={cn(
                              "py-2 rounded-lg text-xs font-medium border transition-colors",
                              editStatus === s
                                ? s === 'Activo' ? "bg-emerald-600 border-emerald-500 text-white"
                                  : s === 'Inactivo' ? "bg-rose-600 border-rose-500 text-white"
                                    : "bg-amber-600 border-amber-500 text-white"
                                : dm ? "bg-slate-800 border-slate-700 text-slate-300 hover:border-slate-500"
                                  : "bg-white border-slate-200 text-slate-600 hover:border-slate-400"
                            )}
                          >
                            {s}
                          </button>
                        ))}
                      </div>
                    </div>
                  </div>
                  <div className={cn("flex justify-end gap-3 px-6 py-4 border-t", dm ? "border-slate-800 bg-slate-900/50" : "border-slate-100 bg-slate-50")}>
                    <button onClick={() => setEditingMember(null)} className={cn("px-4 py-2 text-sm rounded-lg transition-colors", dm ? "text-slate-400 hover:bg-slate-800" : "text-slate-600 hover:bg-slate-100")}>
                      Cancelar
                    </button>
                    <button
                      onClick={handleUpdateMember}
                      disabled={editSaving}
                      className="px-5 py-2 bg-indigo-600 hover:bg-indigo-500 text-white text-sm font-medium rounded-lg transition-colors disabled:opacity-50 flex items-center gap-2"
                    >
                      {editSaving ? <RefreshCw className="w-4 h-4 animate-spin" /> : <Save className="w-4 h-4" />}
                      Guardar
                    </button>
                  </div>
                </div>
              </div>
            )}

            {/* ─── Facturación y Planes ─── */}
            {activeTab === "Facturación y Planes" && (
              <div>
                <SectionTitle title="Facturación y Planes" subtitle="Tu plan actual y opciones de actualización." dm={dm} />

                {/* Current plan banner */}
                <div className={cn("flex items-center justify-between p-5 rounded-xl border mb-8", dm ? "bg-indigo-500/10 border-indigo-500/20" : "bg-indigo-50 border-indigo-100")}>
                  <div>
                    <p className={cn("text-xs font-semibold uppercase tracking-wider mb-1", dm ? "text-indigo-400" : "text-indigo-500")}>Plan Actual</p>
                    <p className={cn("text-2xl font-bold", dm ? "text-white" : "text-slate-900")}>{user?.plan || 'Básico'}</p>
                  </div>
                  <div className="text-right">
                    <p className={cn("text-sm", dm ? "text-indigo-300" : "text-indigo-600")}>Módulos activos</p>
                    <div className="flex gap-1.5 mt-1 flex-wrap justify-end">
                      {[
                        { label: 'Dashboard', active: user?.has_dashboard },
                        { label: 'Leads', active: user?.has_chats },
                        { label: 'Flows', active: user?.has_flows },
                        { label: 'Ads', active: user?.has_ads },
                        { label: 'Integraciones', active: user?.has_integrations },
                      ].map(mod => (
                        <span key={mod.label} className={cn("text-xs px-2 py-0.5 rounded-full font-medium",
                          mod.active ? (dm ? "bg-emerald-500/15 text-emerald-300" : "bg-emerald-100 text-emerald-700") :
                            dm ? "bg-slate-700 text-slate-500" : "bg-slate-100 text-slate-400"
                        )}>
                          {mod.active ? '✓' : '✗'} {mod.label}
                        </span>
                      ))}
                    </div>
                  </div>
                </div>

                {/* Plan cards */}
                <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                  {plans.map((plan) => {
                    const isCurrentPlan = user?.plan === plan.name;
                    const colors = planColors[plan.color];
                    return (
                      <div key={plan.name} className={cn("rounded-xl border p-5 flex flex-col transition-all", colors.border, isCurrentPlan && "ring-2 ring-indigo-500", dm ? "bg-slate-800/60" : "bg-white")}>
                        <div className="flex justify-between items-start mb-4">
                          <div>
                            <p className={cn("text-xs font-semibold uppercase tracking-wider mb-1", dm ? "text-slate-400" : "text-slate-500")}>{plan.name}</p>
                            <p className={cn("text-2xl font-bold", dm ? "text-white" : "text-slate-900")}>{plan.price}<span className={cn("text-sm font-normal ml-1", dm ? "text-slate-400" : "text-slate-500")}>/mes</span></p>
                          </div>
                          {isCurrentPlan && <span className={cn("text-xs px-2.5 py-1 rounded-full font-semibold", colors.badge)}>Actual</span>}
                        </div>
                        <ul className="space-y-2 flex-1 mb-5">
                          {plan.features.map(f => (
                            <li key={f} className="flex items-start gap-2">
                              <CheckCircle2 className={cn("w-4 h-4 shrink-0 mt-0.5", plan.color === 'indigo' ? "text-indigo-500" : plan.color === 'amber' ? "text-amber-500" : "text-emerald-500")} />
                              <span className={cn("text-sm", dm ? "text-slate-300" : "text-slate-600")}>{f}</span>
                            </li>
                          ))}
                        </ul>
                        <button
                          disabled={isCurrentPlan}
                          className={cn("w-full py-2.5 rounded-lg text-sm font-medium transition-colors flex items-center justify-center gap-2 disabled:opacity-50 disabled:cursor-default", colors.btn)}
                        >
                          {isCurrentPlan ? 'Plan actual' : (<><Zap className="w-4 h-4" /> Actualizar a {plan.name}</>)}
                        </button>
                      </div>
                    );
                  })}
                </div>

                <p className={cn("text-xs mt-4 text-center", dm ? "text-slate-500" : "text-slate-400")}>
                  Para cambiar de plan, contacta a tu administrador de Sellia.
                </p>
              </div>
            )}

            {/* ─── Notificaciones ─── */}
            {activeTab === "Notificaciones" && (
              <div className="max-w-xl space-y-8">
                <SectionTitle title="Notificaciones" subtitle="Configura cómo y cuándo recibes alertas." dm={dm} />
                {/* Email destino */}
                <div>
                  <label className={cn("block text-sm font-medium mb-1.5", dm ? "text-slate-300" : "text-slate-700")}>
                    Email para notificaciones
                  </label>
                  <input
                    type="email"
                    value={notifPrefs.notifyEmail}
                    onChange={e => setNotifPrefs(prev => ({ ...prev, notifyEmail: e.target.value }))}
                    placeholder="admin@tuempresa.com"
                    className={inputCls}
                  />
                  <p className={cn("text-xs mt-1", dm ? "text-slate-500" : "text-slate-400")}>
                    Email principal — se usa como destino por defecto para todos los avisos. Puedes personalizarlo por tipo abajo.
                  </p>
                </div>

                {/* Emails por tipo de evento */}
                <div className={cn("p-4 rounded-xl border space-y-3", dm ? "border-slate-700 bg-slate-800/30" : "border-slate-200 bg-slate-50")}>
                  <p className={cn("text-xs font-semibold", dm ? "text-slate-300" : "text-slate-700")}>Destinos específicos por evento <span className={cn("font-normal", dm ? "text-slate-500" : "text-slate-400")}>(opcional — si está vacío usa el email principal)</span></p>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    {[
                      { key: 'newLeadNotifyEmail', label: '📱 Nuevos leads', placeholder: 'ventas@empresa.com' },
                      { key: 'bookingNotifyEmail', label: '📅 Citas agendadas', placeholder: 'recepcion@empresa.com' },
                      { key: 'saleNotifyEmail', label: '🎉 Ventas cerradas', placeholder: 'gerencia@empresa.com' },
                      { key: 'humanNotifyEmail', label: '👤 Chat derivado a humano', placeholder: 'atencion@empresa.com' },
                      { key: 'paymentNotifyEmail', label: '💳 Pago pendiente de verificación', placeholder: 'pagos@empresa.com' },
                    ].map(field => (
                      <div key={field.key}>
                        <label className={cn("block text-xs font-medium mb-1", dm ? "text-slate-400" : "text-slate-600")}>{field.label}</label>
                        <input
                          type="email"
                          value={(notifPrefs as any)[field.key] || ''}
                          onChange={e => setNotifPrefs(prev => ({ ...prev, [field.key]: e.target.value }))}
                          placeholder={field.placeholder}
                          className={inputCls}
                        />
                      </div>
                    ))}
                  </div>
                </div>

                {/* Toggles de alertas */}
                <div className="space-y-3">
                  {[
                    { key: 'newLeadsEmail', label: 'Nuevos leads por email', desc: 'Recibe un correo cuando llegue un nuevo lead desde WhatsApp.' },
                    { key: 'bookingEmail', label: 'Citas agendadas por email', desc: 'Notificación al email cuando la IA o un agente agenda una cita.' },
                    { key: 'saleEmail', label: 'Ventas cerradas por email', desc: 'Notificación al email cuando la IA cierra una venta.' },
                    { key: 'humanEmail', label: 'Chat derivado a humano por email', desc: 'Recibe un aviso inmediato cuando el agente IA no puede responder y deriva el chat a tu equipo.' },
                    { key: 'paymentEmail', label: '💳 Pago pendiente de verificación por email', desc: 'Recibe un correo inmediato cuando un cliente confirma que quiere pagar y necesita tu verificación.' },
                    { key: 'dailySummary', label: 'Resumen diario', desc: 'Un informe cada mañana con el resumen de leads, conversaciones y ventas.' },
                    { key: 'billingAlerts', label: 'Alertas de facturación', desc: 'Notificaciones sobre pagos, renovaciones y cambios de plan.' },
                    { key: 'pushNotifications', label: 'Notificaciones push', desc: 'Alertas en tiempo real en tu navegador (requiere permiso).' },
                  ].map(item => (
                    <div key={item.key}
                      className={cn("flex items-start justify-between p-4 rounded-xl border transition-colors cursor-pointer", dm ? "border-slate-700 hover:bg-slate-800/50" : "border-slate-200 hover:bg-slate-50")}
                      onClick={() => setNotifPrefs(prev => ({ ...prev, [item.key]: !prev[item.key as keyof typeof prev] }))}
                    >
                      <div className="flex-1 mr-4">
                        <p className={cn("text-sm font-medium", dm ? "text-white" : "text-slate-900")}>{item.label}</p>
                        <p className={cn("text-xs mt-0.5", dm ? "text-slate-400" : "text-slate-500")}>{item.desc}</p>
                      </div>
                      <div className={cn("w-11 h-6 rounded-full transition-colors shrink-0 relative mt-0.5", notifPrefs[item.key as keyof typeof notifPrefs] ? "bg-indigo-600" : dm ? "bg-slate-700" : "bg-slate-200")}>
                        <div className={cn("absolute top-0.5 w-5 h-5 rounded-full bg-white shadow-sm transition-transform", notifPrefs[item.key as keyof typeof notifPrefs] ? "translate-x-5 left-0.5" : "translate-x-0 left-0.5")} />
                      </div>
                    </div>
                  ))}
                </div>

                <div className="flex justify-end">
                  <button onClick={handleSaveNotifs} disabled={notifSaving} className="w-full sm:w-auto px-5 py-2.5 bg-indigo-600 hover:bg-indigo-500 text-white rounded-lg text-sm font-medium flex items-center justify-center gap-2 disabled:opacity-50 transition-colors">
                    {notifSaving ? <RefreshCw className="w-4 h-4 animate-spin" /> : <Save className="w-4 h-4" />}
                    Guardar Preferencias
                  </button>
                </div>

                {/* ─── Leads dormidos ─── */}
                <div className={cn("p-5 rounded-xl border space-y-4", dm ? "border-slate-700 bg-slate-800/40" : "border-slate-200 bg-slate-50")}>
                  <div className="flex items-start justify-between gap-4">
                    <div>
                      <p className={cn("text-sm font-semibold", dm ? "text-white" : "text-slate-900")}>Alertas de leads dormidos</p>
                      <p className={cn("text-xs mt-0.5", dm ? "text-slate-400" : "text-slate-500")}>
                        Recibe una notificación cuando un lead lleve varios días sin actividad.
                      </p>
                    </div>
                    <div
                      className={cn("w-11 h-6 rounded-full transition-colors shrink-0 relative cursor-pointer mt-0.5", dormantEnabled ? "bg-indigo-600" : dm ? "bg-slate-700" : "bg-slate-200")}
                      onClick={() => setDormantEnabled(p => !p)}
                    >
                      <div className={cn("absolute top-0.5 w-5 h-5 rounded-full bg-white shadow-sm transition-transform", dormantEnabled ? "translate-x-5 left-0.5" : "translate-x-0 left-0.5")} />
                    </div>
                  </div>
                  {dormantEnabled && (
                    <div className="flex flex-wrap items-center gap-3">
                      <label className={cn("text-sm shrink-0", dm ? "text-slate-300" : "text-slate-700")}>Días de inactividad:</label>
                      <input
                        type="number"
                        min={1}
                        max={30}
                        value={dormantDays}
                        onChange={e => setDormantDays(Math.max(1, parseInt(e.target.value) || 1))}
                        className={cn("w-20 px-3 py-1.5 border rounded-lg text-sm outline-none text-center", dm ? "bg-slate-800 border-slate-700 text-white focus:border-indigo-500" : "bg-white border-slate-200 text-slate-900 focus:border-indigo-500")}
                      />
                      <button
                        disabled={dormantSaving}
                        onClick={async () => {
                          setDormantSaving(true);
                          try {
                            await api.updateDormantSettings({ enabled: dormantEnabled, inactive_days: dormantDays });
                            showMsg('Configuración de leads dormidos guardada.');
                          } catch (e: any) {
                            showMsg(e.message || 'Error', false);
                          } finally { setDormantSaving(false); }
                        }}
                        className="px-3 py-1.5 bg-indigo-600 hover:bg-indigo-500 text-white rounded-lg text-xs font-medium flex items-center gap-1.5 disabled:opacity-50 transition-colors"
                      >
                        {dormantSaving ? <RefreshCw className="w-3 h-3 animate-spin" /> : <Save className="w-3 h-3" />}
                        Guardar
                      </button>
                    </div>
                  )}
                </div>

                {/* ─── Resumen semanal ─── */}
                <div className={cn("p-5 rounded-xl border space-y-4", dm ? "border-slate-700 bg-slate-800/40" : "border-slate-200 bg-slate-50")}>
                  <div className="flex items-start justify-between gap-4">
                    <div>
                      <p className={cn("text-sm font-semibold", dm ? "text-white" : "text-slate-900")}>Resumen ejecutivo semanal</p>
                      <p className={cn("text-xs mt-0.5", dm ? "text-slate-400" : "text-slate-500")}>
                        Recibe un email cada lunes con el resumen de leads, ventas cerradas y conversaciones de la semana.
                      </p>
                    </div>
                    <div
                      className={cn("w-11 h-6 rounded-full transition-colors shrink-0 relative cursor-pointer mt-0.5", weeklySummaryEnabled ? "bg-indigo-600" : dm ? "bg-slate-700" : "bg-slate-200")}
                      onClick={() => setWeeklySummaryEnabled(p => !p)}
                    >
                      <div className={cn("absolute top-0.5 w-5 h-5 rounded-full bg-white shadow-sm transition-transform", weeklySummaryEnabled ? "translate-x-5 left-0.5" : "translate-x-0 left-0.5")} />
                    </div>
                  </div>
                  {weeklySummaryEnabled && (
                    <div className="space-y-3">
                      <div>
                        <label className={cn("block text-xs font-medium mb-1.5", dm ? "text-slate-300" : "text-slate-700")}>Email de destino del resumen</label>
                        <input
                          type="email"
                          value={weeklySummaryEmail}
                          onChange={e => setWeeklySummaryEmail(e.target.value)}
                          placeholder="tu@email.com"
                          className={inputCls}
                        />
                      </div>
                      <div className="flex flex-wrap items-center gap-3">
                        <button
                          onClick={async () => {
                            try {
                              await api.updateNotificationPrefs({ ...notifPrefs, weekly_summary: weeklySummaryEnabled ? 1 : 0, weekly_summary_email: weeklySummaryEmail } as any);
                              showMsg('Configuración de resumen semanal guardada.');
                            } catch (e: any) { showMsg(e.message || 'Error', false); }
                          }}
                          className="px-3 py-1.5 bg-indigo-600 hover:bg-indigo-500 text-white rounded-lg text-xs font-medium flex items-center gap-1.5 transition-colors"
                        >
                          <Save className="w-3 h-3" /> Guardar
                        </button>
                        <button
                          disabled={weeklySendingNow}
                          onClick={async () => {
                            if (!weeklySummaryEmail.trim()) { showMsg('Ingresa un email de destino primero.', false); return; }
                            setWeeklySendingNow(true);
                            try {
                              // Auto-save email before sending so the backend finds it
                              await api.updateNotificationPrefs({ ...notifPrefs, weekly_summary: weeklySummaryEnabled ? 1 : 0, weekly_summary_email: weeklySummaryEmail.trim() } as any);
                              await api.sendWeeklySummaryNow();
                              showMsg('Resumen enviado a ' + weeklySummaryEmail.trim());
                            } catch (e: any) { showMsg(e.message || 'Error al enviar', false); }
                            finally { setWeeklySendingNow(false); }
                          }}
                          className={cn("px-3 py-1.5 rounded-lg text-xs font-medium flex items-center gap-1.5 border transition-colors disabled:opacity-50", dm ? "border-slate-600 text-slate-300 hover:bg-slate-700" : "border-slate-300 text-slate-600 hover:bg-slate-100")}
                        >
                          {weeklySendingNow ? <RefreshCw className="w-3 h-3 animate-spin" /> : <RefreshCw className="w-3 h-3" />}
                          Enviar ahora
                        </button>
                      </div>
                    </div>
                  )}
                </div>

              </div>
            )}


            {/* ─── API Keys ─── */}
            {activeTab === "API Keys" && (
              <div className="max-w-2xl">
                <SectionTitle title="API Keys" subtitle="Gestiona las claves para integrar Sellia con sistemas externos." dm={dm} />

                {/* Create new key */}
                <div className={cn("p-5 rounded-xl border mb-6", dm ? "bg-slate-800/50 border-slate-700" : "bg-slate-50 border-slate-200")}>
                  <p className={cn("text-sm font-medium mb-3", dm ? "text-white" : "text-slate-900")}>Crear nueva API Key</p>
                  <div className="flex flex-col sm:flex-row gap-3">
                    <input
                      value={newKeyName}
                      onChange={e => setNewKeyName(e.target.value)}
                      onKeyDown={e => e.key === 'Enter' && handleCreateApiKey()}
                      placeholder="Nombre de la key (ej: Producción, Staging...)"
                      className={cn(inputCls, "flex-1")}
                    />
                    <button onClick={handleCreateApiKey} disabled={keySaving || !newKeyName.trim()} className="w-full sm:w-auto px-4 py-2.5 bg-indigo-600 hover:bg-indigo-500 text-white rounded-lg text-sm font-medium flex items-center justify-center gap-2 disabled:opacity-50 transition-colors shrink-0">
                      {keySaving ? <RefreshCw className="w-4 h-4 animate-spin" /> : <Plus className="w-4 h-4" />}
                      Crear
                    </button>
                  </div>
                </div>

                {/* New key reveal */}
                {newKeyCreated && (
                  <div className={cn("p-4 rounded-xl border mb-6 space-y-3", dm ? "bg-emerald-500/10 border-emerald-500/20" : "bg-emerald-50 border-emerald-200")}>
                    <div className="flex items-start gap-2">
                      <CheckCircle2 className="w-4 h-4 text-emerald-500 mt-0.5 shrink-0" />
                      <div>
                        <p className={cn("text-sm font-medium", dm ? "text-emerald-300" : "text-emerald-700")}>Key creada: {newKeyCreated.name}</p>
                        <p className={cn("text-xs mt-0.5", dm ? "text-emerald-400" : "text-emerald-600")}>Cópiala ahora. No se mostrará de nuevo por seguridad.</p>
                      </div>
                    </div>
                    <div className={cn("flex items-center gap-2 p-3 rounded-lg font-mono text-xs break-all", dm ? "bg-slate-900 text-emerald-300" : "bg-white text-emerald-700 border border-emerald-200")}>
                      <span className="flex-1">{newKeyCreated.key}</span>
                      <button onClick={() => { navigator.clipboard.writeText(newKeyCreated.key); showMsg('Key copiada al portapapeles.'); }} className="shrink-0 p-1 hover:opacity-70 transition-opacity">
                        <Copy className="w-4 h-4" />
                      </button>
                    </div>
                    <button onClick={() => setNewKeyCreated(null)} className={cn("text-xs", dm ? "text-emerald-400 hover:text-emerald-300" : "text-emerald-600 hover:text-emerald-700")}>
                      Ya la copié, cerrar
                    </button>
                  </div>
                )}

                {/* Key list */}
                {apiKeys.length === 0 ? (
                  <div className={cn("text-center py-10 rounded-xl border border-dashed", dm ? "border-slate-700 text-slate-500" : "border-slate-300 text-slate-400")}>
                    <Key className="w-8 h-8 mx-auto mb-2 opacity-40" />
                    <p className="text-sm">Sin API Keys creadas aún.</p>
                  </div>
                ) : (
                  <div className={cn("rounded-xl border overflow-hidden", dm ? "border-slate-700" : "border-slate-200")}>
                    <table className="w-full text-sm">
                      <thead className={cn("border-b text-xs uppercase", dm ? "bg-slate-800 border-slate-700 text-slate-400" : "bg-slate-50 border-slate-200 text-slate-500")}>
                        <tr>
                          <th className="px-5 py-3 text-left font-medium">Nombre</th>
                          <th className="px-5 py-3 text-left font-medium">Key</th>
                          <th className="px-5 py-3 text-left font-medium">Creada</th>
                          <th className="px-5 py-3 text-right font-medium">Acción</th>
                        </tr>
                      </thead>
                      <tbody className={cn("divide-y", dm ? "divide-slate-800" : "divide-slate-100")}>
                        {apiKeys.map(k => (
                          <tr key={k.id} className={cn("transition-colors", dm ? "hover:bg-slate-800/50" : "hover:bg-slate-50")}>
                            <td className="px-5 py-3.5">
                              <p className={cn("font-medium", dm ? "text-white" : "text-slate-900")}>{k.name}</p>
                            </td>
                            <td className="px-5 py-3.5">
                              <code className={cn("text-xs px-2 py-1 rounded font-mono", dm ? "bg-slate-800 text-slate-400" : "bg-slate-100 text-slate-600")}>{k.key_prefix}</code>
                            </td>
                            <td className="px-5 py-3.5">
                              <p className={cn("text-xs", dm ? "text-slate-400" : "text-slate-500")}>{k.created_at ? new Date(k.created_at).toLocaleDateString('es-ES') : '—'}</p>
                            </td>
                            <td className="px-5 py-3.5 text-right">
                              <button onClick={() => handleDeleteApiKey(k.id)} className={cn("p-1.5 rounded-lg transition-colors", dm ? "text-slate-500 hover:text-rose-400 hover:bg-rose-500/10" : "text-slate-400 hover:text-rose-600 hover:bg-rose-50")}>
                                <Trash2 className="w-4 h-4" />
                              </button>
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}

                <p className={cn("text-xs mt-4", dm ? "text-slate-500" : "text-slate-400")}>
                  Las API Keys permiten acceso programático a Sellia. Trátalas como contraseñas — nunca las compartas ni expongas en el frontend.
                </p>
              </div>
            )}

            {/* ─── Plantillas Email ─── */}
            {activeTab === "Plantillas Email" && (
              <div className="max-w-3xl">
                <SectionTitle title="Plantillas de Email" subtitle="Personaliza los correos que el sistema envía automáticamente. Sin conocimientos técnicos necesarios." dm={dm} />

                {/* System templates */}
                <p className={cn("text-xs font-semibold uppercase tracking-wide mb-2", dm ? "text-slate-500" : "text-slate-400")}>Plantillas del sistema</p>
                <div className="flex flex-wrap gap-2 mb-5">
                  {Object.entries(TPL_DEFS).map(([type, def]) => {
                    const isEnabled = (emailTemplates[type] as any)?.enabled !== false;
                    return (
                      <button
                        key={type}
                        onClick={() => loadTpl(type)}
                        className={cn(
                          "px-3 py-1.5 rounded-lg text-xs font-medium transition-all border flex items-center gap-1.5",
                          !isEnabled ? dm ? "border-slate-800 text-slate-600 opacity-60" : "border-slate-100 text-slate-400 opacity-60" :
                          activeTpl === type
                            ? dm ? "bg-indigo-500/20 border-indigo-500/50 text-indigo-300" : "bg-indigo-50 border-indigo-300 text-indigo-700"
                            : dm ? "border-slate-700 text-slate-400 hover:border-slate-600 hover:text-slate-200" : "border-slate-200 text-slate-600 hover:border-slate-300 hover:text-slate-800"
                        )}
                      >
                        <span className={cn("w-1.5 h-1.5 rounded-full shrink-0", isEnabled ? "bg-emerald-400" : "bg-slate-400")} />
                        {def.label}
                      </button>
                    );
                  })}
                </div>

                {/* Custom templates */}
                <div className="flex items-center justify-between mb-2">
                  <p className={cn("text-xs font-semibold uppercase tracking-wide", dm ? "text-slate-500" : "text-slate-400")}>Mis plantillas personalizadas</p>
                  <button
                    onClick={() => { setNewTplName(''); setShowNewTplModal(true); }}
                    className={cn("flex items-center gap-1 px-2.5 py-1 rounded-lg text-xs font-medium border transition-all",
                      dm ? "border-indigo-500/40 text-indigo-400 hover:bg-indigo-500/10" : "border-indigo-200 text-indigo-600 hover:bg-indigo-50")}
                  >
                    <Plus className="w-3 h-3" /> Nueva plantilla
                  </button>
                </div>
                {customTplDefs.length === 0 ? (
                  <p className={cn("text-xs mb-5 italic", dm ? "text-slate-600" : "text-slate-400")}>
                    Aun no tienes plantillas personalizadas. Crea una para tu negocio: "Confirmacion Test Drive", "Reserva Mesa", "Solicitud de Presupuesto", etc.
                  </p>
                ) : (
                  <div className="flex flex-wrap gap-2 mb-5">
                    {customTplDefs.map(({ type, label }) => (
                      <button
                        key={type}
                        onClick={() => loadTpl(type)}
                        className={cn(
                          "px-3 py-1.5 rounded-lg text-xs font-medium transition-all border",
                          activeTpl === type
                            ? dm ? "bg-violet-500/20 border-violet-500/50 text-violet-300" : "bg-violet-50 border-violet-300 text-violet-700"
                            : dm ? "border-slate-700 text-slate-400 hover:border-slate-600 hover:text-slate-200" : "border-slate-200 text-slate-600 hover:border-slate-300 hover:text-slate-800"
                        )}
                      >
                        {(emailTemplates[type] as any)?.html_body ? '✓ ' : ''}{label}
                      </button>
                    ))}
                  </div>
                )}

                {/* Modal nueva plantilla */}
                {showNewTplModal && (
                  <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40">
                    <div className={cn("rounded-2xl border p-6 w-full max-w-sm shadow-2xl", dm ? "bg-slate-900 border-slate-700" : "bg-white border-slate-200")}>
                      <p className={cn("font-semibold text-sm mb-1", dm ? "text-white" : "text-slate-900")}>Nueva plantilla personalizada</p>
                      <p className={cn("text-xs mb-4", dm ? "text-slate-400" : "text-slate-500")}>Dale un nombre que refleje para qué sirve en tu negocio.</p>
                      <input
                        value={newTplName}
                        onChange={e => setNewTplName(e.target.value)}
                        onKeyDown={e => e.key === 'Enter' && handleCreateCustomTpl()}
                        placeholder='Ej: Confirmación Test Drive, Reserva Mesa, Solicitud Presupuesto...'
                        className={cn(inputCls, "mb-4")}
                        autoFocus
                      />
                      <div className="flex gap-2 justify-end">
                        <button onClick={() => setShowNewTplModal(false)} className={cn("px-4 py-2 rounded-lg text-sm border", dm ? "border-slate-700 text-slate-400" : "border-slate-200 text-slate-600")}>Cancelar</button>
                        <button
                          onClick={handleCreateCustomTpl}
                          disabled={!newTplName.trim() || newTplSaving}
                          className="px-4 py-2 rounded-lg text-sm bg-indigo-600 text-white font-medium hover:bg-indigo-500 disabled:opacity-50"
                        >
                          {newTplSaving ? 'Creando...' : 'Crear plantilla'}
                        </button>
                      </div>
                    </div>
                  </div>
                )}


                <div className={cn("rounded-2xl border p-5 space-y-5", dm ? "border-slate-700/60 bg-slate-800/30" : "border-slate-200 bg-white shadow-sm")}>

                  {/* Header row */}
                  <div className="flex items-start justify-between gap-3">
                    <div>
                      <p className={cn("font-semibold text-sm", dm ? "text-white" : "text-slate-900")}>
                        {activeTpl.startsWith('custom_')
                          ? ((emailTemplates[activeTpl] as any)?.label || 'Plantilla personalizada')
                          : TPL_DEFS[activeTpl]?.label}
                      </p>
                      <p className={cn("text-xs mt-0.5", dm ? "text-slate-400" : "text-slate-500")}>
                        {activeTpl.startsWith('custom_')
                          ? 'Plantilla personalizada de tu negocio. Puedes usarla para cualquier comunicación específica.'
                          : TPL_DEFS[activeTpl]?.desc}
                      </p>
                    </div>
                    <div className="flex gap-2 shrink-0 flex-wrap">
                      <button
                        onClick={async () => {
                          setTplTestLoading(true);
                          setTplTestResult(null);
                          try {
                            const r = await api.testEmailTemplate(activeTpl);
                            setTplTestResult({ ok: true, msg: `Enviado a ${r.to}` });
                          } catch (err: any) {
                            setTplTestResult({ ok: false, msg: err.message || 'Error al enviar' });
                          } finally {
                            setTplTestLoading(false);
                            setTimeout(() => setTplTestResult(null), 5000);
                          }
                        }}
                        disabled={tplTestLoading}
                        className={cn("px-3 py-1.5 rounded-lg text-xs font-medium border transition-colors flex items-center gap-1.5 disabled:opacity-50", dm ? "border-slate-700 text-slate-300 hover:bg-slate-700" : "border-slate-200 text-slate-700 hover:bg-slate-50")}
                        title="Enviar correo de prueba a tu email de notificaciones"
                      >
                        {tplTestLoading ? <RefreshCw className="w-3 h-3 animate-spin" /> : <Send className="w-3 h-3" />}
                        Probar
                      </button>
                      <button
                        onClick={() => setTplPreview(p => !p)}
                        className={cn("px-3 py-1.5 rounded-lg text-xs font-medium border transition-colors flex items-center gap-1.5", dm ? "border-slate-700 text-slate-300 hover:bg-slate-700" : "border-slate-200 text-slate-700 hover:bg-slate-50")}
                      >
                        {tplPreview ? (
                          <><Edit2 className="w-3 h-3" /> Editor</>
                        ) : (
                          <><Eye className="w-3 h-3" /> Vista previa</>
                        )}
                      </button>
                      {/* Active/inactive toggle */}
                      {(() => {
                        const isEnabled = (emailTemplates[activeTpl] as any)?.enabled !== false;
                        return (
                          <button
                            onClick={async () => {
                              const newEnabled = !isEnabled;
                              try {
                                await api.toggleEmailTemplate(activeTpl, newEnabled);
                                setEmailTemplates(prev => ({
                                  ...prev,
                                  [activeTpl]: { ...(prev[activeTpl] || { subject: '', html_body: '' }), enabled: newEnabled } as any
                                }));
                                showMsg(newEnabled ? 'Plantilla activada' : 'Plantilla desactivada');
                              } catch { showMsg('Error al cambiar estado', false); }
                            }}
                            className={cn(
                              "px-3 py-1.5 rounded-lg text-xs font-medium border transition-colors flex items-center gap-1.5",
                              isEnabled
                                ? dm ? "border-emerald-700/50 text-emerald-400 hover:bg-emerald-500/10" : "border-emerald-200 text-emerald-700 hover:bg-emerald-50"
                                : dm ? "border-slate-700 text-slate-500 hover:bg-slate-700" : "border-slate-200 text-slate-400 hover:bg-slate-50"
                            )}
                            title={isEnabled ? 'Desactivar — no se enviará este correo' : 'Activar — se enviará este correo'}
                          >
                            <span className={cn("w-1.5 h-1.5 rounded-full", isEnabled ? "bg-emerald-400" : "bg-slate-400")} />
                            {isEnabled ? 'Activa' : 'Inactiva'}
                          </button>
                        );
                      })()}
                      {activeTpl.startsWith('custom_') ? (
                        <button onClick={handleResetTpl} title="Eliminar esta plantilla" className={cn("p-1.5 rounded-lg border transition-colors", dm ? "border-slate-700 text-slate-400 hover:text-rose-400 hover:border-rose-500/30" : "border-slate-200 text-slate-400 hover:text-rose-600 hover:border-rose-200")}>
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      ) : emailTemplates[activeTpl] ? (
                        <button onClick={handleResetTpl} title="Restablecer a la plantilla por defecto" className={cn("p-1.5 rounded-lg border transition-colors", dm ? "border-slate-700 text-slate-400 hover:text-rose-400 hover:border-rose-500/30" : "border-slate-200 text-slate-400 hover:text-rose-600 hover:border-rose-200")}>
                          <RotateCcw className="w-3.5 h-3.5" />
                        </button>
                      ) : null}
                    </div>
                    {tplTestResult && (
                      <div className={cn("mt-2 text-xs px-3 py-2 rounded-lg", tplTestResult.ok ? dm ? "bg-emerald-500/10 text-emerald-300" : "bg-emerald-50 text-emerald-700" : dm ? "bg-rose-500/10 text-rose-300" : "bg-rose-50 text-rose-700")}>
                        {tplTestResult.ok ? '✓ ' : '✗ '}{tplTestResult.msg}
                      </div>
                    )}
                  </div>

                  {/* Subject */}
                  <div>
                    <label className={cn("block text-xs font-semibold mb-1.5", dm ? "text-slate-300" : "text-slate-700")}>Asunto del email</label>
                    <input
                      value={tplSubject}
                      onChange={e => setTplSubject(e.target.value)}
                      onFocus={() => setFocusedTplField('headerText')}
                      placeholder={TPL_DEFS[activeTpl]?.defaultSubject}
                      className={inputCls}
                    />
                    <p className={cn("text-xs mt-1", dm ? "text-slate-500" : "text-slate-400")}>La línea de asunto que verá el destinatario en su bandeja de entrada.</p>
                  </div>

                  {/* ── Preview ── */}
                  {tplPreview && (
                    <div>
                      <label className={cn("block text-xs font-semibold mb-1.5", dm ? "text-slate-300" : "text-slate-700")}>Vista previa del correo</label>
                      <div className={cn("rounded-xl border overflow-hidden", dm ? "border-slate-700" : "border-slate-200")}>
                        <iframe
                          srcDoc={htmlMode ? tplBody : buildHtmlFromVisual(visualCfg)}
                          className="w-full h-96 bg-white"
                          sandbox="allow-same-origin"
                          title="preview"
                        />
                      </div>
                      <p className={cn("text-xs mt-2", dm ? "text-slate-500" : "text-slate-400")}>Así se verá el correo en el cliente de email del destinatario.</p>
                    </div>
                  )}

                  {/* ── Visual builder ── */}
                  {!tplPreview && !htmlMode && (
                    <div className="space-y-4">

                      {/* Color de acento */}
                      <div>
                        <label className={cn("block text-xs font-semibold mb-2", dm ? "text-slate-300" : "text-slate-700")}>Color principal del correo</label>
                        <div className="flex items-center gap-2 flex-wrap">
                          {['#4f46e5', '#059669', '#e11d48', '#d97706', '#0284c7', '#7c3aed', '#475569'].map(c => (
                            <button
                              key={c}
                              onClick={() => setVisualCfg((prev: any) => ({ ...prev, accentColor: c }))}
                              title={c}
                              className={cn("w-7 h-7 rounded-full border-2 transition-transform hover:scale-110", visualCfg.accentColor === c ? "border-white scale-110 ring-2 ring-offset-1 ring-slate-400" : "border-transparent")}
                              style={{ background: c }}
                            />
                          ))}
                          <div className="flex items-center gap-1.5 ml-1">
                            <input
                              type="color"
                              value={visualCfg.accentColor}
                              onChange={e => setVisualCfg((prev: any) => ({ ...prev, accentColor: e.target.value }))}
                              className="w-7 h-7 rounded cursor-pointer border-0 bg-transparent p-0"
                              title="Color personalizado"
                            />
                            <span className={cn("text-xs", dm ? "text-slate-400" : "text-slate-500")}>Personalizado</span>
                          </div>
                        </div>
                      </div>

                      {/* Encabezado */}
                      <div>
                        <label className={cn("block text-xs font-semibold mb-1.5", dm ? "text-slate-300" : "text-slate-700")}>
                          Encabezado del correo
                        </label>
                        <input
                          value={visualCfg.headerText}
                          onChange={e => setVisualCfg((prev: any) => ({ ...prev, headerText: e.target.value }))}
                          onFocus={() => setFocusedTplField('headerText')}
                          placeholder="Ej: Hola {{leadName}}, gracias por confiar en nosotros"
                          className={inputCls}
                        />
                        <p className={cn("text-xs mt-1", dm ? "text-slate-500" : "text-slate-400")}>El título grande que aparece en la cabecera del correo.</p>
                      </div>

                      {/* Cuerpo */}
                      <div>
                        <label className={cn("block text-xs font-semibold mb-1.5", dm ? "text-slate-300" : "text-slate-700")}>
                          Mensaje principal
                        </label>
                        <textarea
                          ref={tplBodyRef}
                          value={visualCfg.bodyText}
                          onChange={e => setVisualCfg((prev: any) => ({ ...prev, bodyText: e.target.value }))}
                          onFocus={() => setFocusedTplField('bodyText')}
                          rows={5}
                          placeholder={"Ej: Tu cita del {{fecha}} a las {{horaInicio}} ha sido confirmada.\n\nSi tienes alguna pregunta, no dudes en contactarnos."}
                          className={cn(inputCls, "resize-y leading-relaxed")}
                        />
                        <p className={cn("text-xs mt-1", dm ? "text-slate-500" : "text-slate-400")}>El cuerpo del mensaje. Puedes usar saltos de línea normalmente.</p>
                      </div>

                      {/* Variables */}
                      <div className={cn("rounded-xl p-3.5 border", dm ? "bg-slate-900/50 border-slate-700/50" : "bg-slate-50 border-slate-200")}>
                        <p className={cn("text-xs font-semibold mb-1", dm ? "text-slate-300" : "text-slate-700")}>Insertar datos dinámicos</p>
                        <p className={cn("text-xs mb-2.5", dm ? "text-slate-500" : "text-slate-500")}>Haz clic en cualquier chip para insertarlo en el campo activo. Estos se reemplazan automáticamente al enviar.</p>
                        <div className="flex flex-wrap gap-1.5">
                          {(activeTpl.startsWith('custom_')
                            ? ['leadName','phone','email','rut','fecha','horaInicio','horaFin','titulo','descripcion','monto','ubicacion','personas','company']
                            : (TPL_DEFS[activeTpl]?.vars || [])
                          ).map((v: string) => (
                            <button
                              key={v}
                              onClick={() => insertTplVar(v)}
                              title={`Insertar: {{${v}}}`}
                              className={cn(
                                "text-xs px-2.5 py-1 rounded-full border font-medium transition-all hover:scale-105 active:scale-95",
                                dm ? "bg-indigo-500/15 border-indigo-500/30 text-indigo-300 hover:bg-indigo-500/25" : "bg-indigo-50 border-indigo-200 text-indigo-700 hover:bg-indigo-100"
                              )}
                            >
                              + {TPL_DEFS[activeTpl]?.varLabels?.[v] || v}
                            </button>
                          ))}
                        </div>
                      </div>

                      {/* Botón CTA */}
                      <div>
                        <label className={cn("block text-xs font-semibold mb-1.5", dm ? "text-slate-300" : "text-slate-700")}>
                          Botón de acción <span className={cn("font-normal", dm ? "text-slate-500" : "text-slate-400")}>(opcional)</span>
                        </label>
                        <input
                          value={visualCfg.ctaText}
                          onChange={e => setVisualCfg((prev: any) => ({ ...prev, ctaText: e.target.value }))}
                          onFocus={() => setFocusedTplField('ctaText')}
                          placeholder="Ej: Ver detalles de mi cita — déjalo vacío para no mostrar botón"
                          className={inputCls}
                        />
                      </div>

                      {/* Footer */}
                      <div>
                        <label className={cn("block text-xs font-semibold mb-1.5", dm ? "text-slate-300" : "text-slate-700")}>
                          Pie del correo <span className={cn("font-normal", dm ? "text-slate-500" : "text-slate-400")}>(opcional)</span>
                        </label>
                        <input
                          value={visualCfg.footerText}
                          onChange={e => setVisualCfg((prev: any) => ({ ...prev, footerText: e.target.value }))}
                          onFocus={() => setFocusedTplField('footerText')}
                          placeholder={`Ej: © 2026 ${profileCompany || 'Mi Empresa'} · Todos los derechos reservados`}
                          className={inputCls}
                        />
                      </div>

                    </div>
                  )}

                  {/* ── HTML mode ── */}
                  {!tplPreview && htmlMode && (
                    <div>
                      <div className="flex items-center justify-between mb-1.5">
                        <label className={cn("block text-xs font-semibold", dm ? "text-slate-300" : "text-slate-700")}>HTML avanzado</label>
                        <button
                          onClick={() => { setHtmlMode(false); setVisualCfg(defaultVisual); }}
                          className={cn("text-xs underline", dm ? "text-indigo-400 hover:text-indigo-300" : "text-indigo-600 hover:text-indigo-500")}
                        >
                          ← Volver al editor visual
                        </button>
                      </div>
                      <textarea
                        value={tplBody}
                        onChange={e => setTplBody(e.target.value)}
                        rows={16}
                        placeholder={`<!DOCTYPE html>\n<html>\n<body>\n  <h1>Hola {{leadName}}</h1>\n</body>\n</html>`}
                        className={cn(inputCls, "font-mono text-xs leading-relaxed resize-y")}
                      />
                      <div className={cn("rounded-xl p-3 border mt-3", dm ? "bg-slate-900/50 border-slate-700/50" : "bg-slate-50 border-slate-200")}>
                        <p className={cn("text-xs font-medium mb-2", dm ? "text-slate-400" : "text-slate-600")}>Variables disponibles:</p>
                        <div className="flex flex-wrap gap-1.5">
                          {(activeTpl.startsWith('custom_')
                            ? ['leadName','phone','email','rut','fecha','horaInicio','horaFin','titulo','descripcion','monto','ubicacion','personas','company']
                            : (TPL_DEFS[activeTpl]?.vars || [])
                          ).map((v: string) => (
                            <code key={v} className={cn("text-xs px-2 py-0.5 rounded-md font-mono select-all", dm ? "bg-indigo-500/15 text-indigo-300" : "bg-indigo-50 text-indigo-700 border border-indigo-100")}>
                              {`{{${v}}}`}
                            </code>
                          ))}
                        </div>
                      </div>
                    </div>
                  )}

                  {/* Actions row */}
                  <div className="flex items-center justify-between pt-1">
                    {!htmlMode ? (
                      <button
                        onClick={() => { setHtmlMode(true); setTplBody(buildHtmlFromVisual(visualCfg)); }}
                        className={cn("text-xs", dm ? "text-slate-500 hover:text-slate-300" : "text-slate-400 hover:text-slate-600")}
                      >
                        Modo avanzado (HTML)
                      </button>
                    ) : <span />}
                    <button
                      onClick={handleSaveTpl}
                      disabled={tplSaving}
                      className="flex items-center gap-2 px-5 py-2.5 bg-indigo-600 hover:bg-indigo-500 active:scale-[0.98] text-white text-sm font-medium rounded-xl transition-all shadow-sm shadow-indigo-500/20 disabled:opacity-50"
                    >
                      {tplSaving ? <RefreshCw className="w-4 h-4 animate-spin" /> : <Save className="w-4 h-4" />}
                      Guardar plantilla
                    </button>
                  </div>

                </div>
              </div>
            )}

            {/* ─── Usuarios ─── */}
            {activeTab === "Usuarios" && (
              <div>
                {/* Header */}
                <div className="flex justify-between items-start mb-5">
                  <SectionTitle
                    title="Usuarios"
                    subtitle="Crea accesos para tu equipo con permisos específicos por módulo. Ellos inician sesión con sus propias credenciales y acceden a los datos de tu negocio."
                    dm={dm}
                  />
                  <button
                    onClick={openCreateUser}
                    className="px-4 py-2 bg-indigo-600 hover:bg-indigo-500 text-white rounded-lg text-sm font-medium flex items-center gap-2 shrink-0 ml-4 transition-colors"
                  >
                    <UserPlus className="w-4 h-4" /> Crear Usuario
                  </button>
                </div>

                {/* Search */}
                <div className="relative mb-4">
                  <Search className={cn("absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4", dm ? "text-slate-500" : "text-slate-400")} />
                  <input
                    value={buSearch}
                    onChange={e => setBuSearch(e.target.value)}
                    placeholder="Buscar usuario..."
                    className={cn(
                      "w-full pl-9 pr-4 py-2.5 rounded-lg text-sm border outline-none transition-colors",
                      dm ? "bg-slate-800 border-slate-700 text-white placeholder:text-slate-500 focus:border-indigo-500"
                        : "bg-white border-slate-200 text-slate-900 focus:border-indigo-500"
                    )}
                  />
                </div>

                {/* Loading */}
                {buLoading ? (
                  <div className={cn("text-center py-12", dm ? "text-slate-500" : "text-slate-400")}>
                    <RefreshCw className="w-6 h-6 animate-spin mx-auto mb-2" />
                    <p className="text-sm">Cargando usuarios...</p>
                  </div>
                ) : businessUsers.filter(u =>
                  u.name?.toLowerCase().includes(buSearch.toLowerCase()) ||
                  u.email?.toLowerCase().includes(buSearch.toLowerCase())
                ).length === 0 ? (
                  <div className={cn("text-center py-16 rounded-xl border border-dashed", dm ? "border-slate-700 text-slate-500" : "border-slate-300 text-slate-400")}>
                    <Users className="w-12 h-12 mx-auto mb-3 opacity-30" />
                    <p className="font-medium mb-1">{buSearch ? 'Sin resultados' : 'Sin usuarios del sistema'}</p>
                    <p className="text-sm">{buSearch ? 'Prueba con otro término.' : 'Crea usuarios para que tu equipo acceda al sistema con sus propias credenciales.'}</p>
                    {!buSearch && (
                      <button onClick={openCreateUser} className="mt-4 px-4 py-2 bg-indigo-600 hover:bg-indigo-500 text-white rounded-lg text-sm font-medium inline-flex items-center gap-2 transition-colors">
                        <UserPlus className="w-4 h-4" /> Crear primer usuario
                      </button>
                    )}
                  </div>
                ) : (
                  <div className={cn("rounded-xl border overflow-hidden", dm ? "border-slate-700" : "border-slate-200")}>
                    <table className="w-full text-sm">
                      <thead className={cn("border-b text-xs uppercase", dm ? "bg-slate-800 border-slate-700 text-slate-400" : "bg-slate-50 border-slate-200 text-slate-500")}>
                        <tr>
                          <th className="px-5 py-3 text-left font-medium">Usuario</th>
                          <th className="px-5 py-3 text-left font-medium hidden md:table-cell">Rol</th>
                          <th className="px-5 py-3 text-left font-medium hidden lg:table-cell">Módulos</th>
                          <th className="px-5 py-3 text-right font-medium">Acciones</th>
                        </tr>
                      </thead>
                      <tbody className={cn("divide-y", dm ? "divide-slate-800" : "divide-slate-100")}>
                        {businessUsers
                          .filter(u =>
                            u.name?.toLowerCase().includes(buSearch.toLowerCase()) ||
                            u.email?.toLowerCase().includes(buSearch.toLowerCase())
                          )
                          .map(u => (
                            <tr key={u.id} className={cn("transition-colors", dm ? "hover:bg-slate-800/50" : "hover:bg-slate-50")}>
                              {/* Usuario */}
                              <td className="px-5 py-3.5">
                                <div className="flex items-center gap-3">
                                  <div className={cn(
                                    "w-9 h-9 rounded-full flex items-center justify-center font-bold text-sm shrink-0",
                                    dm ? "bg-violet-500/15 text-violet-300" : "bg-violet-100 text-violet-700"
                                  )}>
                                    {(u.name || u.email || '?').charAt(0).toUpperCase()}
                                  </div>
                                  <div>
                                    <p className={cn("font-medium", dm ? "text-white" : "text-slate-900")}>{u.name}</p>
                                    <p className={cn("text-xs", dm ? "text-slate-400" : "text-slate-500")}>{u.email}</p>
                                  </div>
                                </div>
                              </td>
                              {/* Rol */}
                              <td className="px-5 py-3.5 hidden md:table-cell">
                                <span className={cn("text-xs px-2.5 py-1 rounded-full font-medium", dm ? "bg-violet-500/15 text-violet-300" : "bg-violet-100 text-violet-700")}>
                                  {u.member_label || 'Miembro'}
                                </span>
                              </td>
                              {/* Módulos */}
                              <td className="px-5 py-3.5 hidden lg:table-cell">
                                <div className="flex flex-wrap gap-1">
                                  {Object.entries(MODULE_LABELS).filter(([k]) => u.permissions?.[k]).map(([k, label]) => (
                                    <span key={k} className={cn("text-[10px] px-2 py-0.5 rounded font-medium", dm ? "bg-emerald-500/15 text-emerald-300" : "bg-emerald-100 text-emerald-700")}>
                                      {label}
                                    </span>
                                  ))}
                                  {Object.entries(MODULE_LABELS).filter(([k]) => !u.permissions?.[k]).length === Object.keys(MODULE_LABELS).length && (
                                    <span className={cn("text-[10px] px-2 py-0.5 rounded font-medium", dm ? "text-slate-500" : "text-slate-400")}>Sin módulos</span>
                                  )}
                                </div>
                              </td>
                              {/* Acciones */}
                              <td className="px-5 py-3.5 text-right">
                                <div className="flex items-center justify-end gap-1">
                                  <button
                                    onClick={() => setCopiedCreds({ name: u.name, email: u.email, password: '(usa la contraseña asignada)' })}
                                    title="Ver/copiar credenciales"
                                    className={cn("p-1.5 rounded-lg transition-colors", dm ? "text-slate-500 hover:text-amber-300 hover:bg-amber-500/10" : "text-slate-400 hover:text-amber-600 hover:bg-amber-50")}
                                  >
                                    <Copy className="w-4 h-4" />
                                  </button>
                                  <button
                                    onClick={() => openEditUser(u)}
                                    title="Editar usuario"
                                    className={cn("p-1.5 rounded-lg transition-colors", dm ? "text-slate-500 hover:text-indigo-300 hover:bg-indigo-500/10" : "text-slate-400 hover:text-indigo-600 hover:bg-indigo-50")}
                                  >
                                    <Edit2 className="w-4 h-4" />
                                  </button>
                                  <button
                                    onClick={() => handleDeleteBusinessUser(u.id)}
                                    title="Eliminar usuario"
                                    className={cn("p-1.5 rounded-lg transition-colors", dm ? "text-slate-500 hover:text-rose-400 hover:bg-rose-500/10" : "text-slate-400 hover:text-rose-600 hover:bg-rose-50")}
                                  >
                                    <Trash2 className="w-4 h-4" />
                                  </button>
                                </div>
                              </td>
                            </tr>
                          ))}
                      </tbody>
                    </table>
                    <div className={cn("px-5 py-2.5 border-t text-xs", dm ? "border-slate-700 text-slate-500" : "border-slate-100 text-slate-400")}>
                      {businessUsers.length} usuario{businessUsers.length !== 1 ? 's' : ''} del sistema
                    </div>
                  </div>
                )}

                {/* Info card */}
                <div className={cn("mt-6 p-4 rounded-xl border flex gap-3", dm ? "border-slate-700 bg-slate-800/40" : "border-blue-100 bg-blue-50")}>
                  <Lock className={cn("w-4 h-4 shrink-0 mt-0.5", dm ? "text-blue-400" : "text-blue-500")} />
                  <div>
                    <p className={cn("text-sm font-medium", dm ? "text-blue-300" : "text-blue-700")}>Cómo funcionan los usuarios del sistema</p>
                    <p className={cn("text-xs mt-1 leading-relaxed", dm ? "text-slate-400" : "text-slate-500")}>
                      Cada usuario inicia sesión con su propio email y contraseña. Accede a los datos de tu negocio (leads, calendario, etc.) pero solo a los módulos que le asignes. No pueden modificar la configuración del negocio ni crear otros usuarios.
                    </p>
                  </div>
                </div>
              </div>
            )}

            {/* ── Menús Interactivos ─────────────────────────────────────────── */}
            {activeTab === "Menús Interactivos" && (
              <div className="space-y-6">
                <div className="flex items-center justify-between">
                  <div>
                    <h2 className={cn("text-xl font-semibold", dm ? "text-white" : "text-slate-900")}>Menús Interactivos WhatsApp</h2>
                    <p className={cn("text-sm mt-1", dm ? "text-slate-400" : "text-slate-500")}>
                      Configura listas y botones interactivos que el agente enviará en WhatsApp según el contexto.
                    </p>
                  </div>
                  <button
                    onClick={() => { setEditingMenu(null); setMenuForm(emptyMenuForm); setShowMenuModal(true); }}
                    className="flex items-center gap-2 px-4 py-2 bg-indigo-600 hover:bg-indigo-500 text-white text-sm font-medium rounded-xl transition-colors"
                  >
                    <Plus className="w-4 h-4" /> Nuevo menú
                  </button>
                </div>

                {/* Info card */}
                <div className={cn("p-4 rounded-xl border flex gap-3", dm ? "border-indigo-500/30 bg-indigo-500/10" : "border-indigo-100 bg-indigo-50")}>
                  <MessageSquare className={cn("w-4 h-4 shrink-0 mt-0.5", dm ? "text-indigo-400" : "text-indigo-600")} />
                  <div className="text-sm space-y-1">
                    <p className={cn("font-medium", dm ? "text-indigo-300" : "text-indigo-700")}>¿Cómo funciona?</p>
                    <p className={cn(dm ? "text-slate-400" : "text-slate-600")}>
                      <strong>Lista</strong> (hasta 10 opciones): muestra un menú desplegable. Ideal para opciones de servicio.<br />
                      <strong>Botones</strong> (hasta 3): botones visibles directamente en el chat. Ideal para Sí/No, confirmaciones.<br />
                      <strong>Disparadores</strong>: primer mensaje del cliente, palabra clave específica, o siempre.
                    </p>
                    <p className={cn("text-xs", dm ? "text-slate-500" : "text-slate-400")}>
                      El agente también puede enviar un menú escribiendo <code className="bg-black/10 px-1 rounded">MOSTRAR_MENU:id</code> en su respuesta.
                    </p>
                  </div>
                </div>

                {/* Menu list */}
                {menusLoading ? (
                  <div className="flex items-center justify-center py-12">
                    <RefreshCw className={cn("w-5 h-5 animate-spin", dm ? "text-slate-500" : "text-slate-400")} />
                  </div>
                ) : interactiveMenus.length === 0 ? (
                  <div className={cn("rounded-xl border-2 border-dashed p-12 text-center", dm ? "border-slate-700" : "border-slate-200")}>
                    <MessageSquare className={cn("w-8 h-8 mx-auto mb-3", dm ? "text-slate-600" : "text-slate-300")} />
                    <p className={cn("font-medium", dm ? "text-slate-400" : "text-slate-500")}>Sin menús configurados</p>
                    <p className={cn("text-sm mt-1", dm ? "text-slate-500" : "text-slate-400")}>Crea tu primer menú interactivo para WhatsApp.</p>
                  </div>
                ) : (
                  <div className="space-y-3">
                    {interactiveMenus.map((menu: any) => (
                      <div key={menu.id} className={cn("rounded-xl border p-4", dm ? "border-slate-700 bg-slate-800/40" : "border-slate-200 bg-white")}>
                        <div className="flex items-start gap-3">
                          <div className={cn("p-2 rounded-lg shrink-0", menu.type === 'buttons' ? (dm ? "bg-emerald-500/20" : "bg-emerald-50") : (dm ? "bg-indigo-500/20" : "bg-indigo-50"))}>
                            {menu.type === 'buttons'
                              ? <List className={cn("w-4 h-4", dm ? "text-emerald-400" : "text-emerald-600")} />
                              : <MessageSquare className={cn("w-4 h-4", dm ? "text-indigo-400" : "text-indigo-600")} />}
                          </div>
                          <div className="flex-1 min-w-0">
                            <div className="flex items-center gap-2 flex-wrap">
                              <span className={cn("font-medium text-sm", dm ? "text-white" : "text-slate-900")}>{menu.name}</span>
                              <span className={cn("text-xs px-2 py-0.5 rounded-full font-medium", menu.type === 'buttons' ? (dm ? "bg-emerald-500/20 text-emerald-300" : "bg-emerald-100 text-emerald-700") : (dm ? "bg-indigo-500/20 text-indigo-300" : "bg-indigo-100 text-indigo-700"))}>
                                {menu.type === 'buttons' ? 'Botones' : 'Lista'}
                              </span>
                              <span className={cn("text-xs px-2 py-0.5 rounded-full", dm ? "bg-slate-700 text-slate-400" : "bg-slate-100 text-slate-500")}>
                                {menu.trigger_type === 'first_message' ? 'Primer mensaje' : menu.trigger_type === 'keyword' ? `Palabra: "${menu.trigger_value}"` : 'Siempre'}
                              </span>
                              <span className={cn("text-xs px-2 py-0.5 rounded-full", menu.enabled ? (dm ? "bg-emerald-500/20 text-emerald-300" : "bg-emerald-100 text-emerald-700") : (dm ? "bg-slate-700 text-slate-500" : "bg-slate-100 text-slate-400"))}>
                                {menu.enabled ? 'Activo' : 'Inactivo'}
                              </span>
                            </div>
                            <p className={cn("text-xs mt-1 truncate", dm ? "text-slate-400" : "text-slate-500")}>{menu.body_text}</p>
                            <div className="flex flex-wrap gap-1 mt-2">
                              {(menu.options || []).map((opt: any, i: number) => (
                                <span key={i} className={cn("text-xs px-2 py-0.5 rounded-md border", dm ? "border-slate-600 text-slate-300 bg-slate-700/50" : "border-slate-200 text-slate-600 bg-slate-50")}>
                                  {opt.title}
                                </span>
                              ))}
                            </div>
                          </div>
                          <div className="flex items-center gap-1 shrink-0">
                            <button
                              onClick={() => api.updateInteractiveMenu(menu.id, { enabled: !menu.enabled }).then(() => api.getInteractiveMenus().then(setInteractiveMenus))}
                              className={cn("p-1.5 rounded-lg transition-colors text-xs", menu.enabled ? (dm ? "text-emerald-400 hover:bg-emerald-500/10" : "text-emerald-600 hover:bg-emerald-50") : (dm ? "text-slate-500 hover:bg-slate-700" : "text-slate-400 hover:bg-slate-100"))}
                              title={menu.enabled ? 'Desactivar' : 'Activar'}
                            >
                              {menu.enabled ? <ToggleRight className="w-4 h-4" /> : <ToggleLeft className="w-4 h-4" />}
                            </button>
                            <button
                              onClick={() => {
                                setEditingMenu(menu);
                                setMenuForm({
                                  name: menu.name, type: menu.type,
                                  trigger_type: menu.trigger_type, trigger_value: menu.trigger_value || '',
                                  header_text: menu.header_text || '', body_text: menu.body_text,
                                  footer_text: menu.footer_text || '', button_label: menu.button_label || 'Elige una opción',
                                  options: menu.options?.length ? menu.options : [{ id: 'op1', title: '', description: '' }],
                                  enabled: !!menu.enabled,
                                });
                                setShowMenuModal(true);
                              }}
                              className={cn("p-1.5 rounded-lg transition-colors", dm ? "text-slate-400 hover:bg-slate-700" : "text-slate-400 hover:bg-slate-100")}
                            >
                              <Edit2 className="w-4 h-4" />
                            </button>
                            <button
                              onClick={async () => {
                                if (!confirm(`¿Eliminar el menú "${menu.name}"?`)) return;
                                await api.deleteInteractiveMenu(menu.id);
                                setInteractiveMenus(ms => ms.filter(m => m.id !== menu.id));
                              }}
                              className={cn("p-1.5 rounded-lg transition-colors", dm ? "text-slate-500 hover:text-rose-400 hover:bg-rose-500/10" : "text-slate-400 hover:text-rose-600 hover:bg-rose-50")}
                            >
                              <Trash2 className="w-4 h-4" />
                            </button>
                          </div>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            )}

          </div>
        </div>{/* end flex overflow-hidden */}
      </div>

      {/* Interactive Menu Modal */}
      {showMenuModal && (
        <div className="fixed inset-0 bg-black/60 backdrop-blur-sm flex items-center justify-center z-50 p-4">
          <div className={cn("w-full max-w-2xl rounded-2xl shadow-2xl border", dm ? "bg-slate-900 border-slate-700" : "bg-white border-slate-200")}>
            <div className={cn("px-6 py-4 border-b flex justify-between items-center", dm ? "border-slate-800" : "border-slate-100")}>
              <div>
                <h3 className={cn("font-semibold text-lg", dm ? "text-white" : "text-slate-900")}>
                  {editingMenu ? 'Editar menú interactivo' : 'Nuevo menú interactivo'}
                </h3>
                <p className={cn("text-xs mt-0.5", dm ? "text-slate-400" : "text-slate-500")}>
                  Se enviará por WhatsApp como mensaje interactivo nativo
                </p>
              </div>
              <button onClick={() => setShowMenuModal(false)} className={cn("p-1.5 rounded-lg transition-colors", dm ? "text-slate-400 hover:bg-slate-800" : "text-slate-400 hover:bg-slate-100")}>
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-6 space-y-5 max-h-[75vh] overflow-y-auto">
              {/* Name + Type */}
              <div className="grid grid-cols-2 gap-4">
                <div>
                  <label className={cn("block text-sm font-medium mb-1.5", dm ? "text-slate-300" : "text-slate-700")}>Nombre del menú *</label>
                  <input value={menuForm.name} onChange={e => setMenuForm(f => ({ ...f, name: e.target.value }))} placeholder="Ej: Menú bienvenida" className={inputCls} />
                </div>
                <div>
                  <label className={cn("block text-sm font-medium mb-1.5", dm ? "text-slate-300" : "text-slate-700")}>Tipo *</label>
                  <select value={menuForm.type} onChange={e => setMenuForm(f => ({ ...f, type: e.target.value as 'list' | 'buttons', options: [{ id: 'op1', title: '', description: '' }] }))} className={cn(inputCls, "cursor-pointer")}>
                    <option value="list">Lista (hasta 10 opciones)</option>
                    <option value="buttons">Botones (hasta 3)</option>
                  </select>
                </div>
              </div>

              {/* Trigger */}
              <div className="grid grid-cols-2 gap-4">
                <div>
                  <label className={cn("block text-sm font-medium mb-1.5", dm ? "text-slate-300" : "text-slate-700")}>Disparador *</label>
                  <select value={menuForm.trigger_type} onChange={e => setMenuForm(f => ({ ...f, trigger_type: e.target.value, trigger_value: '' }))} className={cn(inputCls, "cursor-pointer")}>
                    <option value="first_message">Primer mensaje del cliente</option>
                    <option value="keyword">Palabra clave</option>
                    <option value="always">Siempre (cada mensaje)</option>
                  </select>
                </div>
                {menuForm.trigger_type === 'keyword' && (
                  <div>
                    <label className={cn("block text-sm font-medium mb-1.5", dm ? "text-slate-300" : "text-slate-700")}>Palabras clave</label>
                    <input value={menuForm.trigger_value} onChange={e => setMenuForm(f => ({ ...f, trigger_value: e.target.value }))} placeholder="hola, menú, opciones (separadas por coma)" className={inputCls} />
                  </div>
                )}
              </div>

              {/* Header + Body + Footer */}
              <div>
                <label className={cn("block text-sm font-medium mb-1.5", dm ? "text-slate-300" : "text-slate-700")}>Encabezado <span className={cn("font-normal text-xs", dm ? "text-slate-500" : "text-slate-400")}>(opcional, máx 60 caracteres)</span></label>
                <input value={menuForm.header_text} onChange={e => setMenuForm(f => ({ ...f, header_text: e.target.value.slice(0, 60) }))} placeholder="Ej: Bienvenido a Andes Retail" className={inputCls} maxLength={60} />
              </div>
              <div>
                <label className={cn("block text-sm font-medium mb-1.5", dm ? "text-slate-300" : "text-slate-700")}>Texto del mensaje *</label>
                <textarea value={menuForm.body_text} onChange={e => setMenuForm(f => ({ ...f, body_text: e.target.value.slice(0, 1024) }))} rows={3} placeholder="Ej: Hola, soy Celeste. ¿En qué te puedo ayudar hoy? Elige una opción." className={cn(inputCls, "resize-none")} maxLength={1024} />
                <p className={cn("text-xs mt-1", dm ? "text-slate-500" : "text-slate-400")}>{menuForm.body_text.length}/1024</p>
              </div>
              <div>
                <label className={cn("block text-sm font-medium mb-1.5", dm ? "text-slate-300" : "text-slate-700")}>Pie de página <span className={cn("font-normal text-xs", dm ? "text-slate-500" : "text-slate-400")}>(opcional, máx 60 caracteres)</span></label>
                <input value={menuForm.footer_text} onChange={e => setMenuForm(f => ({ ...f, footer_text: e.target.value.slice(0, 60) }))} placeholder="Ej: Powered by Sellia" className={inputCls} maxLength={60} />
              </div>
              {menuForm.type === 'list' && (
                <div>
                  <label className={cn("block text-sm font-medium mb-1.5", dm ? "text-slate-300" : "text-slate-700")}>Etiqueta del botón <span className={cn("font-normal text-xs", dm ? "text-slate-500" : "text-slate-400")}>(máx 20 caracteres)</span></label>
                  <input value={menuForm.button_label} onChange={e => setMenuForm(f => ({ ...f, button_label: e.target.value.slice(0, 20) }))} placeholder="Elige una opción" className={inputCls} maxLength={20} />
                </div>
              )}

              {/* Options */}
              <div>
                <div className="flex items-center justify-between mb-2">
                  <label className={cn("block text-sm font-medium", dm ? "text-slate-300" : "text-slate-700")}>
                    Opciones * <span className={cn("font-normal text-xs", dm ? "text-slate-500" : "text-slate-400")}>
                      ({menuForm.options.length}/{menuForm.type === 'buttons' ? 3 : 10})
                    </span>
                  </label>
                  {menuForm.options.length < (menuForm.type === 'buttons' ? 3 : 10) && (
                    <button
                      onClick={() => setMenuForm(f => ({
                        ...f,
                        options: [...f.options, { id: `op${Date.now()}`, title: '', description: '' }],
                      }))}
                      className={cn("text-xs flex items-center gap-1 px-2 py-1 rounded-lg transition-colors", dm ? "text-indigo-400 hover:bg-indigo-500/10" : "text-indigo-600 hover:bg-indigo-50")}
                    >
                      <Plus className="w-3 h-3" /> Agregar opción
                    </button>
                  )}
                </div>
                <div className="space-y-2">
                  {menuForm.options.map((opt, i) => (
                    <div key={opt.id} className={cn("flex gap-2 items-start p-3 rounded-lg border", dm ? "border-slate-700 bg-slate-800/30" : "border-slate-200 bg-slate-50")}>
                      <div className="flex-1 space-y-2">
                        <input
                          value={opt.title}
                          onChange={e => setMenuForm(f => ({ ...f, options: f.options.map((o, j) => j === i ? { ...o, title: e.target.value.slice(0, 24) } : o) }))}
                          placeholder={`Opción ${i + 1} (máx 24 caracteres)`}
                          className={inputCls}
                          maxLength={24}
                        />
                        {menuForm.type === 'list' && (
                          <input
                            value={opt.description || ''}
                            onChange={e => setMenuForm(f => ({ ...f, options: f.options.map((o, j) => j === i ? { ...o, description: e.target.value.slice(0, 72) } : o) }))}
                            placeholder="Descripción opcional (máx 72 caracteres)"
                            className={inputCls}
                            maxLength={72}
                          />
                        )}
                      </div>
                      <button
                        disabled={menuForm.options.length <= 1}
                        onClick={() => setMenuForm(f => ({ ...f, options: f.options.filter((_, j) => j !== i) }))}
                        className={cn("p-1.5 rounded-lg transition-colors mt-1", dm ? "text-slate-500 hover:text-rose-400 disabled:opacity-30" : "text-slate-400 hover:text-rose-600 disabled:opacity-30")}
                      >
                        <X className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  ))}
                </div>
              </div>

              {/* Enabled */}
              <div className="flex items-center gap-3">
                <button onClick={() => setMenuForm(f => ({ ...f, enabled: !f.enabled }))} className={cn("flex items-center gap-2 text-sm transition-colors", menuForm.enabled ? (dm ? "text-emerald-400" : "text-emerald-600") : (dm ? "text-slate-500" : "text-slate-400"))}>
                  {menuForm.enabled ? <ToggleRight className="w-5 h-5" /> : <ToggleLeft className="w-5 h-5" />}
                  {menuForm.enabled ? 'Activo' : 'Inactivo'}
                </button>
              </div>
            </div>

            <div className={cn("flex justify-end gap-3 px-6 py-4 border-t", dm ? "border-slate-800 bg-slate-900/50" : "border-slate-100 bg-slate-50")}>
              <button onClick={() => setShowMenuModal(false)} className={cn("px-4 py-2 text-sm rounded-lg transition-colors", dm ? "text-slate-400 hover:bg-slate-800" : "text-slate-600 hover:bg-slate-100")}>
                Cancelar
              </button>
              <button
                onClick={async () => {
                  if (!menuForm.name || !menuForm.body_text || menuForm.options.some(o => !o.title)) {
                    showMsg('Completa el nombre, el texto y todos los títulos de las opciones.', false); return;
                  }
                  // Ensure option IDs are unique
                  const opts = menuForm.options.map((o, i) => ({ ...o, id: o.id || `opt_${i + 1}` }));
                  setMenuSaving(true);
                  try {
                    if (editingMenu) {
                      await api.updateInteractiveMenu(editingMenu.id, { ...menuForm, options: opts });
                    } else {
                      await api.createInteractiveMenu({ ...menuForm, options: opts } as any);
                    }
                    const updated = await api.getInteractiveMenus();
                    setInteractiveMenus(updated);
                    setShowMenuModal(false);
                    showMsg(editingMenu ? 'Menú actualizado.' : 'Menú creado correctamente.');
                  } catch (e: any) {
                    showMsg(e.message || 'Error al guardar', false);
                  } finally {
                    setMenuSaving(false);
                  }
                }}
                disabled={menuSaving}
                className="px-5 py-2 bg-indigo-600 hover:bg-indigo-500 text-white text-sm font-medium rounded-lg transition-colors disabled:opacity-50 flex items-center gap-2"
              >
                {menuSaving ? <RefreshCw className="w-4 h-4 animate-spin" /> : <Save className="w-4 h-4" />}
                {editingMenu ? 'Guardar cambios' : 'Crear menú'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Invite Modal */}
      {showInviteModal && (
        <div className="fixed inset-0 bg-black/50 backdrop-blur-sm flex items-center justify-center z-50 p-4">
          <div className={cn("w-full max-w-md rounded-2xl shadow-2xl border", dm ? "bg-slate-900 border-slate-700" : "bg-white border-slate-200")}>
            <div className={cn("px-6 py-4 border-b flex justify-between items-center", dm ? "border-slate-800" : "border-slate-100")}>
              <h3 className={cn("font-semibold text-lg", dm ? "text-white" : "text-slate-900")}>Invitar miembro</h3>
              <button onClick={() => setShowInviteModal(false)} className={cn("p-1.5 rounded-lg transition-colors", dm ? "text-slate-400 hover:bg-slate-800" : "text-slate-400 hover:bg-slate-100")}>
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="p-6 space-y-4">
              <div>
                <label className={cn("block text-sm font-medium mb-1.5", dm ? "text-slate-300" : "text-slate-700")}>Nombre</label>
                <input value={inviteName} onChange={e => setInviteName(e.target.value)} placeholder="Nombre del miembro" className={inputCls} />
              </div>
              <div>
                <label className={cn("block text-sm font-medium mb-1.5", dm ? "text-slate-300" : "text-slate-700")}>Email *</label>
                <input type="email" value={inviteEmail} onChange={e => setInviteEmail(e.target.value)} placeholder="email@empresa.com" className={inputCls} />
              </div>
              <div>
                <label className={cn("block text-sm font-medium mb-1.5", dm ? "text-slate-300" : "text-slate-700")}>Rol</label>
                <select value={inviteRole} onChange={e => setInviteRole(e.target.value)} className={selectCls}>
                  <option value="Admin">Admin</option>
                  <option value="Ventas">Ventas</option>
                  <option value="Marketing">Marketing</option>
                  <option value="Soporte">Soporte</option>
                </select>
              </div>
            </div>
            <div className={cn("flex justify-end gap-3 px-6 py-4 border-t", dm ? "border-slate-800 bg-slate-900/50" : "border-slate-100 bg-slate-50")}>
              <button onClick={() => setShowInviteModal(false)} className={cn("px-4 py-2 text-sm rounded-lg transition-colors", dm ? "text-slate-400 hover:bg-slate-800" : "text-slate-600 hover:bg-slate-100")}>
                Cancelar
              </button>
              <button onClick={handleInvite} disabled={inviteSaving} className="px-5 py-2 bg-indigo-600 hover:bg-indigo-500 text-white text-sm font-medium rounded-lg transition-colors disabled:opacity-50 flex items-center gap-2">
                {inviteSaving ? <RefreshCw className="w-4 h-4 animate-spin" /> : <Plus className="w-4 h-4" />}
                Invitar
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Create / Edit Business User Modal */}
      {showCreateUser && (
        <div className="fixed inset-0 bg-black/60 backdrop-blur-sm flex items-center justify-center z-50 p-4">
          <div className={cn("w-full max-w-lg rounded-2xl shadow-2xl border", dm ? "bg-slate-900 border-slate-700" : "bg-white border-slate-200")}>
            <div className={cn("px-6 py-4 border-b flex justify-between items-center", dm ? "border-slate-800" : "border-slate-100")}>
              <div>
                <h3 className={cn("font-semibold text-lg", dm ? "text-white" : "text-slate-900")}>
                  {editingUser ? 'Editar Usuario' : 'Crear Usuario del Sistema'}
                </h3>
                <p className={cn("text-xs mt-0.5", dm ? "text-slate-400" : "text-slate-500")}>
                  {editingUser ? `Editando: ${editingUser.email}` : 'El usuario podrá iniciar sesión con estas credenciales'}
                </p>
              </div>
              <button onClick={() => setShowCreateUser(false)} className={cn("p-1.5 rounded-lg transition-colors", dm ? "text-slate-400 hover:bg-slate-800" : "text-slate-400 hover:bg-slate-100")}>
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="p-6 space-y-4 max-h-[70vh] overflow-y-auto">
              {/* Name + Label */}
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className={cn("block text-sm font-medium mb-1.5", dm ? "text-slate-300" : "text-slate-700")}>Nombre *</label>
                  <input
                    value={buForm.name}
                    onChange={e => setBuForm(f => ({ ...f, name: e.target.value }))}
                    placeholder="Nombre del usuario"
                    className={inputCls}
                  />
                </div>
                <div>
                  <label className={cn("block text-sm font-medium mb-1.5", dm ? "text-slate-300" : "text-slate-700")}>Rol / Cargo</label>
                  <input
                    value={buForm.member_label}
                    onChange={e => setBuForm(f => ({ ...f, member_label: e.target.value }))}
                    placeholder="ej: Vendedor, Soporte"
                    className={inputCls}
                  />
                </div>
              </div>
              {/* Email */}
              <div>
                <label className={cn("block text-sm font-medium mb-1.5", dm ? "text-slate-300" : "text-slate-700")}>Email *</label>
                <input
                  type="email"
                  value={buForm.email}
                  onChange={e => setBuForm(f => ({ ...f, email: e.target.value }))}
                  placeholder="email@empresa.com"
                  className={inputCls}
                />
              </div>
              {/* Password */}
              <div>
                <label className={cn("block text-sm font-medium mb-1.5", dm ? "text-slate-300" : "text-slate-700")}>
                  Contraseña {editingUser ? '(dejar vacío para no cambiar)' : '*'}
                </label>
                <div className="flex gap-2">
                  <div className="relative flex-1">
                    <input
                      type={showPassword ? 'text' : 'password'}
                      value={buForm.password}
                      onChange={e => setBuForm(f => ({ ...f, password: e.target.value }))}
                      placeholder={editingUser ? 'Nueva contraseña (opcional)' : 'Mínimo 6 caracteres'}
                      className={cn(inputCls, "pr-10")}
                    />
                    <button
                      type="button"
                      onClick={() => setShowPassword(v => !v)}
                      className={cn("absolute right-3 top-1/2 -translate-y-1/2", dm ? "text-slate-400 hover:text-white" : "text-slate-400 hover:text-slate-700")}
                    >
                      {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                    </button>
                  </div>
                  <button
                    type="button"
                    onClick={() => { const p = generatePassword(); setBuForm(f => ({ ...f, password: p })); setShowPassword(true); }}
                    title="Generar contraseña segura"
                    className={cn("px-3 py-2 rounded-xl border text-sm transition-colors shrink-0", dm ? "border-slate-600 text-slate-300 hover:bg-slate-700" : "border-slate-200 text-slate-600 hover:bg-slate-100")}
                  >
                    <RefreshCw className="w-4 h-4" />
                  </button>
                </div>
              </div>
              {/* Permissions */}
              <div>
                <label className={cn("block text-sm font-medium mb-2.5", dm ? "text-slate-300" : "text-slate-700")}>Módulos con acceso</label>
                <div className="grid grid-cols-2 gap-2">
                  {Object.entries(MODULE_LABELS).map(([key, label]) => (
                    <button
                      key={key}
                      type="button"
                      onClick={() => setBuForm(f => ({ ...f, permissions: { ...f.permissions, [key]: !f.permissions[key as keyof typeof f.permissions] } }))}
                      className={cn(
                        "flex items-center gap-2.5 px-3 py-2.5 rounded-xl border text-sm font-medium transition-all text-left",
                        buForm.permissions[key as keyof typeof buForm.permissions]
                          ? dm ? "bg-indigo-500/20 border-indigo-500/50 text-indigo-300" : "bg-indigo-50 border-indigo-300 text-indigo-700"
                          : dm ? "bg-slate-800 border-slate-700 text-slate-400 hover:border-slate-600" : "bg-white border-slate-200 text-slate-500 hover:border-slate-300"
                      )}
                    >
                      <div className={cn(
                        "w-4 h-4 rounded flex items-center justify-center border shrink-0",
                        buForm.permissions[key as keyof typeof buForm.permissions]
                          ? "bg-indigo-600 border-indigo-600"
                          : dm ? "border-slate-600" : "border-slate-300"
                      )}>
                        {buForm.permissions[key as keyof typeof buForm.permissions] && (
                          <CheckCircle2 className="w-3 h-3 text-white" />
                        )}
                      </div>
                      {label}
                    </button>
                  ))}
                </div>
              </div>

              {/* Action-level permissions */}
              <div>
                <label className={cn("block text-sm font-medium mb-2.5", dm ? "text-slate-300" : "text-slate-700")}>Permisos de acción</label>
                <div className="grid grid-cols-2 gap-2">
                  {Object.entries(ACTION_LABELS).map(([key, label]) => (
                    <button
                      key={key}
                      type="button"
                      onClick={() => setBuForm(f => ({ ...f, permissions: { ...f.permissions, [key]: !f.permissions[key as keyof typeof f.permissions] } }))}
                      className={cn(
                        "flex items-center gap-2.5 px-3 py-2.5 rounded-xl border text-sm font-medium transition-all text-left",
                        buForm.permissions[key as keyof typeof buForm.permissions]
                          ? dm ? "bg-emerald-500/20 border-emerald-500/50 text-emerald-300" : "bg-emerald-50 border-emerald-300 text-emerald-700"
                          : dm ? "bg-slate-800 border-slate-700 text-slate-400 hover:border-slate-600" : "bg-white border-slate-200 text-slate-500 hover:border-slate-300"
                      )}
                    >
                      <div className={cn(
                        "w-4 h-4 rounded flex items-center justify-center border shrink-0",
                        buForm.permissions[key as keyof typeof buForm.permissions]
                          ? "bg-emerald-600 border-emerald-600"
                          : dm ? "border-slate-600" : "border-slate-300"
                      )}>
                        {buForm.permissions[key as keyof typeof buForm.permissions] && (
                          <CheckCircle2 className="w-3 h-3 text-white" />
                        )}
                      </div>
                      {label}
                    </button>
                  ))}
                </div>
              </div>
            </div>
            <div className={cn("flex justify-end gap-3 px-6 py-4 border-t", dm ? "border-slate-800 bg-slate-900/50" : "border-slate-100 bg-slate-50")}>
              <button onClick={() => setShowCreateUser(false)} className={cn("px-4 py-2 text-sm rounded-lg transition-colors", dm ? "text-slate-400 hover:bg-slate-800" : "text-slate-600 hover:bg-slate-100")}>
                Cancelar
              </button>
              <button
                onClick={handleSaveBusinessUser}
                disabled={buSaving}
                className="px-5 py-2 bg-indigo-600 hover:bg-indigo-500 text-white text-sm font-medium rounded-lg transition-colors disabled:opacity-50 flex items-center gap-2"
              >
                {buSaving ? <RefreshCw className="w-4 h-4 animate-spin" /> : editingUser ? <Save className="w-4 h-4" /> : <UserPlus className="w-4 h-4" />}
                {editingUser ? 'Guardar Cambios' : 'Crear Usuario'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Credentials Modal */}
      {copiedCreds && (
        <div className="fixed inset-0 bg-black/60 backdrop-blur-sm flex items-center justify-center z-50 p-4">
          <div className={cn("w-full max-w-sm rounded-2xl shadow-2xl border", dm ? "bg-slate-900 border-slate-700" : "bg-white border-slate-200")}>
            <div className={cn("px-6 py-4 border-b flex justify-between items-center", dm ? "border-slate-800" : "border-slate-100")}>
              <h3 className={cn("font-semibold", dm ? "text-white" : "text-slate-900")}>Credenciales del Usuario</h3>
              <button onClick={() => setCopiedCreds(null)} className={cn("p-1.5 rounded-lg transition-colors", dm ? "text-slate-400 hover:bg-slate-800" : "text-slate-400 hover:bg-slate-100")}>
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="p-6 space-y-3">
              <p className={cn("text-sm mb-4", dm ? "text-slate-400" : "text-slate-500")}>
                Comparte estas credenciales con <strong className={dm ? "text-white" : "text-slate-800"}>{copiedCreds.name}</strong> para que pueda iniciar sesión.
              </p>
              {[
                { label: 'Email', value: copiedCreds.email },
                { label: 'Contraseña', value: copiedCreds.password },
              ].map(({ label, value }) => (
                <div key={label}>
                  <p className={cn("text-xs font-medium mb-1", dm ? "text-slate-400" : "text-slate-500")}>{label}</p>
                  <div className={cn("flex items-center gap-2 px-3 py-2.5 rounded-lg border font-mono text-sm", dm ? "bg-slate-800 border-slate-700 text-white" : "bg-slate-50 border-slate-200 text-slate-800")}>
                    <span className="flex-1 select-all">{value}</span>
                    <button
                      onClick={() => { navigator.clipboard.writeText(value); showMsg(`${label} copiado.`); }}
                      className={cn("shrink-0", dm ? "text-slate-400 hover:text-white" : "text-slate-400 hover:text-slate-700")}
                    >
                      <Copy className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              ))}
              <button
                onClick={() => {
                  navigator.clipboard.writeText(`Email: ${copiedCreds.email}\nContraseña: ${copiedCreds.password}`);
                  showMsg('Credenciales copiadas al portapapeles.');
                }}
                className="w-full mt-2 py-2.5 bg-indigo-600 hover:bg-indigo-500 text-white text-sm font-medium rounded-lg transition-colors flex items-center justify-center gap-2"
              >
                <Copy className="w-4 h-4" /> Copiar todo
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Toast */}
      {toast && <Toast msg={toast.msg} ok={toast.ok} dm={dm} />}
    </div>
  );
}
