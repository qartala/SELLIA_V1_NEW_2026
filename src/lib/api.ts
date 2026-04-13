const BASE_URL = '/api';

class ApiClient {
  private token: string | null = null;

  constructor() {
    this.token = localStorage.getItem('sellia_token');
  }

  setToken(token: string) {
    this.token = token;
    localStorage.setItem('sellia_token', token);
  }

  clearToken() {
    this.token = null;
    localStorage.removeItem('sellia_token');
  }

  getToken(): string | null {
    return this.token;
  }

  isAuthenticated(): boolean {
    return !!this.token;
  }

  async request<T>(method: string, path: string, body?: any): Promise<T> {
    const headers: Record<string, string> = {
      'Content-Type': 'application/json',
    };

    if (this.token) {
      headers['Authorization'] = `Bearer ${this.token}`;
    }

    const res = await fetch(`${BASE_URL}${path}`, {
      method,
      headers,
      body: body ? JSON.stringify(body) : undefined,
    });

    if (res.status === 401) {
      this.clearToken();
      window.location.href = '/login';
      throw new Error('No autenticado');
    }

    if (!res.ok) {
      const err = await res.json().catch(() => ({ error: 'Error desconocido' }));
      throw new Error(err.error || `Error ${res.status}`);
    }

    return res.json();
  }

  // Auth
  async register(data: { email: string; password: string; name: string; company: string }) {
    const result = await this.request<{ token: string; user: any }>('POST', '/auth/register', data);
    this.setToken(result.token);
    return result;
  }

  async login(data: { email: string; password: string }) {
    const result = await this.request<{ token: string; user: any }>('POST', '/auth/login', data);
    this.setToken(result.token);
    return result;
  }

  async getMe() {
    return this.request<any>('GET', '/auth/me');
  }

  async updateProfile(data: any) {
    return this.request<any>('PUT', '/auth/profile', data);
  }

  async updateAvatar(avatar_url: string) {
    return this.request<any>('PUT', '/auth/avatar', { avatar_url });
  }

  async changePassword(data: { currentPassword: string; newPassword: string }) {
    return this.request<any>('PUT', '/auth/password', data);
  }

  // Business Users (sub-users del negocio)
  async getBusinessUsers() {
    return this.request<any[]>('GET', '/business-users');
  }

  async createBusinessUser(data: { name: string; email: string; password: string; member_label: string; permissions: Record<string, boolean> }) {
    return this.request<any>('POST', '/business-users', data);
  }

  async updateBusinessUser(id: number, data: Partial<{ name: string; email: string; password: string; member_label: string; permissions: Record<string, boolean> }>) {
    return this.request<any>('PUT', `/business-users/${id}`, data);
  }

  async deleteBusinessUser(id: number) {
    return this.request<any>('DELETE', `/business-users/${id}`);
  }

  // Leads
  async getLeads(filters?: { status?: string; channel?: string; search?: string; only_assigned?: boolean }) {
    const params = new URLSearchParams();
    if (filters?.status) params.set('status', filters.status);
    if (filters?.channel) params.set('channel', filters.channel);
    if (filters?.search) params.set('search', filters.search);
    if (filters?.only_assigned) params.set('only_assigned', 'true');
    const qs = params.toString();
    return this.request<any[]>('GET', `/leads${qs ? '?' + qs : ''}`);
  }

  async createLead(data: any) {
    return this.request<any>('POST', '/leads', data);
  }

  async getLead(id: number) {
    return this.request<any>('GET', `/leads/${id}`);
  }

  async updateLead(id: number, data: any) {
    return this.request<any>('PUT', `/leads/${id}`, data);
  }

  async deleteLead(id: number) {
    return this.request<any>('DELETE', `/leads/${id}`);
  }

  async addMessage(leadId: number, data: { role: string; content: string }) {
    return this.request<any>('POST', `/leads/${leadId}/messages`, data);
  }

  async getMessages(leadId: number) {
    return this.request<any[]>('GET', `/leads/${leadId}/messages`);
  }

  async deleteMessage(leadId: number, messageId: number) {
    return this.request<any>('DELETE', `/leads/${leadId}/messages/${messageId}`);
  }

  async updateMessage(leadId: number, messageId: number, content: string) {
    return this.request<any>('PATCH', `/leads/${leadId}/messages/${messageId}`, { content });
  }

  async verifyPayment(leadId: number) {
    return this.request<{ success: boolean; aiMessage: string; bookingCreated: boolean; waSent: boolean }>('POST', `/leads/${leadId}/verify-payment`);
  }

  async updateInsights(leadId: number, data: any) {
    return this.request<any>('PUT', `/leads/${leadId}/insights`, data);
  }

  // Campaigns
  async getCampaigns() {
    return this.request<any[]>('GET', '/campaigns');
  }

  async createCampaign(data: any) {
    return this.request<any>('POST', '/campaigns', data);
  }

  async updateCampaign(id: number, data: any) {
    return this.request<any>('PUT', `/campaigns/${id}`, data);
  }

  async deleteCampaign(id: number | string) {
    return this.request<any>('DELETE', `/campaigns/${id}`);
  }

  async bulkCreateCampaigns(campaigns: any[]) {
    return this.request<any[]>('POST', '/campaigns/bulk', { campaigns });
  }

  // Automations
  async getAutomations() {
    return this.request<any[]>('GET', '/automations');
  }

  async createAutomation(data: any) {
    return this.request<any>('POST', '/automations', data);
  }

  async updateAutomation(id: number, data: any) {
    return this.request<any>('PUT', `/automations/${id}`, data);
  }

