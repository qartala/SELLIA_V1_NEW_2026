import Database from 'better-sqlite3';
import bcrypt from 'bcryptjs';
import path from 'path';
const DB_PATH = process.env.DB_PATH || path.join(process.cwd(), 'sellia.db');
let _db = null;
export function getDb() {
    if (!_db) {
        _db = new Database(DB_PATH);
        _db.pragma('journal_mode = WAL');
        _db.pragma('foreign_keys = ON');
        // Wait up to 5 s when the DB is locked by a concurrent writer before throwing SQLITE_BUSY.
        // This eliminates race-condition errors when multiple WhatsApp webhooks arrive in parallel.
        _db.pragma('busy_timeout = 5000');
        runMigrations(_db);
    }
    return _db;
}
function runMigrations(db) {
    db.exec(`
    CREATE TABLE IF NOT EXISTS users (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      email TEXT UNIQUE NOT NULL,
      password_hash TEXT NOT NULL,
      name TEXT NOT NULL DEFAULT '',
      company TEXT NOT NULL DEFAULT '',
      role TEXT NOT NULL DEFAULT 'Admin',
      avatar_url TEXT,
      timezone TEXT NOT NULL DEFAULT 'America/Santiago',
      language TEXT NOT NULL DEFAULT 'es',
      date_format TEXT NOT NULL DEFAULT 'DD/MM/YYYY',
      currency TEXT NOT NULL DEFAULT 'CLP',
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS leads (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      user_id INTEGER NOT NULL,
      name TEXT NOT NULL,
      company TEXT NOT NULL DEFAULT '',
      channel TEXT NOT NULL DEFAULT 'WhatsApp',
      status TEXT NOT NULL DEFAULT 'Nuevo',
      score INTEGER NOT NULL DEFAULT 0,
      human_mode INTEGER NOT NULL DEFAULT 0,
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS lead_tags (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      lead_id INTEGER NOT NULL,
      tag TEXT NOT NULL,
      FOREIGN KEY (lead_id) REFERENCES leads(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS messages (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      lead_id INTEGER NOT NULL,
      role TEXT NOT NULL CHECK(role IN ('user','assistant','system')),
      content TEXT NOT NULL,
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      FOREIGN KEY (lead_id) REFERENCES leads(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS lead_insights (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      lead_id INTEGER UNIQUE NOT NULL,
      demographics TEXT NOT NULL DEFAULT 'Sin datos suficientes',
      interests TEXT NOT NULL DEFAULT '[]',
      pain_points TEXT NOT NULL DEFAULT '[]',
      needs TEXT NOT NULL DEFAULT '[]',
      opportunities TEXT NOT NULL DEFAULT '[]',
      buying_intent TEXT NOT NULL DEFAULT 'Desconocida',
      platform_params TEXT NOT NULL DEFAULT '{"meta":"","google":"","linkedin":""}',
      FOREIGN KEY (lead_id) REFERENCES leads(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS campaigns (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      user_id INTEGER NOT NULL,
      name TEXT NOT NULL,
      platform TEXT NOT NULL DEFAULT 'Meta Ads',
      status TEXT NOT NULL DEFAULT 'Active',
      spend REAL NOT NULL DEFAULT 0,
      revenue REAL NOT NULL DEFAULT 0,
      reach INTEGER NOT NULL DEFAULT 0,
      clicks INTEGER NOT NULL DEFAULT 0,
      conversions INTEGER NOT NULL DEFAULT 0,
      roas REAL NOT NULL DEFAULT 0,
      cpa REAL NOT NULL DEFAULT 0,
      ctr REAL NOT NULL DEFAULT 0,
      date TEXT NOT NULL,
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS automations (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      user_id INTEGER NOT NULL,
      name TEXT NOT NULL,
      status TEXT NOT NULL DEFAULT 'Activo',
      runs INTEGER NOT NULL DEFAULT 0,
      flow_data TEXT,
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS notifications (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      user_id INTEGER NOT NULL,
      type TEXT NOT NULL DEFAULT 'message',
      title TEXT NOT NULL,
      message TEXT NOT NULL,
      read INTEGER NOT NULL DEFAULT 0,
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS knowledge_base (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      user_id INTEGER UNIQUE NOT NULL,
      content TEXT NOT NULL DEFAULT '',
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      updated_at TEXT NOT NULL DEFAULT (datetime('now')),
      FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
    );

  `);
    // Add agent_name to knowledge_base if it doesn't exist yet
    const cols = db.prepare("PRAGMA table_info(knowledge_base)").all();
    if (!cols.find((c) => c.name === 'agent_name')) {
        db.exec("ALTER TABLE knowledge_base ADD COLUMN agent_name TEXT NOT NULL DEFAULT 'Agente IA'");
    }
    // Add system_prompt to knowledge_base (custom AI persona per user)
    const kbCols2 = db.prepare("PRAGMA table_info(knowledge_base)").all();
    if (!kbCols2.find((c) => c.name === 'system_prompt')) {
        db.exec("ALTER TABLE knowledge_base ADD COLUMN system_prompt TEXT NOT NULL DEFAULT ''");
    }
    // Add response delay columns (seconds, 0 = instant)
    const kbCols3 = db.prepare("PRAGMA table_info(knowledge_base)").all();
    if (!kbCols3.find((c) => c.name === 'response_delay_min')) {
        db.exec("ALTER TABLE knowledge_base ADD COLUMN response_delay_min INTEGER NOT NULL DEFAULT 0");
    }
    if (!kbCols3.find((c) => c.name === 'response_delay_max')) {
        db.exec("ALTER TABLE knowledge_base ADD COLUMN response_delay_max INTEGER NOT NULL DEFAULT 0");
    }
    // Add pending_booking to leads if it doesn't exist yet
    // Stores pagoRequerido data (fecha, concepto, etc.) so we can auto-create the calendar event when payment is confirmed
    const leadCols = db.prepare("PRAGMA table_info(leads)").all();
    if (!leadCols.find((c) => c.name === 'pending_booking')) {
        db.exec("ALTER TABLE leads ADD COLUMN pending_booking TEXT");
    }
    // Add email and phone_number to leads if missing (older DBs)
    if (!leadCols.find((c) => c.name === 'email')) {
        db.exec("ALTER TABLE leads ADD COLUMN email TEXT");
    }
    if (!leadCols.find((c) => c.name === 'phone_number')) {
        db.exec("ALTER TABLE leads ADD COLUMN phone_number TEXT");
    }
    // Add status_reason to leads — stores the AI-generated reason for the current status
    if (!leadCols.find((c) => c.name === 'status_reason')) {
        db.exec("ALTER TABLE leads ADD COLUMN status_reason TEXT");
    }
    // Add payment_pending to leads — stores pagoRequerido JSON while awaiting operator verification
    if (!leadCols.find((c) => c.name === 'payment_pending')) {
        db.exec("ALTER TABLE leads ADD COLUMN payment_pending TEXT");
    }
    db.exec(`
    CREATE TABLE IF NOT EXISTS integrations (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      user_id INTEGER NOT NULL,
      name TEXT NOT NULL,
      category TEXT NOT NULL,
      status TEXT NOT NULL DEFAULT 'disconnected',
      icon TEXT NOT NULL DEFAULT '',
      description TEXT NOT NULL DEFAULT '',
      config TEXT,
      FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS ad_analyses (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      user_id INTEGER NOT NULL,
      source TEXT NOT NULL DEFAULT '',
      content TEXT NOT NULL DEFAULT '',
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS ad_alerts (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      user_id INTEGER NOT NULL,
      metric TEXT NOT NULL,
      condition TEXT NOT NULL,
      value TEXT NOT NULL,
      severity TEXT NOT NULL DEFAULT 'Normal',
      active INTEGER NOT NULL DEFAULT 1,
      FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS team_members (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      user_id INTEGER NOT NULL,
      name TEXT NOT NULL,
      email TEXT NOT NULL,
      role TEXT NOT NULL DEFAULT 'Ventas',
      status TEXT NOT NULL DEFAULT 'Invitado',
      FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS activity_logs (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      user_id INTEGER NOT NULL,
      actor TEXT NOT NULL,
      action TEXT NOT NULL,
      action_color TEXT NOT NULL DEFAULT 'blue',
      details TEXT NOT NULL DEFAULT '',
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS api_keys (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      user_id INTEGER NOT NULL,
      name TEXT NOT NULL,
      key_prefix TEXT NOT NULL,
      key_hash TEXT NOT NULL,
      last_used TEXT,
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS notification_prefs (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      user_id INTEGER UNIQUE NOT NULL,
      new_leads_email INTEGER NOT NULL DEFAULT 1,
      daily_summary INTEGER NOT NULL DEFAULT 1,
      billing_alerts INTEGER NOT NULL DEFAULT 1,
      push_notifications INTEGER NOT NULL DEFAULT 0,
      FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS user_features (
      user_id INTEGER PRIMARY KEY,
      has_dashboard INTEGER NOT NULL DEFAULT 1,
      has_chats INTEGER NOT NULL DEFAULT 1,
      has_flows INTEGER NOT NULL DEFAULT 1,
      has_ads INTEGER NOT NULL DEFAULT 1,
      has_integrations INTEGER NOT NULL DEFAULT 1,
      has_settings INTEGER NOT NULL DEFAULT 1,
      plan TEXT NOT NULL DEFAULT 'Básico',
      is_active INTEGER NOT NULL DEFAULT 1,
      gemini_api_key TEXT,
      openai_api_key TEXT,
      FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS global_settings (
      key TEXT PRIMARY KEY,
      value TEXT NOT NULL DEFAULT ''
    );

    CREATE TABLE IF NOT EXISTS whatsapp_configs (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      user_id INTEGER NOT NULL UNIQUE,
      phone_number_id TEXT NOT NULL,
      access_token TEXT NOT NULL,
      business_account_id TEXT NOT NULL DEFAULT '',
      display_name TEXT NOT NULL DEFAULT '',
      verify_token TEXT NOT NULL DEFAULT 'sellia_wh_verify',
      enabled INTEGER NOT NULL DEFAULT 1,
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS calendar_events (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      user_id INTEGER NOT NULL,
      title TEXT NOT NULL,
      description TEXT NOT NULL DEFAULT '',
      start_datetime TEXT NOT NULL,
      end_datetime TEXT NOT NULL,
      all_day INTEGER NOT NULL DEFAULT 0,
      type TEXT NOT NULL DEFAULT 'meeting',
      color TEXT NOT NULL DEFAULT '#6366f1',
      lead_id INTEGER,
      google_event_id TEXT,
      location TEXT NOT NULL DEFAULT '',
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
      FOREIGN KEY (lead_id) REFERENCES leads(id) ON DELETE SET NULL
    );

    CREATE TABLE IF NOT EXISTS google_calendar_tokens (
      user_id INTEGER PRIMARY KEY,
      access_token TEXT NOT NULL,
      refresh_token TEXT NOT NULL DEFAULT '',
      expiry_date TEXT NOT NULL DEFAULT '',
      calendar_id TEXT NOT NULL DEFAULT 'primary',
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
    );

    -- Performance indexes
    CREATE INDEX IF NOT EXISTS idx_leads_user ON leads(user_id);
    CREATE INDEX IF NOT EXISTS idx_leads_status ON leads(status);
    CREATE INDEX IF NOT EXISTS idx_messages_lead ON messages(lead_id);
    CREATE INDEX IF NOT EXISTS idx_campaigns_user ON campaigns(user_id);
    CREATE INDEX IF NOT EXISTS idx_campaigns_date ON campaigns(date);
    CREATE INDEX IF NOT EXISTS idx_notifications_user ON notifications(user_id);
    CREATE INDEX IF NOT EXISTS idx_notifications_read ON notifications(read);
    CREATE INDEX IF NOT EXISTS idx_automations_user ON automations(user_id);
    CREATE INDEX IF NOT EXISTS idx_activity_logs_user ON activity_logs(user_id);
    CREATE INDEX IF NOT EXISTS idx_calendar_events_user ON calendar_events(user_id);
    CREATE INDEX IF NOT EXISTS idx_calendar_events_start ON calendar_events(start_datetime);
    CREATE INDEX IF NOT EXISTS idx_calendar_events_range ON calendar_events(user_id, start_datetime, end_datetime);
  `);
    // Migrate existing DBs: add columns if not present
    // ALTER TABLE errors on "duplicate column name" are expected and safe to ignore.
    // Any other error is logged as a warning.
    function migrate(sql) {
        try {
            db.exec(sql);
        }
        catch (err) {
            if (!err.message?.includes('duplicate column name')) {
                console.warn('[DB Migration] Unexpected error:', err.message, '| SQL:', sql.substring(0, 80));
            }
        }
    }
    migrate('ALTER TABLE user_features ADD COLUMN gemini_api_key TEXT');
    migrate('ALTER TABLE user_features ADD COLUMN openai_api_key TEXT');
    migrate('ALTER TABLE leads ADD COLUMN phone_number TEXT');
    migrate('ALTER TABLE leads ADD COLUMN wa_message_id TEXT');
    migrate('ALTER TABLE leads ADD COLUMN updated_at TEXT');
    migrate("UPDATE leads SET updated_at = created_at WHERE updated_at IS NULL");
    migrate('ALTER TABLE calendar_events ADD COLUMN location TEXT NOT NULL DEFAULT ""');
    migrate('ALTER TABLE calendar_events ADD COLUMN google_event_id TEXT');
    migrate("ALTER TABLE messages ADD COLUMN source TEXT NOT NULL DEFAULT 'bot'");
    migrate('ALTER TABLE messages ADD COLUMN wa_message_id TEXT');
    migrate("CREATE INDEX IF NOT EXISTS idx_messages_wa_message_id ON messages(wa_message_id)");
    migrate("ALTER TABLE messages ADD COLUMN wa_status TEXT NOT NULL DEFAULT 'sent'");
    migrate("ALTER TABLE calendar_events ADD COLUMN payment_status TEXT NOT NULL DEFAULT 'confirmed'");
    migrate("UPDATE users SET currency = 'CLP' WHERE currency = 'USD'");
    // Lead email field migration
    migrate('ALTER TABLE leads ADD COLUMN email TEXT');
    migrate('ALTER TABLE leads ADD COLUMN rut TEXT');
    // ── Feature migrations ──────────────────────────────────────────────────────
    migrate('ALTER TABLE leads ADD COLUMN kanban_position INTEGER NOT NULL DEFAULT 0');
    migrate('ALTER TABLE leads ADD COLUMN last_activity_at TEXT');
    migrate("UPDATE leads SET last_activity_at = COALESCE(updated_at, created_at) WHERE last_activity_at IS NULL");
    // Monthly goals
    db.exec(`
    CREATE TABLE IF NOT EXISTS monthly_goals (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      user_id INTEGER NOT NULL,
      year INTEGER NOT NULL,
      month INTEGER NOT NULL,
      goal_type TEXT NOT NULL,
      target INTEGER NOT NULL DEFAULT 0,
      UNIQUE(user_id, year, month, goal_type),
      FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
    );
  `);
    // Lead close predictions (cached AI results)
    db.exec(`
    CREATE TABLE IF NOT EXISTS lead_predictions (
      lead_id INTEGER PRIMARY KEY,
      close_probability INTEGER NOT NULL DEFAULT 0,
      reasoning TEXT NOT NULL DEFAULT '',
      predicted_at TEXT NOT NULL DEFAULT (datetime('now')),
      FOREIGN KEY (lead_id) REFERENCES leads(id) ON DELETE CASCADE
    );
  `);
    // Dormant lead alert settings per user
    db.exec(`
    CREATE TABLE IF NOT EXISTS dormant_alert_settings (
      user_id INTEGER PRIMARY KEY,
      inactive_days INTEGER NOT NULL DEFAULT 3,
      enabled INTEGER NOT NULL DEFAULT 1,
      FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
    );
  `);
    // Dashboard custom labels (editable KPI card names)
    db.exec(`
    CREATE TABLE IF NOT EXISTS dashboard_labels (
      user_id INTEGER NOT NULL,
      label_key TEXT NOT NULL,
      custom_name TEXT NOT NULL DEFAULT '',
      UNIQUE(user_id, label_key),
      FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
    );
  `);
    // Monthly goals: add custom label and icon columns
    try {
        db.exec("ALTER TABLE monthly_goals ADD COLUMN label TEXT NOT NULL DEFAULT ''");
    }
    catch (_) { }
    try {
        db.exec("ALTER TABLE monthly_goals ADD COLUMN icon TEXT NOT NULL DEFAULT ''");
    }
    catch (_) { }
    // Weekly summary sent log (prevent duplicate sends)
    db.exec(`
    CREATE TABLE IF NOT EXISTS weekly_summary_log (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      user_id INTEGER NOT NULL,
      year_week TEXT NOT NULL,
      sent_at TEXT NOT NULL DEFAULT (datetime('now')),
      UNIQUE(user_id, year_week),
      FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
    );
  `);
    // Weekly summary notification preferences
    try {
        db.exec("ALTER TABLE notification_prefs ADD COLUMN weekly_summary INTEGER NOT NULL DEFAULT 1");
    }
    catch (_) { }
    try {
        db.exec("ALTER TABLE notification_prefs ADD COLUMN weekly_summary_email TEXT NOT NULL DEFAULT ''");
    }
    catch (_) { }
    // Collection AI prompt per user (stored in knowledge_base for simplicity)
    try {
        db.exec("ALTER TABLE knowledge_base ADD COLUMN collection_prompt TEXT NOT NULL DEFAULT ''");
    }
    catch (_) { }
    // Missing updated_at columns in whatsapp_configs and knowledge_base
    try {
        db.exec("ALTER TABLE whatsapp_configs ADD COLUMN updated_at TEXT");
    }
    catch (_) { }
    try {
        db.exec("ALTER TABLE knowledge_base ADD COLUMN updated_at TEXT");
    }
    catch (_) { }
    // SMTP & notification preferences migrations
    try {
        db.exec("ALTER TABLE notification_prefs ADD COLUMN booking_email INTEGER NOT NULL DEFAULT 1");
    }
    catch (_) { }
    try {
        db.exec("ALTER TABLE notification_prefs ADD COLUMN sale_email INTEGER NOT NULL DEFAULT 1");
    }
    catch (_) { }
    try {
        db.exec("ALTER TABLE notification_prefs ADD COLUMN notify_email TEXT NOT NULL DEFAULT ''");
    }
    catch (_) { }
    try {
        db.exec("ALTER TABLE notification_prefs ADD COLUMN human_email INTEGER NOT NULL DEFAULT 1");
    }
    catch (_) { }
    // Gmail OAuth tokens per user (send emails from their own Gmail account)
    db.exec(`
    CREATE TABLE IF NOT EXISTS gmail_tokens (
      user_id INTEGER PRIMARY KEY,
      access_token TEXT NOT NULL,
      refresh_token TEXT NOT NULL DEFAULT '',
      expiry_date TEXT NOT NULL DEFAULT '',
      gmail_email TEXT NOT NULL DEFAULT '',
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
    )
  `);
    // Message templates (quick reply templates per user)
    db.exec(`CREATE TABLE IF NOT EXISTS message_templates (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  user_id INTEGER NOT NULL,
  title TEXT NOT NULL,
  content TEXT NOT NULL,
  category TEXT NOT NULL DEFAULT 'General',
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
);`);
    // Lead notes (internal notes on lead profiles)
    db.exec(`CREATE TABLE IF NOT EXISTS lead_notes (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  lead_id INTEGER NOT NULL,
  user_id INTEGER NOT NULL,
  content TEXT NOT NULL,
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  FOREIGN KEY (lead_id) REFERENCES leads(id) ON DELETE CASCADE,
  FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
);`);
    // Seed default SMTP global_settings keys (empty = not configured)
    const smtpKeys = ['smtp_host', 'smtp_port', 'smtp_user', 'smtp_pass', 'smtp_secure', 'smtp_from_name', 'smtp_from_email', 'smtp_enabled'];
    const insertSetting = db.prepare("INSERT OR IGNORE INTO global_settings (key, value) VALUES (?, '')");
    for (const k of smtpKeys)
        insertSetting.run(k);
    // Seed default Meta Ads OAuth global_settings keys
    const metaKeys = ['meta_app_id', 'meta_app_secret', 'meta_redirect_uri'];
    for (const k of metaKeys)
        insertSetting.run(k);
    // ── Interactive Menus (WhatsApp List Messages & Reply Buttons) ───────────────
    db.exec(`
    CREATE TABLE IF NOT EXISTS interactive_menus (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      user_id INTEGER NOT NULL,
      name TEXT NOT NULL,
      type TEXT NOT NULL DEFAULT 'list',
      trigger_type TEXT NOT NULL DEFAULT 'keyword',
      trigger_value TEXT NOT NULL DEFAULT '',
      header_text TEXT NOT NULL DEFAULT '',
      body_text TEXT NOT NULL DEFAULT '',
      footer_text TEXT NOT NULL DEFAULT '',
      button_label TEXT NOT NULL DEFAULT 'Elige una opción',
      options TEXT NOT NULL DEFAULT '[]',
      enabled INTEGER NOT NULL DEFAULT 1,
      position INTEGER NOT NULL DEFAULT 0,
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
    );
    CREATE INDEX IF NOT EXISTS idx_interactive_menus_user ON interactive_menus(user_id);
  `);
    // Dormant auto-message automation settings
    db.exec(`
    CREATE TABLE IF NOT EXISTS dormant_auto_message (
      user_id INTEGER PRIMARY KEY,
      enabled INTEGER NOT NULL DEFAULT 0,
      inactive_days INTEGER NOT NULL DEFAULT 3,
      message_template TEXT NOT NULL DEFAULT 'Hola {nombre}, notamos que hace un tiempo que no hablamos. ¿Podemos ayudarte con algo? Estamos aquí para lo que necesites. 😊',
      send_via TEXT NOT NULL DEFAULT 'whatsapp',
      FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
    );
  `);
    // Track sent auto-messages to avoid duplicates per lead (24h window)
    db.exec(`
    CREATE TABLE IF NOT EXISTS dormant_messages_sent (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      user_id INTEGER NOT NULL,
      lead_id INTEGER NOT NULL,
      sent_at TEXT NOT NULL DEFAULT (datetime('now')),
      FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
      FOREIGN KEY (lead_id) REFERENCES leads(id) ON DELETE CASCADE
    );
    CREATE INDEX IF NOT EXISTS idx_dormant_msg_sent ON dormant_messages_sent(user_id, lead_id, sent_at);
  `);
    // Collections / Cobranza Automatizada
    db.exec(`
    CREATE TABLE IF NOT EXISTS payment_plans (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      user_id INTEGER NOT NULL,
      lead_id INTEGER,
      name TEXT NOT NULL,
      debtor_name TEXT NOT NULL,
      debtor_phone TEXT NOT NULL DEFAULT '',
      total_amount REAL NOT NULL DEFAULT 0,
      installments_count INTEGER NOT NULL DEFAULT 1,
      payment_link TEXT NOT NULL DEFAULT '',
      bank_info TEXT NOT NULL DEFAULT '',
      notes TEXT NOT NULL DEFAULT '',
      status TEXT NOT NULL DEFAULT 'active',
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
      FOREIGN KEY (lead_id) REFERENCES leads(id) ON DELETE SET NULL
    );

    CREATE TABLE IF NOT EXISTS payment_installments (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      plan_id INTEGER NOT NULL,
      installment_number INTEGER NOT NULL,
      amount REAL NOT NULL,
      due_date TEXT NOT NULL,
      status TEXT NOT NULL DEFAULT 'pending',
      paid_at TEXT,
      FOREIGN KEY (plan_id) REFERENCES payment_plans(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS collection_messages_sent (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      installment_id INTEGER NOT NULL,
      message_type TEXT NOT NULL,
      sent_at TEXT NOT NULL DEFAULT (datetime('now')),
      FOREIGN KEY (installment_id) REFERENCES payment_installments(id) ON DELETE CASCADE
    );

    CREATE INDEX IF NOT EXISTS idx_payment_plans_user ON payment_plans(user_id);
    CREATE INDEX IF NOT EXISTS idx_payment_installments_plan ON payment_installments(plan_id);
    CREATE INDEX IF NOT EXISTS idx_collection_messages_installment ON collection_messages_sent(installment_id);
  `);
    // Business media files — images, videos, PDFs per user/business
    db.exec(`
    CREATE TABLE IF NOT EXISTS business_files (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      user_id INTEGER NOT NULL,
      filename TEXT NOT NULL,
      original_name TEXT NOT NULL,
      mime_type TEXT NOT NULL,
      file_type TEXT NOT NULL DEFAULT 'document',
      file_size INTEGER NOT NULL DEFAULT 0,
      url_path TEXT NOT NULL,
      description TEXT NOT NULL DEFAULT '',
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
    );
    CREATE INDEX IF NOT EXISTS idx_business_files_user ON business_files(user_id);
  `);
    // Business hours per user (stored in knowledge_base for simplicity)
    try {
        db.exec("ALTER TABLE knowledge_base ADD COLUMN business_hours TEXT NOT NULL DEFAULT ''");
    }
    catch (_) { }
    // Few-shot conversation examples per agent
    try {
        db.exec("ALTER TABLE knowledge_base ADD COLUMN few_shot_examples TEXT NOT NULL DEFAULT ''");
    }
    catch (_) { }
    // Business type for template selection
    try {
        db.exec("ALTER TABLE knowledge_base ADD COLUMN business_type TEXT NOT NULL DEFAULT 'general'");
    }
    catch (_) { }
    // Product/service catalog (JSON array of cards for structured quoting)
    try {
        db.exec("ALTER TABLE knowledge_base ADD COLUMN catalog_json TEXT NOT NULL DEFAULT '[]'");
    }
    catch (_) { }
    // RAG: KB embeddings for semantic search
    db.exec(`
    CREATE TABLE IF NOT EXISTS kb_embeddings (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      user_id INTEGER NOT NULL,
      chunk_index INTEGER NOT NULL,
      chunk_text TEXT NOT NULL,
      embedding TEXT NOT NULL,
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      UNIQUE(user_id, chunk_index),
      FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
    );
    CREATE INDEX IF NOT EXISTS idx_kb_embeddings_user ON kb_embeddings(user_id);
  `);
    // KB section tag on files (which KB section this file belongs to)
    migrate("ALTER TABLE business_files ADD COLUMN kb_section TEXT NOT NULL DEFAULT ''");
    // Rate limiting: track WhatsApp message counts per lead per hour
    db.exec(`
    CREATE TABLE IF NOT EXISTS wa_rate_limit (
      lead_id INTEGER NOT NULL,
      window_start TEXT NOT NULL,
      count INTEGER NOT NULL DEFAULT 0,
      PRIMARY KEY (lead_id, window_start),
      FOREIGN KEY (lead_id) REFERENCES leads(id) ON DELETE CASCADE
    );
    CREATE INDEX IF NOT EXISTS idx_wa_rate_limit_lead ON wa_rate_limit(lead_id, window_start);
  `);
    // Appointment reminder tracking — prevent duplicate reminders
    // Recreated as (event_id, reminder_type) composite PK to support both 24h and 2h reminders.
    db.exec(`
    CREATE TABLE IF NOT EXISTS appointment_reminders_sent (
      event_id INTEGER NOT NULL,
      reminder_type TEXT NOT NULL DEFAULT '24h',
      sent_at TEXT NOT NULL DEFAULT (datetime('now')),
      PRIMARY KEY (event_id, reminder_type),
      FOREIGN KEY (event_id) REFERENCES calendar_events(id) ON DELETE CASCADE
    );
  `);
    // Migrate old single-column PK table: add reminder_type column if missing
    try {
        const arCols = db.prepare("PRAGMA table_info(appointment_reminders_sent)").all();
        if (!arCols.find((c) => c.name === 'reminder_type')) {
            db.exec("ALTER TABLE appointment_reminders_sent ADD COLUMN reminder_type TEXT NOT NULL DEFAULT '24h'");
        }
    }
    catch (_) { }
    // Booking reminder settings per user
    db.exec(`
    CREATE TABLE IF NOT EXISTS booking_reminder_settings (
      user_id INTEGER PRIMARY KEY,
      enabled INTEGER NOT NULL DEFAULT 1,
      send_24h INTEGER NOT NULL DEFAULT 1,
      send_2h INTEGER NOT NULL DEFAULT 1,
      message_24h TEXT NOT NULL DEFAULT '',
      message_2h TEXT NOT NULL DEFAULT '',
      FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
    );
  `);
    // Client registration requests (Solicitudes)
    db.exec(`
    CREATE TABLE IF NOT EXISTS client_requests (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      company_name TEXT NOT NULL,
      contact_name TEXT NOT NULL,
      email TEXT NOT NULL,
      phone TEXT NOT NULL DEFAULT '',
      industry TEXT NOT NULL DEFAULT '',
      employees TEXT NOT NULL DEFAULT '',
      message TEXT NOT NULL DEFAULT '',
      status TEXT NOT NULL DEFAULT 'pending',
      notes TEXT NOT NULL DEFAULT '',
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      reviewed_at TEXT,
      reviewed_by INTEGER
    );
    CREATE INDEX IF NOT EXISTS idx_client_requests_status ON client_requests(status);

    CREATE TABLE IF NOT EXISTS password_reset_tokens (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      user_id INTEGER NOT NULL,
      token TEXT NOT NULL UNIQUE,
      expires_at TEXT NOT NULL,
      used INTEGER NOT NULL DEFAULT 0,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );
    CREATE INDEX IF NOT EXISTS idx_prt_token ON password_reset_tokens(token);
  `);
    // Notifications: add lead_id for navigation support
    try {
        db.exec("ALTER TABLE notifications ADD COLUMN lead_id INTEGER");
    }
    catch (_) { }
    try {
        db.exec("ALTER TABLE calendar_events ADD COLUMN meeting_link TEXT NOT NULL DEFAULT ''");
    }
    catch (_) { }
    try {
        db.exec("ALTER TABLE knowledge_base ADD COLUMN virtual_meetings_enabled INTEGER NOT NULL DEFAULT 0");
    }
    catch (_) { }
    try {
        db.exec("ALTER TABLE knowledge_base ADD COLUMN agent_objective TEXT NOT NULL DEFAULT 'agendar'");
    }
    catch (_) { }
    try {
        db.exec("ALTER TABLE knowledge_base ADD COLUMN agent_objections TEXT NOT NULL DEFAULT ''");
    }
    catch (_) { }
    try {
        db.exec("ALTER TABLE knowledge_base ADD COLUMN agent_restrictions TEXT NOT NULL DEFAULT ''");
    }
    catch (_) { }
    try {
        db.exec("ALTER TABLE knowledge_base ADD COLUMN lead_capture_fields TEXT NOT NULL DEFAULT ''");
    }
    catch (_) { }
    try {
        db.exec("ALTER TABLE knowledge_base ADD COLUMN cross_selling_strategy TEXT NOT NULL DEFAULT ''");
    }
    catch (_) { }
    try {
        db.exec("ALTER TABLE knowledge_base ADD COLUMN upselling_strategy TEXT NOT NULL DEFAULT ''");
    }
    catch (_) { }
    // Per-business OpenAI API key (overrides global key if set)
    try {
        db.exec("ALTER TABLE knowledge_base ADD COLUMN openai_api_key TEXT NOT NULL DEFAULT ''");
    }
    catch (_) { }
    // AI usage tracking per business
    db.exec(`
    CREATE TABLE IF NOT EXISTS ai_usage_log (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      user_id INTEGER NOT NULL,
      model TEXT NOT NULL DEFAULT '',
      prompt_tokens INTEGER NOT NULL DEFAULT 0,
      completion_tokens INTEGER NOT NULL DEFAULT 0,
      total_tokens INTEGER NOT NULL DEFAULT 0,
      cost_usd REAL NOT NULL DEFAULT 0,
      call_type TEXT NOT NULL DEFAULT 'chat',
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
    );
    CREATE INDEX IF NOT EXISTS idx_ai_usage_user_date ON ai_usage_log(user_id, created_at);
  `);
    // Per-event email addresses (if empty, falls back to notify_email)
    try {
        db.exec("ALTER TABLE notification_prefs ADD COLUMN new_lead_notify_email TEXT NOT NULL DEFAULT ''");
    }
    catch (_) { }
    try {
        db.exec("ALTER TABLE notification_prefs ADD COLUMN booking_notify_email TEXT NOT NULL DEFAULT ''");
    }
    catch (_) { }
    try {
        db.exec("ALTER TABLE notification_prefs ADD COLUMN sale_notify_email TEXT NOT NULL DEFAULT ''");
    }
    catch (_) { }
    try {
        db.exec("ALTER TABLE notification_prefs ADD COLUMN human_notify_email TEXT NOT NULL DEFAULT ''");
    }
    catch (_) { }
    // Payment pending verification notification
    try {
        db.exec("ALTER TABLE notification_prefs ADD COLUMN payment_email INTEGER NOT NULL DEFAULT 1");
    }
    catch (_) { }
    try {
        db.exec("ALTER TABLE notification_prefs ADD COLUMN payment_notify_email TEXT NOT NULL DEFAULT ''");
    }
    catch (_) { }
    // Store booking metadata on calendar events so confirmation email can be sent even after the booking
    try {
        db.exec("ALTER TABLE calendar_events ADD COLUMN monto TEXT NOT NULL DEFAULT ''");
    }
    catch (_) { }
    try {
        db.exec("ALTER TABLE calendar_events ADD COLUMN personas TEXT NOT NULL DEFAULT ''");
    }
    catch (_) { }
    // One-click payment verification tokens (sent via email, no login required)
    db.exec(`
    CREATE TABLE IF NOT EXISTS payment_verify_tokens (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      token TEXT UNIQUE NOT NULL,
      lead_id INTEGER NOT NULL,
      user_id INTEGER NOT NULL,
      expires_at TEXT NOT NULL,
      used_at TEXT,
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      FOREIGN KEY (lead_id) REFERENCES leads(id) ON DELETE CASCADE
    );
  `);
    // Custom email templates per user
    db.exec(`
    CREATE TABLE IF NOT EXISTS email_templates (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      user_id INTEGER NOT NULL,
      type TEXT NOT NULL,
      subject TEXT NOT NULL DEFAULT '',
      html_body TEXT NOT NULL DEFAULT '',
      updated_at TEXT NOT NULL DEFAULT (datetime('now')),
      UNIQUE(user_id, type),
      FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
    );
  `);
    // Brain insights — auto-learning from closed conversations
    db.exec(`
    CREATE TABLE IF NOT EXISTS brain_insights (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      user_id INTEGER NOT NULL,
      lead_id INTEGER,
      outcome TEXT NOT NULL CHECK(outcome IN ('won', 'lost')),
      summary TEXT NOT NULL,
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
    );
    CREATE INDEX IF NOT EXISTS idx_brain_insights_user ON brain_insights(user_id);
  `);
    // Business sub-users: link users to their parent business account
    try {
        db.exec("ALTER TABLE users ADD COLUMN parent_user_id INTEGER REFERENCES users(id) ON DELETE CASCADE");
    }
    catch (_) { }
    // Granular module permissions for sub-users (JSON object)
    try {
        db.exec("ALTER TABLE users ADD COLUMN permissions TEXT");
    }
    catch (_) { }
    // Human-readable label for sub-user role (e.g. "Vendedor", "Soporte")
    try {
        db.exec("ALTER TABLE users ADD COLUMN member_label TEXT NOT NULL DEFAULT 'Miembro'");
    }
    catch (_) { }
    // ── Meta Ads connection credentials ─────────────────────────────────────────
    try {
        db.exec("ALTER TABLE users ADD COLUMN meta_ads_token TEXT NOT NULL DEFAULT ''");
    }
    catch (_) { }
    try {
        db.exec("ALTER TABLE users ADD COLUMN meta_ads_account_id TEXT NOT NULL DEFAULT ''");
    }
    catch (_) { }
    // ── E-commerce: abandoned cart recovery + webhook integration ───────────────
    db.exec(`
    CREATE TABLE IF NOT EXISTS ecommerce_settings (
      user_id INTEGER PRIMARY KEY,
      abandoned_cart_enabled INTEGER NOT NULL DEFAULT 1,
      abandoned_cart_hours INTEGER NOT NULL DEFAULT 2,
      recovery_message TEXT NOT NULL DEFAULT 'Hola {nombre}! 👋 Vi que estabas interesado en {producto}. ¿Pudiste completar tu compra? Si tienes alguna duda puedo ayudarte ahora mismo 😊',
      webhook_secret TEXT NOT NULL DEFAULT '',
      FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS cart_links_sent (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      user_id INTEGER NOT NULL,
      lead_id INTEGER NOT NULL,
      product_name TEXT NOT NULL DEFAULT '',
      purchase_url TEXT NOT NULL DEFAULT '',
      sent_at TEXT NOT NULL DEFAULT (datetime('now')),
      recovered INTEGER NOT NULL DEFAULT 0,
      recovered_at TEXT,
      purchased INTEGER NOT NULL DEFAULT 0,
      purchased_at TEXT,
      FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
      FOREIGN KEY (lead_id) REFERENCES leads(id) ON DELETE CASCADE
    );
    CREATE INDEX IF NOT EXISTS idx_cart_links_sent_lead ON cart_links_sent(user_id, lead_id, sent_at);
  `);
    // Add label column for custom email templates (user-defined names)
    try {
        db.exec("ALTER TABLE email_templates ADD COLUMN label TEXT");
    }
    catch (_) { }
    // Add enabled toggle per template (1 = active, 0 = disabled — system templates are enabled by default)
    try {
        db.exec("ALTER TABLE email_templates ADD COLUMN enabled INTEGER NOT NULL DEFAULT 1");
    }
    catch (_) { }
    // ── Feature: Lead Assignment ─────────────────────────────────────────────────
    migrate('ALTER TABLE leads ADD COLUMN assigned_to INTEGER REFERENCES users(id) ON DELETE SET NULL');
    // ── Feature: Custom Fields ───────────────────────────────────────────────────
    db.exec(`CREATE TABLE IF NOT EXISTS custom_field_defs (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  user_id INTEGER NOT NULL,
  name TEXT NOT NULL,
  field_key TEXT NOT NULL,
  field_type TEXT NOT NULL DEFAULT 'text',
  options TEXT,
  required INTEGER NOT NULL DEFAULT 0,
  position INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS custom_field_values (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  lead_id INTEGER NOT NULL,
  field_def_id INTEGER NOT NULL,
  value TEXT NOT NULL DEFAULT '',
  updated_at TEXT NOT NULL DEFAULT (datetime('now')),
  FOREIGN KEY (lead_id) REFERENCES leads(id) ON DELETE CASCADE,
  FOREIGN KEY (field_def_id) REFERENCES custom_field_defs(id) ON DELETE CASCADE,
  UNIQUE(lead_id, field_def_id)
);`);
    // ── Feature: SLA ─────────────────────────────────────────────────────────────
    migrate('ALTER TABLE leads ADD COLUMN last_customer_msg_at TEXT');
    db.exec(`CREATE TABLE IF NOT EXISTS sla_settings (
  user_id INTEGER PRIMARY KEY,
  enabled INTEGER NOT NULL DEFAULT 1,
  warning_hours REAL NOT NULL DEFAULT 2,
  critical_hours REAL NOT NULL DEFAULT 8,
  FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
);`);
    // ── Feature: Pipeline Rules (automation columns) ────────────────────────────
    migrate("ALTER TABLE automations ADD COLUMN automation_type TEXT NOT NULL DEFAULT 'flow'");
    migrate("ALTER TABLE automations ADD COLUMN trigger_stage TEXT");
    migrate("ALTER TABLE automations ADD COLUMN trigger_days INTEGER NOT NULL DEFAULT 2");
    migrate("ALTER TABLE automations ADD COLUMN enabled INTEGER NOT NULL DEFAULT 1");
    migrate("ALTER TABLE automations ADD COLUMN action_type TEXT NOT NULL DEFAULT 'message'");
    migrate("ALTER TABLE automations ADD COLUMN action_stage TEXT");
    migrate("ALTER TABLE automations ADD COLUMN action_message TEXT");
    migrate("ALTER TABLE automations ADD COLUMN leads_affected INTEGER NOT NULL DEFAULT 0");
    migrate("ALTER TABLE automations ADD COLUMN last_run TEXT");
    // ── Feature: Product Catalog ─────────────────────────────────────────────────
    db.exec(`
    CREATE TABLE IF NOT EXISTS catalog_products (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      user_id INTEGER NOT NULL,
      name TEXT NOT NULL,
      category TEXT NOT NULL DEFAULT '',
      price TEXT NOT NULL DEFAULT '',
      description TEXT NOT NULL DEFAULT '',
      variants TEXT NOT NULL DEFAULT '[]',
      notes TEXT NOT NULL DEFAULT '',
      purchase_url TEXT NOT NULL DEFAULT '',
      active INTEGER NOT NULL DEFAULT 1,
      position INTEGER NOT NULL DEFAULT 0,
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      updated_at TEXT NOT NULL DEFAULT (datetime('now')),
      FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
    );
    CREATE INDEX IF NOT EXISTS idx_catalog_products_user ON catalog_products(user_id);
  `);
    // ── Feature: Lead Capture Forms ──────────────────────────────────────────────
    db.exec(`
    CREATE TABLE IF NOT EXISTS lead_capture_forms (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      user_id INTEGER NOT NULL,
      name TEXT NOT NULL,
      headline TEXT NOT NULL DEFAULT '',
      description TEXT NOT NULL DEFAULT '',
      fields TEXT NOT NULL DEFAULT '{"name":true,"email":false,"phone":false,"company":false,"message":false}',
      greeting_message TEXT NOT NULL DEFAULT '',
      initial_status TEXT NOT NULL DEFAULT 'Nuevo',
      redirect_url TEXT NOT NULL DEFAULT '',
      active INTEGER NOT NULL DEFAULT 1,
      leads_captured INTEGER NOT NULL DEFAULT 0,
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
    );
    CREATE INDEX IF NOT EXISTS idx_lead_capture_forms_user ON lead_capture_forms(user_id);
  `);
    // ── Feature: Drip Sequences ──────────────────────────────────────────────────
    db.exec(`
    CREATE TABLE IF NOT EXISTS drip_sequences (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      user_id INTEGER NOT NULL,
      name TEXT NOT NULL,
      enabled INTEGER NOT NULL DEFAULT 1,
      enrollments INTEGER NOT NULL DEFAULT 0,
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS drip_steps (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      sequence_id INTEGER NOT NULL,
      day_offset INTEGER NOT NULL DEFAULT 0,
      message TEXT NOT NULL,
      position INTEGER NOT NULL DEFAULT 0,
      FOREIGN KEY (sequence_id) REFERENCES drip_sequences(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS drip_enrollments (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      sequence_id INTEGER NOT NULL,
      lead_id INTEGER NOT NULL,
      user_id INTEGER NOT NULL,
      enrolled_at TEXT NOT NULL DEFAULT (datetime('now')),
      status TEXT NOT NULL DEFAULT 'active',
      current_step INTEGER NOT NULL DEFAULT 0,
      next_send_at TEXT,
      UNIQUE(sequence_id, lead_id),
      FOREIGN KEY (sequence_id) REFERENCES drip_sequences(id) ON DELETE CASCADE,
      FOREIGN KEY (lead_id) REFERENCES leads(id) ON DELETE CASCADE,
      FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
    );

    CREATE INDEX IF NOT EXISTS idx_drip_sequences_user ON drip_sequences(user_id);
    CREATE INDEX IF NOT EXISTS idx_drip_steps_sequence ON drip_steps(sequence_id);
    CREATE INDEX IF NOT EXISTS idx_drip_enrollments_user ON drip_enrollments(user_id);
    CREATE INDEX IF NOT EXISTS idx_drip_enrollments_next ON drip_enrollments(next_send_at, status);
  `);
    // ── Pipeline rule execution log (prevent re-firing on same lead) ─────────────
    db.exec(`
    CREATE TABLE IF NOT EXISTS pipeline_rule_log (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      rule_id INTEGER NOT NULL,
      lead_id INTEGER NOT NULL,
      executed_at TEXT NOT NULL DEFAULT (datetime('now')),
      action_type TEXT NOT NULL DEFAULT 'message',
      FOREIGN KEY (rule_id) REFERENCES automations(id) ON DELETE CASCADE,
      FOREIGN KEY (lead_id) REFERENCES leads(id) ON DELETE CASCADE
    );
    CREATE INDEX IF NOT EXISTS idx_pipeline_rule_log ON pipeline_rule_log(rule_id, lead_id, executed_at);
  `);
    seedSuperAdmin(db);
}
function seedSuperAdmin(db) {
    const existing = db.prepare("SELECT id FROM users WHERE email = 'admin@sellia.com'").get();
    if (existing)
        return;
    const hash = bcrypt.hashSync('Sellia2024!', 10);
    const result = db.prepare("INSERT INTO users (email, password_hash, name, company, role) VALUES (?, ?, ?, ?, ?)").run('admin@sellia.com', hash, 'Super Admin', 'Sellia', 'superadmin');
    const adminId = result.lastInsertRowid;
    db.prepare('INSERT INTO user_features (user_id, plan) VALUES (?, ?)').run(adminId, 'Enterprise');
}
export function seedIntegrations(userId) {
    const db = getDb();
    const existing = db.prepare('SELECT COUNT(*) as count FROM integrations WHERE user_id = ?').get(userId);
    if (existing.count > 0)
        return;
    const integrations = [
        { name: 'WhatsApp Business API', category: 'Canales', status: 'connected', icon: '💬', desc: 'Conecta tu número oficial de WhatsApp.' },
        { name: 'Instagram Direct', category: 'Canales', status: 'connected', icon: '📸', desc: 'Automatiza respuestas en Instagram.' },
        { name: 'Facebook Messenger', category: 'Canales', status: 'connected', icon: '📘', desc: 'Atiende clientes desde tu Fanpage.' },
        { name: 'HubSpot CRM', category: 'CRM', status: 'disconnected', icon: '🟧', desc: 'Sincroniza leads y actividades.' },
        { name: 'Salesforce', category: 'CRM', status: 'disconnected', icon: '☁️', desc: 'Integración bidireccional de datos.' },
        { name: 'Stripe', category: 'Pagos', status: 'disconnected', icon: '💳', desc: 'Procesa pagos directamente en el chat.' },
        { name: 'Google Calendar', category: 'Productividad', status: 'connected', icon: '📅', desc: 'Permite a los leads agendar citas.' },
        { name: 'Meta Ads', category: 'Marketing', status: 'connected', icon: '🎯', desc: 'Sincroniza audiencias y conversiones.' },
        { name: 'Google Ads', category: 'Marketing', status: 'disconnected', icon: '🔍', desc: 'Optimiza campañas con datos offline.' },
    ];
    const stmt = db.prepare('INSERT INTO integrations (user_id, name, category, status, icon, description) VALUES (?, ?, ?, ?, ?, ?)');
    const insertMany = db.transaction((items) => {
        for (const i of items) {
            stmt.run(userId, i.name, i.category, i.status, i.icon, i.desc);
        }
    });
    insertMany(integrations);
}
