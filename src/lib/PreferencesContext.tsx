import { createContext, useContext, ReactNode, useMemo } from 'react';
import { useAuth } from './AuthContext';

// ── Locale mapping ────────────────────────────────────────────────────────────
const LOCALE_MAP: Record<string, string> = {
  es: 'es-CL',
  en: 'en-US',
  pt: 'pt-BR',
};

// ── Translation tables ────────────────────────────────────────────────────────
type LangKey = 'es' | 'en' | 'pt';

const translations: Record<LangKey, Record<string, string>> = {
  es: {
    // Nav
    dashboard: 'Dashboard',
    chats: 'Chats',
    leads: 'Leads',
    pipeline: 'Selline',
    calendar: 'Calendario',
    settings: 'Configuración',
    automations: 'Automatizaciones',
    dormantAutomation: 'ReactivIA',
    bookingReminders: 'Recordatorios',
    anuncIA: 'AnuncIA (Plus)',
    analytics: 'Reportes',
    integrations: 'Integraciones',
    broadcast: 'Envío Masivo',
    templates: 'Plantillas',
    customFields: 'Campos Personalizados',
    dripSequences: 'Secuencias Drip',
    pipelineRules: 'Reglas de Pipeline',
    leadCapture: 'Captura de Leads',
    catalog: 'Catálogo',
    // Dashboard
    panelDeControl: 'Panel de Control',
    realTimeData: 'Datos en tiempo real',
    totalLeads: 'Total Leads',
    newLeads: 'Leads Nuevos',
    closedWon: 'Cerrado Ganado',
    closedLost: 'Cerrado Perdido',
    conversionRate: 'Tasa de Conversión',
    avgResponseTime: 'Tiempo de Respuesta',
    activeLeads: 'Leads Activos',
    qualifiedLeads: 'Leads Calificados',
    monthlyGoals: 'Objetivos del Mes',
    topLossReasons: 'Top Razones de Pérdida',
    leadStatus: 'Estado de Leads',
    update: 'Actualizar',
    updating: 'Actualizando...',
    exportCSV: 'Exportar CSV',
    dateRangeToday: 'Hoy',
    dateRangeYesterday: 'Ayer',
    dateRangeLast7: 'Últimos 7 días',
    dateRangeLast30: 'Últimos 30 días',
    dateRangeThisMonth: 'Este mes',
    dormantLeadsAlert: 'sin actividad hace +',
    dormantDays: 'días',
    dormantHide: 'Ocultar',
    dormantShowAll: 'Ver todos',
    goToLeads: 'Ir a Leads',
    noUpcomingEvents: 'Sin citas próximas este mes',
    viewAgenda: 'Ver agenda →',
    viewAll: 'Ver todos →',
    noLossesRegistered: '¡Sin pérdidas registradas!',
    noLossesDesc: 'No hay leads perdidos con razón asignada',
    goalMetLabel: '✓ Meta cumplida',
    loadingGoals: 'Cargando objetivos...',
    savingGoals: 'Guardando...',
    saveGoals: 'Guardar objetivos',
    editing: 'Editando...',
    recentLeads: 'Leads Recientes',
    leadActivity: 'Actividad de Leads',
    channelDistribution: 'Canales',
    funnelTitle: 'Embudo de Ventas',
    insightsTitle: 'Insights de Audiencia',
    // Common
    save: 'Guardar',
    cancel: 'Cancelar',
    edit: 'Editar',
    delete: 'Eliminar',
    loading: 'Cargando...',
    noData: 'Sin datos',
    today: 'Hoy',
    thisMonth: 'Este mes',
    total: 'Total',
    search: 'Buscar',
    name: 'Nombre',
    channel: 'Canal',
    score: 'Score',
    status: 'Estado',
    // Status
    nuevo: 'Nuevo',
    calificado: 'Calificado',
    enNegociacion: 'En Negociación',
    cerradoGanado: 'Cerrado Ganado',
    cerradoPerdido: 'Cerrado Perdido',
    // Layout
    searchPlaceholder: 'Buscar leads por nombre...',
    leadsFound: 'Leads encontrados',
    lightMode: 'Modo claro',
    darkMode: 'Modo oscuro',
    notifications: 'Notificaciones',
    markAllRead: 'Marcar todas leídas',
    noNotifications: 'Sin notificaciones',
    myAccount: 'Mi Cuenta',
    logout: 'Cerrar Sesión',
    collapseMenu: 'Colapsar',
    expandMenu: 'Expandir menú',
    collapseMenuTitle: 'Colapsar menú',
    myCompany: 'Mi Empresa',
    // Upgrade modal
    moduleBlocked: 'Módulo bloqueado',
    moduleRequiresPlan: 'Este módulo requiere el',
    moduleOrHigher: 'o superior. Actualiza tu plan para desbloquear todas las funcionalidades.',
    moduleIncludedIn: 'Incluido en',
    upgradeNow: 'Actualizar plan',
    notNow: 'Ahora no',
    viewPlans: 'Ver planes y actualizar',
    // Chats
    leadInbox: 'Bandeja de Leads',
    searchLeadOrCompany: 'Buscar lead o empresa...',
    selectChannel: 'Seleccionar Canal',
    newLead: 'Nuevo Lead',
    filterByStatus: 'Filtrar por Estado',
    allStatuses: 'Todos',
    noChatsFound: 'No se encontraron chats que coincidan con los filtros.',
    noLeadsTitle: 'No hay leads',
    noLeadsDesc: 'Agrega un nuevo lead para comenzar a probar el agente.',
    online: 'En línea',
    simulateLead: 'Simular Lead',
    exitSimulation: 'Salir Simulación',
    activateSellia: 'Activar Sellia',
    aiActive: 'IA Activa',
    deleteChat: 'Borrar Chat',
    simulationMode: 'Modo Simulación: estás escribiendo como el lead',
    writeAsLead: 'Escribe como el cliente lead...',
    writeMessage: 'Escribe un mensaje para enviar al contacto...',
    saleClosed: '¡Venta cerrada! Esta conversación ha sido ganada exitosamente.',
    conversationLost: 'Esta conversación fue cerrada como perdida.',
    confirmPayment: 'Confirmar pago recibido y registrar reserva',
    pendingPayment: 'Pago pendiente de confirmación',
    amount: 'Monto:',
    concept: 'Concepto:',
    persons: 'personas',
    leadProfile: 'Perfil del Lead',
    leadStatusLabel: 'Estado del Lead',
    // Settings
    settingsTitle: 'Configuración',
    settingsSubtitle: 'Administra tu cuenta y preferencias de la plataforma.',
    profileTab: 'Perfil',
    securityTab: 'Seguridad',
    notificationsTab: 'Notificaciones',
    preferencesTab: 'Preferencias',
    profileInfo: 'Información del Perfil',
    profileInfoDesc: 'Actualiza tu nombre, empresa y zona horaria.',
    fullName: 'Nombre completo',
    company: 'Empresa',
    emailLabel: 'Correo Electrónico',
    emailNoChange: 'El email no se puede cambiar. Contacta a soporte.',
    timezone: 'Zona Horaria',
    saveChanges: 'Guardar Cambios',
    securityTitle: 'Seguridad',
    securityDesc: 'Cambia tu contraseña para mantener tu cuenta protegida.',
    currentPassword: 'Contraseña actual',
    newPassword: 'Nueva contraseña',
    minChars: 'Mínimo 6 caracteres',
    confirmPassword: 'Confirmar nueva contraseña',
    passwordMismatch: 'Las contraseñas no coinciden.',
    updatePassword: 'Actualizar Contraseña',
    activeSession: 'Sesión activa',
    passwordWeak: 'Muy corta',
    passwordFair: 'Débil',
    passwordModerate: 'Moderada',
    passwordStrong: 'Fuerte',
  },
  en: {
    // Nav
    dashboard: 'Dashboard',
    chats: 'Chats',
    leads: 'Leads',
    pipeline: 'Selline',
    calendar: 'Calendar',
    settings: 'Settings',
    automations: 'Automations',
    dormantAutomation: 'ReactivIA',
    bookingReminders: 'Reminders',
    anuncIA: 'AnuncIA (Plus)',
    analytics: 'Reports',
    integrations: 'Integrations',
    broadcast: 'Broadcast',
    templates: 'Templates',
    customFields: 'Custom Fields',
    dripSequences: 'Drip Sequences',
    pipelineRules: 'Pipeline Rules',
    leadCapture: 'Lead Capture',
    catalog: 'Catalog',
    // Dashboard
    panelDeControl: 'Control Panel',
    realTimeData: 'Real-time data',
    totalLeads: 'Total Leads',
    newLeads: 'New Leads',
    closedWon: 'Closed Won',
    closedLost: 'Closed Lost',
    conversionRate: 'Conversion Rate',
    avgResponseTime: 'Avg. Response Time',
    activeLeads: 'Active Leads',
    qualifiedLeads: 'Qualified Leads',
    monthlyGoals: 'Monthly Goals',
    topLossReasons: 'Top Loss Reasons',
    leadStatus: 'Lead Status',
    update: 'Refresh',
    updating: 'Refreshing...',
    exportCSV: 'Export CSV',
    dateRangeToday: 'Today',
    dateRangeYesterday: 'Yesterday',
    dateRangeLast7: 'Last 7 days',
    dateRangeLast30: 'Last 30 days',
    dateRangeThisMonth: 'This month',
    dormantLeadsAlert: 'without activity for +',
    dormantDays: 'days',
    dormantHide: 'Hide',
    dormantShowAll: 'Show all',
    goToLeads: 'Go to Leads',
    noUpcomingEvents: 'No upcoming events this month',
    viewAgenda: 'View agenda →',
    viewAll: 'View all →',
    noLossesRegistered: 'No losses registered!',
    noLossesDesc: 'No lost leads with assigned reason',
    goalMetLabel: '✓ Goal achieved',
    loadingGoals: 'Loading goals...',
    savingGoals: 'Saving...',
    saveGoals: 'Save goals',
    editing: 'Editing...',
    recentLeads: 'Recent Leads',
    leadActivity: 'Lead Activity',
    channelDistribution: 'Channels',
    funnelTitle: 'Sales Funnel',
    insightsTitle: 'Audience Insights',
    // Common
    save: 'Save',
    cancel: 'Cancel',
    edit: 'Edit',
    delete: 'Delete',
    loading: 'Loading...',
    noData: 'No data',
    today: 'Today',
    thisMonth: 'This month',
    total: 'Total',
    search: 'Search',
    name: 'Name',
    channel: 'Channel',
    score: 'Score',
    status: 'Status',
    // Status
    nuevo: 'New',
    calificado: 'Qualified',
    enNegociacion: 'In Negotiation',
    cerradoGanado: 'Closed Won',
    cerradoPerdido: 'Closed Lost',
    // Layout
    searchPlaceholder: 'Search leads by name...',
    leadsFound: 'Leads found',
    lightMode: 'Light mode',
    darkMode: 'Dark mode',
    notifications: 'Notifications',
    markAllRead: 'Mark all as read',
    noNotifications: 'No notifications',
    myAccount: 'My Account',
    logout: 'Sign Out',
    collapseMenu: 'Collapse',
    expandMenu: 'Expand menu',
    collapseMenuTitle: 'Collapse menu',
    myCompany: 'My Company',
    // Upgrade modal
    moduleBlocked: 'Module locked',
    moduleRequiresPlan: 'This module requires the',
    moduleOrHigher: 'or higher. Upgrade your plan to unlock all features.',
    moduleIncludedIn: 'Included in',
    upgradeNow: 'Upgrade plan',
    notNow: 'Not now',
    viewPlans: 'View plans and upgrade',
    // Chats
    leadInbox: 'Lead Inbox',
    searchLeadOrCompany: 'Search lead or company...',
    selectChannel: 'Select Channel',
    newLead: 'New Lead',
    filterByStatus: 'Filter by Status',
    allStatuses: 'All',
    noChatsFound: 'No chats found matching the filters.',
    noLeadsTitle: 'No leads',
    noLeadsDesc: 'Add a new lead to start testing the agent.',
    online: 'Online',
    simulateLead: 'Simulate Lead',
    exitSimulation: 'Exit Simulation',
    activateSellia: 'Activate Sellia',
    aiActive: 'AI Active',
    deleteChat: 'Delete Chat',
    simulationMode: 'Simulation Mode: you are writing as the lead',
    writeAsLead: 'Write as the lead customer...',
    writeMessage: 'Write a message to send to the contact...',
    saleClosed: 'Sale closed! This conversation has been won successfully.',
    conversationLost: 'This conversation was closed as lost.',
    confirmPayment: 'Confirm payment received and register booking',
    pendingPayment: 'Payment pending confirmation',
    amount: 'Amount:',
    concept: 'Concept:',
    persons: 'persons',
    leadProfile: 'Lead Profile',
    leadStatusLabel: 'Lead Status',
    // Settings
    settingsTitle: 'Settings',
    settingsSubtitle: 'Manage your account and platform preferences.',
    profileTab: 'Profile',
    securityTab: 'Security',
    notificationsTab: 'Notifications',
    preferencesTab: 'Preferences',
    profileInfo: 'Profile Information',
    profileInfoDesc: 'Update your name, company and timezone.',
    fullName: 'Full name',
    company: 'Company',
    emailLabel: 'Email Address',
    emailNoChange: 'Email cannot be changed. Contact support.',
    timezone: 'Timezone',
    saveChanges: 'Save Changes',
    securityTitle: 'Security',
    securityDesc: 'Change your password to keep your account protected.',
    currentPassword: 'Current password',
    newPassword: 'New password',
    minChars: 'Minimum 6 characters',
    confirmPassword: 'Confirm new password',
    passwordMismatch: 'Passwords do not match.',
    updatePassword: 'Update Password',
    activeSession: 'Active session',
    passwordWeak: 'Too short',
    passwordFair: 'Weak',
    passwordModerate: 'Moderate',
    passwordStrong: 'Strong',
  },
  pt: {
    // Nav
    dashboard: 'Painel',
    chats: 'Chats',
    leads: 'Leads',
    pipeline: 'Selline',
    calendar: 'Calendário',
    settings: 'Configurações',
    automations: 'Automações',
    dormantAutomation: 'ReactivIA',
    bookingReminders: 'Lembretes',
    anuncIA: 'AnuncIA (Plus)',
    analytics: 'Relatórios',
    integrations: 'Integrações',
    broadcast: 'Envio em Massa',
    templates: 'Modelos',
    customFields: 'Campos Personalizados',
    dripSequences: 'Sequências Drip',
    pipelineRules: 'Regras de Pipeline',
    leadCapture: 'Captura de Leads',
    catalog: 'Catálogo',
    // Dashboard
    panelDeControl: 'Painel de Controle',
    realTimeData: 'Dados em tempo real',
    totalLeads: 'Total de Leads',
    newLeads: 'Novos Leads',
    closedWon: 'Fechado Ganho',
    closedLost: 'Fechado Perdido',
    conversionRate: 'Taxa de Conversão',
    avgResponseTime: 'Tempo de Resposta',
    activeLeads: 'Leads Ativos',
    qualifiedLeads: 'Leads Qualificados',
    monthlyGoals: 'Metas do Mês',
    topLossReasons: 'Principais Motivos de Perda',
    leadStatus: 'Status dos Leads',
    update: 'Atualizar',
    updating: 'Atualizando...',
    exportCSV: 'Exportar CSV',
    dateRangeToday: 'Hoje',
    dateRangeYesterday: 'Ontem',
    dateRangeLast7: 'Últimos 7 dias',
    dateRangeLast30: 'Últimos 30 dias',
    dateRangeThisMonth: 'Este mês',
    dormantLeadsAlert: 'sem atividade há +',
    dormantDays: 'dias',
    dormantHide: 'Ocultar',
    dormantShowAll: 'Ver todos',
    goToLeads: 'Ir para Leads',
    noUpcomingEvents: 'Sem compromissos próximos este mês',
    viewAgenda: 'Ver agenda →',
    viewAll: 'Ver todos →',
    noLossesRegistered: 'Sem perdas registradas!',
    noLossesDesc: 'Nenhum lead perdido com motivo atribuído',
    goalMetLabel: '✓ Meta alcançada',
    loadingGoals: 'Carregando metas...',
    savingGoals: 'Salvando...',
    saveGoals: 'Salvar metas',
    editing: 'Editando...',
    recentLeads: 'Leads Recentes',
    leadActivity: 'Atividade de Leads',
    channelDistribution: 'Canais',
    funnelTitle: 'Funil de Vendas',
    insightsTitle: 'Insights de Audiência',
    // Common
    save: 'Salvar',
    cancel: 'Cancelar',
    edit: 'Editar',
    delete: 'Excluir',
    loading: 'Carregando...',
    noData: 'Sem dados',
    today: 'Hoje',
    thisMonth: 'Este mês',
    total: 'Total',
    search: 'Buscar',
    name: 'Nome',
    channel: 'Canal',
    score: 'Pontuação',
    status: 'Status',
    // Status
    nuevo: 'Novo',
    calificado: 'Qualificado',
    enNegociacion: 'Em Negociação',
    cerradoGanado: 'Fechado Ganho',
    cerradoPerdido: 'Fechado Perdido',
    // Layout
    searchPlaceholder: 'Buscar leads por nome...',
    leadsFound: 'Leads encontrados',
    lightMode: 'Modo claro',
    darkMode: 'Modo escuro',
    notifications: 'Notificações',
    markAllRead: 'Marcar todas como lidas',
    noNotifications: 'Sem notificações',
    myAccount: 'Minha Conta',
    logout: 'Sair',
    collapseMenu: 'Recolher',
    expandMenu: 'Expandir menu',
    collapseMenuTitle: 'Recolher menu',
    myCompany: 'Minha Empresa',
    // Upgrade modal
    moduleBlocked: 'Módulo bloqueado',
    moduleRequiresPlan: 'Este módulo requer o',
    moduleOrHigher: 'ou superior. Atualize seu plano para desbloquear todos os recursos.',
    moduleIncludedIn: 'Incluído no',
    upgradeNow: 'Atualizar plano',
    notNow: 'Agora não',
    viewPlans: 'Ver planos e atualizar',
    // Chats
    leadInbox: 'Caixa de Leads',
    searchLeadOrCompany: 'Buscar lead ou empresa...',
    selectChannel: 'Selecionar Canal',
    newLead: 'Novo Lead',
    filterByStatus: 'Filtrar por Status',
    allStatuses: 'Todos',
    noChatsFound: 'Nenhum chat encontrado com os filtros.',
    noLeadsTitle: 'Sem leads',
    noLeadsDesc: 'Adicione um novo lead para começar a testar o agente.',
    online: 'Online',
    simulateLead: 'Simular Lead',
    exitSimulation: 'Sair da Simulação',
    activateSellia: 'Ativar Sellia',
    aiActive: 'IA Ativa',
    deleteChat: 'Excluir Chat',
    simulationMode: 'Modo Simulação: você está escrevendo como o lead',
    writeAsLead: 'Escreva como o lead...',
    writeMessage: 'Escreva uma mensagem para enviar ao contato...',
    saleClosed: 'Venda fechada! Esta conversa foi ganha com sucesso.',
    conversationLost: 'Esta conversa foi encerrada como perdida.',
    confirmPayment: 'Confirmar pagamento recebido e registrar reserva',
    pendingPayment: 'Pagamento pendente de confirmação',
    amount: 'Valor:',
    concept: 'Conceito:',
    persons: 'pessoas',
    leadProfile: 'Perfil do Lead',
    leadStatusLabel: 'Status do Lead',
    // Settings
    settingsTitle: 'Configurações',
    settingsSubtitle: 'Gerencie sua conta e preferências da plataforma.',
    profileTab: 'Perfil',
    securityTab: 'Segurança',
    notificationsTab: 'Notificações',
    preferencesTab: 'Preferências',
    profileInfo: 'Informações do Perfil',
    profileInfoDesc: 'Atualize seu nome, empresa e fuso horário.',
    fullName: 'Nome completo',
    company: 'Empresa',
    emailLabel: 'E-mail',
    emailNoChange: 'O e-mail não pode ser alterado. Contate o suporte.',
    timezone: 'Fuso Horário',
    saveChanges: 'Salvar Alterações',
    securityTitle: 'Segurança',
    securityDesc: 'Altere sua senha para manter sua conta protegida.',
    currentPassword: 'Senha atual',
    newPassword: 'Nova senha',
    minChars: 'Mínimo 6 caracteres',
    confirmPassword: 'Confirmar nova senha',
    passwordMismatch: 'As senhas não coincidem.',
    updatePassword: 'Atualizar Senha',
    activeSession: 'Sessão ativa',
    passwordWeak: 'Muito curta',
    passwordFair: 'Fraca',
    passwordModerate: 'Moderada',
    passwordStrong: 'Forte',
  },
};