  async deleteAutomation(id: number) {
    return this.request<any>('DELETE', `/automations/${id}`);
  }

  async deleteAllAutomations() {
    return this.request<any>('DELETE', '/automations');
  }

  // Notifications
  async getNotifications() {
    return this.request<any[]>('GET', '/notifications');
  }

  async createNotification(data: { type: string; title: string; message: string; leadId?: number }) {
    return this.request<any>('POST', '/notifications', data);
  }

  async markNotificationRead(id: number) {
    return this.request<any>('PUT', `/notifications/${id}/read`);
  }

  async markAllNotificationsRead() {
    return this.request<any>('PUT', '/notifications/read-all');
  }

  // Settings
  async getTeam() {
    return this.request<any[]>('GET', '/settings/team');
  }

  async inviteTeamMember(data: { name?: string; email: string; role: string }) {
    return this.request<any>('POST', '/settings/team', data);
  }

  async updateTeamMember(id: number, data: any) {
    return this.request<any>('PUT', `/settings/team/${id}`, data);
  }

  async getActivityLogs(filters?: { user?: string; action?: string }) {
    const params = new URLSearchParams();
    if (filters?.user) params.set('user', filters.user);
    if (filters?.action) params.set('action', filters.action);
    const qs = params.toString();
    return this.request<any[]>('GET', `/settings/activity-logs${qs ? '?' + qs : ''}`);
  }

  async getApiKeys() {
    return this.request<any[]>('GET', '/settings/api-keys');
  }

  async createApiKey(name: string) {
    return this.request<any>('POST', '/settings/api-keys', { name });
  }

  async deleteApiKey(id: number) {
    return this.request<any>('DELETE', `/settings/api-keys/${id}`);
  }

  // Integrations
  async getIntegrations() {
    return this.request<any[]>('GET', '/integrations');
  }

  async updateIntegration(id: number, data: { status?: string; config?: any }) {
    return this.request<any>('PUT', `/integrations/${id}`, data);
  }

  // Knowledge Base
  async getKnowledge() {
    return this.request<{ content: string; agentName: string; systemPrompt: string; businessHours: string; fewShotExamples: string; businessType: string; responseDelayMin: number; responseDelayMax: number; virtualMeetingsEnabled: boolean; agentObjective: string; agentObjections: string; agentRestrictions: string; crossSellingStrategy: string; upsellingStrategy: string; openaiApiKey: string; leadCaptureFields: string }>('GET', '/knowledge');
  }

  async updateKnowledge(data: { content: string; agentName?: string; systemPrompt?: string; businessHours?: string; fewShotExamples?: string; businessType?: string; responseDelayMin?: number; responseDelayMax?: number; virtualMeetingsEnabled?: boolean; agentObjective?: string; agentObjections?: string; agentRestrictions?: string; crossSellingStrategy?: string; upsellingStrategy?: string; openaiApiKey?: string; leadCaptureFields?: string }) {
    return this.request<any>('PUT', '/knowledge', data);
  }

  // AI
  async aiChat(data: { leadId?: number; messages: any[]; knowledgeBase?: string }) {
    return this.request<{ content: string; parts?: string[]; saleDetected?: boolean; humanRequested?: boolean; newStatus?: string; pagoRequerido?: any; bookingDetected?: boolean; cancellationDetected?: boolean; fileAction?: { file_name: string } | null; fileInfo?: { id: number; original_name: string; file_type: string; url_path: string; mime_type: string } | null }>('POST', '/ai/chat', data);
  }

  async aiExtractInsights(data: { messages: any[]; leadId?: number }) {
    return this.request<any>('POST', '/ai/extract-insights', data);
  }

  async aiSummarize(data: { messages: any[]; leadId?: number }) {
    return this.request<{ summary: string }>('POST', '/ai/summarize', data);
  }

  async aiAnalyzeAds(data: { text: string; historicalData?: any[] }) {
    return this.request<any>('POST', '/ai/analyze-ads', data);
  }

  async getAdAnalyses() {
    return this.request<any[]>('GET', '/ai/analyses');
  }

  async deleteAdAnalysis(id: number) {
    return this.request<any>('DELETE', `/ai/analyses/${id}`);
  }

  async deleteAllAdAnalyses() {
    return this.request<any>('DELETE', '/ai/analyses');
  }

  async getAdAlerts() {
    return this.request<any[]>('GET', '/ai/alerts');
  }

  async createAdAlert(data: { metric: string; condition: string; value: string; severity: string }) {
    return this.request<any>('POST', '/ai/alerts', data);
  }

  async deleteAdAlert(id: number) {
    return this.request<any>('DELETE', `/ai/alerts/${id}`);
  }

  // Ads
  async syncAds(data: { platform: string }) {
    return this.request<any>('POST', '/ads/sync', data);
  }

  async getMetaAdsStatus() {
    return this.request<{ connected: boolean; account_id: string | null; oauth_configured: boolean }>('GET', '/ads/meta-status');
  }

  async getMetaAdsAuthUrl() {
    return this.request<{ configured: boolean; authUrl?: string }>('GET', '/ads/meta-auth');
  }

  async connectMetaAds(data: { token: string; account_id: string }) {
    return this.request<{ success: boolean; account_id: string; account_name: string; currency: string }>('PUT', '/ads/meta-connect', data);
  }

  async pickMetaAdsAccount(account_id: string) {
    return this.request<{ success: boolean; account_id: string }>('PUT', '/ads/meta-pick-account', { account_id });
  }

  async disconnectMetaAds() {
    return this.request<{ success: boolean }>('DELETE', '/ads/meta-disconnect');
  }

  async importMetaAdsCampaigns() {
    return this.request<{ success: boolean; imported: number; message: string }>('POST', '/ads/meta-import');
  }

  // Notification Preferences
  async getNotificationPrefs() {
    return this.request<any>('GET', '/settings/notification-prefs');
  }

  async updateNotificationPrefs(data: { newLeadsEmail?: boolean; dailySummary?: boolean; billingAlerts?: boolean; pushNotifications?: boolean; bookingEmail?: boolean; saleEmail?: boolean; humanEmail?: boolean; paymentEmail?: boolean; notifyEmail?: string; newLeadNotifyEmail?: string; bookingNotifyEmail?: string; saleNotifyEmail?: string; humanNotifyEmail?: string; paymentNotifyEmail?: string }) {
    return this.request<any>('PUT', '/settings/notification-prefs', data);
  }

  // SMTP Config
  async getSmtpConfig() {
    return this.request<any>('GET', '/settings/smtp');
  }

  // Meta Ads OAuth Config
  async getMetaAdsConfig() {
    return this.request<{ app_id: string; app_secret: string; redirect_uri: string; configured: boolean }>('GET', '/settings/meta-ads');
  }

  async updateMetaAdsConfig(data: { app_id?: string; app_secret?: string; redirect_uri?: string }) {
    return this.request<{ success: boolean }>('PUT', '/settings/meta-ads', data);
  }

  async updateSmtpConfig(data: { host?: string; port?: number; secure?: boolean; user?: string; pass?: string; fromName?: string; fromEmail?: string; enabled?: boolean }) {
    return this.request<any>('PUT', '/settings/smtp', data);
  }

  async testSmtp(to: string) {
    return this.request<any>('POST', '/settings/smtp/test', { to });
  }

  // Gmail OAuth
  async getGmailStatus() {
    return this.request<{ connected: boolean; email?: string }>('GET', '/gmail/status');
  }

  async getGmailAuthUrl() {
    return this.request<{ authUrl: string }>('GET', '/gmail/auth');
  }

  async disconnectGmail() {
    return this.request<{ success: boolean }>('POST', '/gmail/disconnect');
  }

  // Delete team member
  async deleteTeamMember(id: number) {
    return this.request<any>('DELETE', `/settings/team/${id}`);
  }

  // Run automation
  async runAutomation(id: number) {
    return this.request<any>('POST', `/automations/${id}/run`);
  }

  // Evaluate ad alerts
  async evaluateAlerts() {
    return this.request<any>('POST', '/ai/alerts/evaluate');
  }

  // AI Config (per-user Gemini API key)
  async getAiConfig() {
    return this.request<{ hasKey: boolean; keyPreview: string | null }>('GET', '/settings/ai-config');
  }

  async updateAiConfig(geminiApiKey: string) {
    return this.request<{ success: boolean }>('PUT', '/settings/ai-config', { geminiApiKey });
  }

  // Analyze ads with file
  async aiAnalyzeFile(data: { base64Data: string; mimeType: string; historicalData?: any[] }) {
    return this.request<any>('POST', '/ai/analyze-file', data);
  }

  // Dashboard
  async getDashboardStats(params?: { from?: string; to?: string }) {
    const qs = params?.from && params?.to
      ? `?from=${encodeURIComponent(params.from)}&to=${encodeURIComponent(params.to)}`
      : '';
    return this.request<any>('GET', `/dashboard/stats${qs}`);
  }

  // Health
  async healthCheck() {
    return this.request<any>('GET', '/health');
  }

  // Drip Sequences
  async getDripSequences() {
    return this.request<any[]>('GET', '/drip/sequences');
  }
  async createDripSequence(data: { name: string; enabled?: boolean; steps: Array<{ day_offset: number; message: string }> }) {
    return this.request<any>('POST', '/drip/sequences', data);
  }
  async updateDripSequence(id: number, data: { name?: string; enabled?: boolean; steps?: Array<{ day_offset: number; message: string }> }) {
    return this.request<any>('PUT', `/drip/sequences/${id}`, data);
  }
  async deleteDripSequence(id: number) {
    return this.request<{ success: boolean }>('DELETE', `/drip/sequences/${id}`);
  }
  async enrollDripSequence(id: number, data: { filter_status?: string; lead_ids?: number[] }) {
    return this.request<{ enrolled: number }>('POST', `/drip/sequences/${id}/enroll`, data);
  }
  async getDripEnrollments() {
    return this.request<any[]>('GET', '/drip/enrollments');
  }
  async cancelDripEnrollment(id: number) {
    return this.request<{ success: boolean }>('DELETE', `/drip/enrollments/${id}`);
  }

  // Product Catalog
  async getCatalog() {
    return this.request<any[]>('GET', '/catalog');
  }
  async createProduct(data: { name: string; description?: string; price?: string; category?: string; active?: boolean; variants?: string | string[]; notes?: string; purchase_url?: string }) {
    return this.request<any>('POST', '/catalog', data);
  }
  async updateProduct(id: number, data: Partial<{ name: string; description: string; price: string; category: string; active: boolean; variants: string | string[]; notes: string; purchase_url: string }>) {
    return this.request<any>('PUT', `/catalog/${id}`, data);
  }
  async deleteProduct(id: number) {
    return this.request<{ success: boolean }>('DELETE', `/catalog/${id}`);
  }
  async syncCatalogToAI() {
    return this.request<{ success: boolean; synced: number }>('POST', '/catalog/sync-ai');
  }