// ── Context types ─────────────────────────────────────────────────────────────
interface PreferencesContextType {
  language: LangKey;
  dateFormat: string;
  currency: string;
  locale: string;
  /** Translate a key to the current language */
  t: (key: string) => string;
  /** Format a date value (Date | string | number) according to user preferences */
  formatDate: (date: Date | string | number, opts?: { time?: boolean; short?: boolean }) => string;
  /** Format a monetary amount according to user preferences */
  formatCurrency: (amount: number) => string;
}

const PreferencesContext = createContext<PreferencesContextType | null>(null);

// ── Provider ──────────────────────────────────────────────────────────────────
export function PreferencesProvider({ children }: { children: ReactNode }) {
  // Fixed to Chilean Spanish — no user-configurable language/currency
  const language: LangKey = 'es';
  const dateFormat: string = 'DD/MM/YYYY';
  const currency = 'CLP';
  const locale = 'es-CL';

  const value = useMemo<PreferencesContextType>(() => {
    const t = (key: string): string => {
      const table = translations[language] ?? translations.es;
      return table[key] ?? translations.es[key] ?? key;
    };

    const formatDate = (
      raw: Date | string | number,
      opts: { time?: boolean; short?: boolean } = {}
    ): string => {
      const d = raw instanceof Date ? raw : new Date(raw);
      if (isNaN(d.getTime())) return '—';

      const pad = (n: number) => String(n).padStart(2, '0');
      const day = pad(d.getDate());
      const month = pad(d.getMonth() + 1);
      const year = String(d.getFullYear());

      let datePart: string;
      if (opts.short) {
        // Short format: use locale's abbreviated style
        datePart = d.toLocaleDateString(locale, { day: 'numeric', month: 'short' });
      } else {
        switch (dateFormat) {
          case 'MM/DD/YYYY': datePart = `${month}/${day}/${year}`; break;
          case 'YYYY-MM-DD': datePart = `${year}-${month}-${day}`; break;
          default:           datePart = `${day}/${month}/${year}`; // DD/MM/YYYY
        }
      }

      if (opts.time) {
        const time = d.toLocaleTimeString(locale, { hour: '2-digit', minute: '2-digit' });
        return `${datePart} ${time}`;
      }
      return datePart;
    };

    const formatCurrency = (amount: number): string => {
      try {
        return new Intl.NumberFormat(locale, {
          style: 'currency',
          currency,
          minimumFractionDigits: currency === 'CLP' || currency === 'COP' || currency === 'ARS' ? 0 : 2,
          maximumFractionDigits: currency === 'CLP' || currency === 'COP' || currency === 'ARS' ? 0 : 2,
        }).format(amount);
      } catch {
        return `${currency} ${amount.toLocaleString(locale)}`;
      }
    };

    return { language, dateFormat, currency, locale, t, formatDate, formatCurrency };
  }, [language, dateFormat, currency, locale]);

  return (
    <PreferencesContext.Provider value={value}>
      {children}
    </PreferencesContext.Provider>
  );
}

// ── Hook ──────────────────────────────────────────────────────────────────────
export function usePreferences() {
  const ctx = useContext(PreferencesContext);
  if (!ctx) throw new Error('usePreferences must be used within PreferencesProvider');
  return ctx;
}