  // Lead Capture Forms
  async getLeadCaptureForms() {
    return this.request<any[]>('GET', '/lead-capture/forms');
  }
  async createLeadCaptureForm(data: { name: string; headline?: string; description?: string; fields?: Record<string, boolean>; initial_status?: string; redirect_url?: string; active?: boolean }) {
    return this.request<any>('POST', '/lead-capture/forms', data);
  }
  async updateLeadCaptureForm(id: number, data: Partial<{ name: string; headline: string; description: string; fields: Record<string, boolean>; initial_status: string; redirect_url: string; active: boolean }>) {
    return this.request<any>('PUT', `/lead-capture/forms/${id}`, data);
  }
  async deleteLeadCaptureForm(id: number) {
    return this.request<{ success: boolean }>('DELETE', `/lead-capture/forms/${id}`);
  }

  // Admin
  async adminGetStats() {
    return this.request<{ totalUsers: number; activeUsers: number; totalLeads: number; totalRevenue: number }>('GET', '/admin/stats');
  }

  async adminGetUsers() {
    return this.request<any[]>('GET', '/admin/users');
  }

  async adminCreateUser(data: { email: string; password: string; name: string; company: string; plan: string; role?: string }) {
    return this.request<any>('POST', '/admin/users', data);
  }

  async adminUpdateUser(id: number, data: any) {
    return this.request<any>('PUT', `/admin/users/${id}`, data);
  }

  async adminUpdateUserCredentials(id: number, data: { email?: string; password?: string }) {
    return this.request<{ success: boolean }>('PUT', `/admin/users/${id}/credentials`, data);
  }

  async adminDeleteUser(id: number) {
    return this.request<any>('DELETE', `/admin/users/${id}`);
  }

  // Admin AI config
  async adminGetAiConfig() {
    return this.request<{ hasKey: boolean; keyPreview: string | null }>('GET', '/admin/ai-config');
  }

  async adminUpdateAiConfig(openaiApiKey: string) {
    return this.request<{ success: boolean }>('PUT', '/admin/ai-config', { openaiApiKey });
  }

  async adminDeleteAiConfig() {
    return this.request<{ success: boolean }>('DELETE', '/admin/ai-config');
  }

  // WhatsApp
  async getWhatsappConfig() {
    return this.request<any>('GET', '/whatsapp/config');
  }

  async saveWhatsappConfig(data: { phoneNumberId: string; accessToken: string; businessAccountId?: string; displayName?: string; verifyToken?: string }) {
    return this.request<{ success: boolean; verifyToken: string }>('PUT', '/whatsapp/config', data);
  }

  async deleteWhatsappConfig() {
    return this.request<{ success: boolean }>('DELETE', '/whatsapp/config');
  }

  async testWhatsapp(to: string) {
    return this.request<{ success: boolean; message: string }>('POST', '/whatsapp/test', { to });
  }

  async sendWhatsappOperatorMessage(leadId: number, content: string) {
    return this.request<{ success: boolean }>('POST', '/whatsapp/send', { leadId, content });
  }

  async sendWhatsappOperatorFile(leadId: number, fileId: number) {
    return this.request<{ success: boolean; file: { id: number; original_name: string; file_type: string; url_path: string } }>('POST', '/whatsapp/send-file', { leadId, fileId });
  }

  // Interactive Menus
  async getInteractiveMenus() {
    return this.request<any[]>('GET', '/settings/interactive-menus');
  }

  async createInteractiveMenu(data: {
    name: string; type: 'list' | 'buttons'; trigger_type: string; trigger_value: string;
    header_text?: string; body_text: string; footer_text?: string; button_label?: string;
    options: Array<{ id: string; title: string; description?: string }>; enabled?: boolean; position?: number;
  }) {
    return this.request<any>('POST', '/settings/interactive-menus', data);
  }

  async updateInteractiveMenu(id: number, data: Partial<{
    name: string; type: 'list' | 'buttons'; trigger_type: string; trigger_value: string;
    header_text: string; body_text: string; footer_text: string; button_label: string;
    options: Array<{ id: string; title: string; description?: string }>; enabled: boolean; position: number;
  }>) {
    return this.request<any>('PUT', `/settings/interactive-menus/${id}`, data);
  }

  async deleteInteractiveMenu(id: number) {
    return this.request<{ success: boolean }>('DELETE', `/settings/interactive-menus/${id}`);
  }

  // Calendar Events
  async getCalendarEvents(params?: { month?: string; from?: string; to?: string }) {
    const qs = params ? '?' + new URLSearchParams(params as any).toString() : '';
    return this.request<any[]>('GET', `/calendar/events${qs}`);
  }

  async createCalendarEvent(data: { title: string; description?: string; start_datetime: string; end_datetime: string; all_day?: boolean; type?: string; color?: string; lead_id?: number; location?: string }) {
    return this.request<any>('POST', '/calendar/events', data);
  }

  async updateCalendarEvent(id: number, data: Partial<{ title: string; description: string; start_datetime: string; end_datetime: string; all_day: boolean; type: string; color: string; lead_id: number; location: string }>) {
    return this.request<any>('PUT', `/calendar/events/${id}`, data);
  }

  async deleteCalendarEvent(id: number) {
    return this.request<{ success: boolean }>('DELETE', `/calendar/events/${id}`);
  }

  async getCalendarLeads() {
    return this.request<any[]>('GET', '/calendar/leads');
  }

  // Google Calendar
  async getGoogleCalendarStatus() {
    return this.request<{ connected: boolean; calendarId?: string }>('GET', '/calendar/google/status');
  }

  async getGoogleAuthUrl() {
    return this.request<{ authUrl: string }>('GET', '/calendar/google/auth');
  }

  async syncGoogleCalendar() {
    return this.request<{ success: boolean; imported: number; pushed: number; message: string }>('POST', '/calendar/google/sync');
  }

  async disconnectGoogleCalendar() {
    return this.request<{ success: boolean }>('POST', '/calendar/google/disconnect');
  }

  // Admin — Knowledge base per client
  async adminGetUserKnowledge(userId: number) {
    return this.request<{ content: string; agentName: string; systemPrompt: string; businessHours: string; fewShotExamples: string; businessType: string; catalogJson: string; responseDelayMin: number; responseDelayMax: number; agentObjective: string; agentObjections: string; agentRestrictions: string; crossSellingStrategy: string; upsellingStrategy: string; openaiApiKey: string }>('GET', `/admin/users/${userId}/knowledge`);
  }

  // Admin — Lead Capture Forms per client
  async adminGetUserLeadForms(userId: number) {
    return this.request<any[]>('GET', `/lead-capture/admin/users/${userId}/forms`);
  }
  async adminCreateUserLeadForm(userId: number, data: { name: string; headline?: string; description?: string; fields?: Record<string, boolean>; initial_status?: string; redirect_url?: string; enabled?: boolean }) {
    return this.request<any>('POST', `/lead-capture/admin/users/${userId}/forms`, data);
  }
  async adminUpdateUserLeadForm(userId: number, formId: number, data: Partial<{ name: string; headline: string; description: string; fields: Record<string, boolean>; initial_status: string; redirect_url: string; enabled: boolean }>) {
    return this.request<any>('PUT', `/lead-capture/admin/users/${userId}/forms/${formId}`, data);
  }
  async adminDeleteUserLeadForm(userId: number, formId: number) {
    return this.request<{ success: boolean }>('DELETE', `/lead-capture/admin/users/${userId}/forms/${formId}`);
  }

  // Admin — Catalog per client
  async adminGetUserCatalog(userId: number) {
    return this.request<any[]>('GET', `/catalog/admin/users/${userId}/products`);
  }
  async adminCreateUserProduct(userId: number, data: { name: string; description?: string; price?: string; category?: string; active?: boolean; variants?: string | string[]; notes?: string; purchase_url?: string }) {
    return this.request<any>('POST', `/catalog/admin/users/${userId}/products`, data);
  }
  async adminUpdateUserProduct(userId: number, productId: number, data: Partial<{ name: string; description: string; price: string; category: string; active: boolean; variants: string | string[]; notes: string; purchase_url: string }>) {
    return this.request<any>('PUT', `/catalog/admin/users/${userId}/products/${productId}`, data);
  }
  async adminDeleteUserProduct(userId: number, productId: number) {
    return this.request<{ success: boolean }>('DELETE', `/catalog/admin/users/${userId}/products/${productId}`);
  }
  async adminSyncUserCatalogToAI(userId: number) {
    return this.request<{ success: boolean; synced: number }>('POST', `/catalog/admin/users/${userId}/sync-ai`);
  }

  async adminUpdateUserKnowledge(userId: number, content: string, agentName?: string, systemPrompt?: string, businessHours?: string, fewShotExamples?: string, businessType?: string, catalogJson?: string, responseDelayMin?: number, responseDelayMax?: number, virtualMeetingsEnabled?: boolean, agentObjective?: string, agentObjections?: string, agentRestrictions?: string, crossSellingStrategy?: string, upsellingStrategy?: string, openaiApiKey?: string, leadCaptureFields?: string) {
    return this.request<{ success: boolean }>('PUT', `/admin/users/${userId}/knowledge`, { content, agentName, systemPrompt, businessHours, fewShotExamples, businessType, catalogJson, responseDelayMin, responseDelayMax, virtualMeetingsEnabled, agentObjective, agentObjections, agentRestrictions, crossSellingStrategy, upsellingStrategy, openaiApiKey, leadCaptureFields });
  }

  async getAIUsage(period: 'today' | 'week' | 'month' | 'all' = 'month') {
    return this.request<any>('GET', `/admin/ai-usage?period=${period}`);
  }

  async getAIUsageByUser(userId: number, period: 'today' | 'week' | 'month' | 'all' = 'month') {
    return this.request<any>('GET', `/admin/ai-usage/${userId}?period=${period}`);
  }

  async adminScrapeKb(url: string) {
    return this.request<{ success: boolean; filled: number; pagesFetched: number; sections: { agentName: string; negocio: string; servicios: string; instalaciones: string; pagos: string; faq: string; cancelacion: string } }>('POST', '/admin/scrape-kb', { url });
  }

  async adminExtractKbFromFile(data: string, filename: string, mimeType: string) {
    return this.request<{ success: boolean; filled: number; sections: { agentName: string; negocio: string; servicios: string; instalaciones: string; pagos: string; faq: string; cancelacion: string } }>('POST', '/admin/extract-kb-from-file', { data, filename, mimeType });
  }

  async getAgentName() {
    return this.request<{ agentName: string }>('GET', '/settings/agent-name');
  }

  // Admin — AI training chat (simulate WhatsApp conversation as a client's customer)
  async adminAiTestChat(data: { userId: number; messages: { role: string; content: string }[] }) {
    return this.request<{ content: string; newStatus: string | null; saleDetected: boolean; fileInfos?: { url_path: string; original_name: string; file_type: string }[] | null }>('POST', '/admin/ai-test-chat', data);
  }

  // Admin — Growth Analyzer
  async adminGrowthAnalyze(userId: number) {
    return this.request<{
      summary: string;
      strengths: string[];
      weaknesses: string[];
      suggestions: string[];
      kbSuggestions: string[];
      conversionScore: number;
    }>('POST', '/admin/growth-analyze', { userId });
  }

  async adminGetSelliaKb() {
    return this.request<{ content: string; agentName: string }>('GET', '/admin/sellia-kb');
  }

  async adminUpdateSelliaKb(content: string, agentName: string) {
    return this.request<{ success: boolean }>('PUT', '/admin/sellia-kb', { content, agentName });
  }

  async adminCollectionPreview(data: { userId?: number; debtorName: string; installNum: number; amount: string; dueDate: string; payLink?: string; bankInfo?: string; msgType: string; isSellia?: boolean }) {
    return this.request<{ message: string }>('POST', '/admin/collection-preview', data);
  }

  async adminGetUserCollectionPrompt(userId: number) {
    return this.request<{ collection_prompt: string }>('GET', `/admin/users/${userId}/collection-prompt`);
  }

  async adminUpdateUserCollectionPrompt(userId: number, collection_prompt: string) {
    return this.request<{ success: boolean }>('PUT', `/admin/users/${userId}/collection-prompt`, { collection_prompt });
  }

  async adminGetSelliaCollectionPrompt() {
    return this.request<{ collection_prompt: string }>('GET', '/admin/sellia-collection-prompt');
  }

  async adminUpdateSelliaCollectionPrompt(collection_prompt: string) {
    return this.request<{ success: boolean }>('PUT', '/admin/sellia-collection-prompt', { collection_prompt });
  }

  async adminGetSelliaWhatsapp() {
    return this.request<any>('GET', '/admin/sellia-whatsapp');
  }

  async adminSaveSelliaWhatsapp(data: { phoneNumberId: string; accessToken: string; businessAccountId?: string; displayName?: string }) {
    return this.request<{ success: boolean; verifyToken: string }>('PUT', '/admin/sellia-whatsapp', data);
  }

  // Admin — get recent leads across all clients (for notifications)
  async adminGetRecentLeads() {
    return this.request<any[]>('GET', '/admin/leads/recent');
  }

  // Admin — get leads for a specific client
  async adminGetUserLeads(userId: number) {
    return this.request<any[]>('GET', `/admin/users/${userId}/leads`);
  }

  // Admin — get messages for a specific lead of a client
  async adminGetLeadMessages(userId: number, leadId: number) {
    return this.request<{ lead: any; messages: any[] }>('GET', `/admin/users/${userId}/leads/${leadId}/messages`);
  }

  // Admin — get WhatsApp config for a client
  async adminGetUserWhatsapp(userId: number) {
    return this.request<any>('GET', `/admin/users/${userId}/whatsapp`);
  }

  // Admin — save WhatsApp config for a client
  async adminSaveUserWhatsapp(userId: number, data: { phoneNumberId: string; accessToken: string; businessAccountId?: string; displayName?: string }) {
    return this.request<{ success: boolean; verifyToken: string }>('PUT', `/admin/users/${userId}/whatsapp`, data);
  }

  // Admin — get per-client stats for analyzer
  async adminGetUserStats(userId: number) {
    return this.request<any>('GET', `/admin/users/${userId}/stats`);
  }

  // Collections
  async getCollections() { return this.request<any[]>('GET', '/collections'); }
  async createCollection(data: any) { return this.request<any>('POST', '/collections', data); }
  async getCollection(id: number) { return this.request<any>('GET', `/collections/${id}`); }
  async updateCollection(id: number, data: any) { return this.request<any>('PUT', `/collections/${id}`, data); }
  async deleteCollection(id: number) { return this.request<any>('DELETE', `/collections/${id}`); }
  async markInstallmentPaid(id: number) { return this.request<any>('PUT', `/collections/installments/${id}/pay`); }
  async markInstallmentUnpaid(id: number) { return this.request<any>('PUT', `/collections/installments/${id}/unpay`); }
  async runCollectionScheduler() { return this.request<any>('POST', '/collections/run-scheduler'); }
  async clearCollectionMessages(id: number) { return this.request<any>('DELETE', `/collections/${id}/messages`); }
  async getAllCollections() { return this.request<any[]>('GET', '/collections/all'); }
  async getCollectionConfig() { return this.request<{ collection_prompt: string }>('GET', '/collections/config'); }
  async updateCollectionConfig(collection_prompt: string) { return this.request<any>('PUT', '/collections/config', { collection_prompt }); }

  // ── Feature 3: Loss reasons ───────────────────────────────────────────────
  async getLossReasons(limit = 10) {
    return this.request<{ reason: string; count: number; percentage: number }[]>('GET', `/dashboard/loss-reasons?limit=${limit}`);
  }

  // ── Feature 2: Monthly goals ──────────────────────────────────────────────
  async getDashboardGoals() {
    return this.request<{ goal_type: string; label: string; icon: string; target: number; current: number; percentage: number }[]>('GET', '/dashboard/goals');
  }
  async setDashboardGoal(goal_type: string, target: number, label?: string, icon?: string) {
    return this.request<{ success: boolean }>('POST', '/dashboard/goals', { goal_type, target, label, icon });
  }

  // ── Dashboard custom labels (KPI card names) ──────────────────────────────
  async getDashboardLabels() {
    return this.request<Record<string, string>>('GET', '/dashboard/labels');
  }
  async setDashboardLabels(labels: Record<string, string>) {
    return this.request<{ success: boolean }>('PUT', '/dashboard/labels', { labels });
  }

  // ── Feature 1: Dormant leads ──────────────────────────────────────────────
  async getDormantLeads() { return this.request<any[]>('GET', '/dashboard/dormant-leads'); }
  async getDormantSettings() { return this.request<{ inactive_days: number; enabled: boolean }>('GET', '/dashboard/dormant-settings'); }
  async updateDormantSettings(data: { inactive_days: number; enabled: boolean }) {
    return this.request<{ success: boolean }>('PUT', '/dashboard/dormant-settings', data);
  }

  // ── Feature 4: Weekly summary ─────────────────────────────────────────────
  async sendWeeklySummaryNow() { return this.request<{ success: boolean }>('POST', '/dashboard/weekly-summary/send'); }

  // ── Dormant auto-message automation ──────────────────────────────────────
  async getDormantAutoMessage() {
    return this.request<{ enabled: boolean; inactive_days: number; message_template: string; send_via: string }>('GET', '/dashboard/dormant-auto-message');
  }
  async updateDormantAutoMessage(data: { enabled: boolean; inactive_days: number; message_template: string; send_via: string }) {
    return this.request<{ success: boolean }>('PUT', '/dashboard/dormant-auto-message', data);
  }

  // ── Booking reminder settings ─────────────────────────────────────────────
  async getBookingReminderSettings() {
    return this.request<{ enabled: boolean; send_24h: boolean; send_2h: boolean; message_24h: string; message_2h: string }>('GET', '/dashboard/booking-reminder-settings');
  }
  async updateBookingReminderSettings(data: { enabled: boolean; send_24h: boolean; send_2h: boolean; message_24h: string; message_2h: string }) {
    return this.request<{ success: boolean }>('PUT', '/dashboard/booking-reminder-settings', data);
  }
  async getUpcomingBookings() {
    return this.request<any[]>('GET', '/dashboard/upcoming-bookings');
  }

  // ── Feature 5: Kanban ─────────────────────────────────────────────────────
  async getKanbanLeads() { return this.request<Record<string, any[]>>('GET', '/leads/kanban'); }
  async updateLeadKanban(id: number, data: { status?: string; kanban_position?: number }) {
    return this.request<{ success: boolean }>('PATCH', `/leads/${id}/kanban`, data);
  }

  // ── Feature 6: AI close prediction ───────────────────────────────────────
  async predictLeadClose(leadId: number) {
    return this.request<{ close_probability: number; reasoning: string; predicted_at: string }>('POST', `/ai/leads/${leadId}/predict-close`);
  }
  async getLeadPrediction(leadId: number) {
    return this.request<{ close_probability: number; reasoning: string; predicted_at: string } | null>('GET', `/ai/leads/${leadId}/prediction`);
  }

  // ── Business media files (admin manages per client) ──────────────────────
  async adminGetClientFiles(userId: number) {
    return this.request<{ files: any[] }>('GET', `/admin/users/${userId}/files`);
  }

  async adminUploadClientFile(userId: number, file: File, description = '', kb_section = '') {
    return new Promise<any>((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = async () => {
        const base64 = (reader.result as string).split(',')[1];
        try {
          const result = await this.request<any>('POST', `/admin/users/${userId}/files`, {
            filename: file.name,
            mimeType: file.type,
            data: base64,
            description,
            kb_section,
          });
          resolve(result);
        } catch (err) {
          reject(err);
        }
      };
      reader.onerror = () => reject(new Error('Error al leer el archivo'));
      reader.readAsDataURL(file);
    });
  }

  async adminDeleteClientFile(userId: number, fileId: number) {
    return this.request<{ success: boolean }>('DELETE', `/admin/users/${userId}/files/${fileId}`);
  }

  // ── Interactive menus (admin manages per business user) ───────────────────
  async adminGetInteractiveMenus(userId: number) {
    return this.request<{ menus: any[] }>('GET', `/admin/users/${userId}/interactive-menus`);
  }
  async adminCreateInteractiveMenu(userId: number, data: any) {
    return this.request<{ menu: any }>('POST', `/admin/users/${userId}/interactive-menus`, data);
  }
  async adminUpdateInteractiveMenu(userId: number, menuId: number, data: any) {
    return this.request<{ menu: any }>('PUT', `/admin/users/${userId}/interactive-menus/${menuId}`, data);
  }
  async adminDeleteInteractiveMenu(userId: number, menuId: number) {
    return this.request<{ success: boolean }>('DELETE', `/admin/users/${userId}/interactive-menus/${menuId}`);
  }

  async adminUpdateClientFile(userId: number, fileId: number, data: { original_name?: string; description?: string }) {
    return this.request<{ file: any }>('PATCH', `/admin/users/${userId}/files/${fileId}`, data);
  }

  // ── Business media files (own user, kept for potential self-service later) ──
  async getBusinessFiles() {
    return this.request<{ files: any[] }>('GET', '/files');
  }

  async uploadBusinessFile(file: File, description = '') {
    return new Promise<any>((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = async () => {
        const base64 = (reader.result as string).split(',')[1];
        try {
          const result = await this.request<any>('POST', '/files/upload', {
            filename: file.name,
            mimeType: file.type,
            data: base64,
            description,
          });
          resolve(result);
        } catch (err) {
          reject(err);
        }
      };
      reader.onerror = () => reject(new Error('Error al leer el archivo'));
      reader.readAsDataURL(file);
    });
  }

  async deleteBusinessFile(id: number) {
    return this.request<{ success: boolean }>('DELETE', `/files/${id}`);
  }

  // ── E-commerce settings ───────────────────────────────────────────────────
  async getEcommerceSettings(userId: number) {
    return this.request<any>('GET', `/admin/users/${userId}/ecommerce-settings`);
  }

  async saveEcommerceSettings(userId: number, data: { abandoned_cart_enabled: number; abandoned_cart_hours: number; recovery_message: string; webhook_secret: string }) {
    return this.request<any>('POST', `/admin/users/${userId}/ecommerce-settings`, data);
  }

  // Admin — Client registration requests (Solicitudes)
  async adminGetRequests() {
    return this.request<any[]>('GET', '/admin/requests');
  }

  async adminUpdateRequest(id: number, data: { status: 'approved' | 'rejected' | 'pending'; notes?: string }) {
    return this.request<any>('PUT', `/admin/requests/${id}`, data);
  }

  async adminDeleteRequest(id: number) {
    return this.request<{ success: boolean }>('DELETE', `/admin/requests/${id}`);
  }

  async submitAccessRequest(data: { companyName: string; contactName: string; email: string; phone?: string; industry?: string; employees?: string; message?: string }) {
    return this.request<{ success: boolean; id: number }>('POST', '/auth/request-access', data);
  }

  // Email Templates
  async getEmailTemplates() {
    return this.request<Record<string, { subject: string; html_body: string; label?: string | null }>>('GET', '/settings/email-templates');
  }
  async createEmailTemplate(label: string) {
    return this.request<{ success: boolean; type: string }>('POST', '/settings/email-templates', { label });
  }
  async saveEmailTemplate(type: string, subject: string, html_body: string, label?: string) {
    return this.request<{ success: boolean }>('PUT', `/settings/email-templates/${type}`, { subject, html_body, label });
  }
  async resetEmailTemplate(type: string) {
    return this.request<{ success: boolean }>('DELETE', `/settings/email-templates/${type}`);
  }
  async toggleEmailTemplate(type: string, enabled: boolean) {
    return this.request<{ success: boolean }>('PATCH', `/settings/email-templates/${type}/toggle`, { enabled });
  }
  async testEmailTemplate(type: string) {
    return this.request<{ success: boolean; to: string }>('POST', `/settings/email-templates/${type}/test`);
  }

  // Message Templates
  async getTemplates() {
    return this.request<any[]>('GET', '/templates');
  }
  async createTemplate(data: { title: string; content: string; category?: string }) {
    return this.request<any>('POST', '/templates', data);
  }
  async updateTemplate(id: number, data: { title?: string; content?: string; category?: string }) {
    return this.request<any>('PUT', `/templates/${id}`, data);
  }
  async deleteTemplate(id: number) {
    return this.request<any>('DELETE', `/templates/${id}`);
  }

  // Broadcast
  async getBroadcastStats() {
    return this.request<any>('GET', '/broadcast/stats');
  }
  async sendBroadcast(data: { message: string; leadIds?: number[]; filterStatus?: string; filterChannel?: string }) {
    return this.request<any>('POST', '/broadcast', data);
  }

  // Lead Notes
  async getLeadNotes(leadId: number) {
    return this.request<any[]>('GET', `/leads/${leadId}/notes`);
  }
  async addLeadNote(leadId: number, content: string) {
    return this.request<any>('POST', `/leads/${leadId}/notes`, { content });
  }
  async deleteLeadNote(leadId: number, noteId: number) {
    return this.request<any>('DELETE', `/leads/${leadId}/notes/${noteId}`);
  }

  // Lead Assignment
  async assignLead(leadId: number, assignedTo: number | null) {
    return this.request<any>('PATCH', `/leads/${leadId}/assign`, { assigned_to: assignedTo });
  }
  async getAgents() {
    return this.request<any[]>('GET', '/business-users/agents');
  }

  // Custom Fields
  async getCustomFields() {
    return this.request<any[]>('GET', '/custom-fields');
  }
  async createCustomField(data: { name: string; field_type?: string; options?: string[]; required?: boolean; position?: number }) {
    return this.request<any>('POST', '/custom-fields', data);
  }
  async updateCustomField(id: number, data: any) {
    return this.request<any>('PUT', `/custom-fields/${id}`, data);
  }
  async deleteCustomField(id: number) {
    return this.request<any>('DELETE', `/custom-fields/${id}`);
  }
  async getLeadCustomFields(leadId: number) {
    return this.request<any[]>('GET', `/custom-fields/lead/${leadId}`);
  }
  async saveLeadCustomFields(leadId: number, values: Record<number, string>) {
    return this.request<any>('PUT', `/custom-fields/lead/${leadId}`, { values });
  }

  // SLA
  async getSlaSettings() {
    return this.request<any>('GET', '/sla/settings');
  }
  async updateSlaSettings(data: { enabled: boolean; warning_hours: number; critical_hours: number }) {
    return this.request<any>('PUT', '/sla/settings', data);
  }
  async getSlaStatus() {
    return this.request<any[]>('GET', '/sla/status');
  }

  // Analytics
  async getAnalytics(params?: { from?: string; to?: string }) {
    const qs = params?.from && params?.to
      ? `?from=${encodeURIComponent(params.from)}&to=${encodeURIComponent(params.to)}`
      : '';
    return this.request<any>('GET', `/analytics/overview${qs}`);
  }
}

export const api = new ApiClient();
