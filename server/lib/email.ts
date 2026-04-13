import nodemailer from 'nodemailer';
import { getDb } from '../db.js';

// ─── Gmail OAuth sending ──────────────────────────────────────────────────────

async function sendViaGmailOAuth(userId: number, to: string, subject: string, html: string): Promise<boolean> {
  try {
    const db = getDb();
    const tokenRow = db.prepare('SELECT * FROM gmail_tokens WHERE user_id = ?').get(userId) as any;
    if (!tokenRow) return false;

    let accessToken: string = tokenRow.access_token;
    const expiry = tokenRow.expiry_date ? new Date(tokenRow.expiry_date).getTime() : 0;

    // Refresh token if expired or expiring in the next 5 minutes
    if (Date.now() >= expiry - 5 * 60 * 1000 && tokenRow.refresh_token) {
      const refreshRes = await fetch('https://oauth2.googleapis.com/token', {
        method: 'POST',
        headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
        body: new URLSearchParams({
          client_id: process.env.GOOGLE_CLIENT_ID || '',
          client_secret: process.env.GOOGLE_CLIENT_SECRET || '',
          refresh_token: tokenRow.refresh_token,
          grant_type: 'refresh_token',
        }),
      });
      const refreshed = await refreshRes.json() as any;
      if (refreshed.access_token) {
        accessToken = refreshed.access_token;
        const newExpiry = new Date(Date.now() + (refreshed.expires_in || 3600) * 1000).toISOString();
        db.prepare('UPDATE gmail_tokens SET access_token = ?, expiry_date = ? WHERE user_id = ?')
          .run(accessToken, newExpiry, userId);
      } else {
        // Token refresh failed — remove stale token
        db.prepare('DELETE FROM gmail_tokens WHERE user_id = ?').run(userId);
        console.warn(`[Email] Gmail token refresh failed for user ${userId}, removed stale token`);
        return false;
      }
    }

    // Build RFC 2822 email message
    const encodedSubject = `=?UTF-8?B?${Buffer.from(subject).toString('base64')}?=`;
    const rawMessage = [
      `From: ${tokenRow.gmail_email}`,
      `To: ${to}`,
      `Subject: ${encodedSubject}`,
      'MIME-Version: 1.0',
      'Content-Type: text/html; charset=UTF-8',
      'Content-Transfer-Encoding: base64',
      '',
      Buffer.from(html).toString('base64'),
    ].join('\r\n');

    const encodedMessage = Buffer.from(rawMessage)
      .toString('base64')
      .replace(/\+/g, '-')
      .replace(/\//g, '_')
      .replace(/=+$/, '');

    const gmailRes = await fetch('https://gmail.googleapis.com/gmail/v1/users/me/messages/send', {
      method: 'POST',
      headers: {
        'Authorization': `Bearer ${accessToken}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({ raw: encodedMessage }),
    });

    if (gmailRes.ok) {
      console.log(`[Email] ✓ Sent via Gmail (${tokenRow.gmail_email}) to ${to}: ${subject}`);
      return true;
    }
    const errText = await gmailRes.text();
    console.warn(`[Email] Gmail API send failed: ${errText}`);
    return false;
  } catch (err: any) {
    console.error('[Email] Gmail OAuth error:', err.message);
    return false;
  }
}

export interface SmtpConfig {
  host: string;
  port: number;
  secure: boolean;
  user: string;
  pass: string;
  fromName: string;
  fromEmail: string;
  enabled: boolean;
}

export function getSmtpConfig(): SmtpConfig | null {
  try {
    const db = getDb();
    const get = (key: string) => (db.prepare('SELECT value FROM global_settings WHERE key = ?').get(key) as any)?.value;

    const host = get('smtp_host');
    const user = get('smtp_user');
    const pass = get('smtp_pass');
    const enabled = get('smtp_enabled');

    if (!host || !user || !pass || enabled !== '1') return null;

    return {
      host,
      port: parseInt(get('smtp_port') || '587', 10),
      secure: get('smtp_secure') === '1',
      user,
      pass,
      fromName: get('smtp_from_name') || 'Sellia',
      fromEmail: get('smtp_from_email') || user,
      enabled: true,
    };
  } catch {
    return null;
  }
}

export async function sendEmail(to: string, subject: string, html: string, userId?: number): Promise<boolean> {
  // Try Gmail OAuth first if the user has connected their Gmail account
  if (userId) {
    const sent = await sendViaGmailOAuth(userId, to, subject, html);
    if (sent) return true;
  }

  const config = getSmtpConfig();
  if (!config) {
    console.warn(`[Email] Skipped (no Gmail connected and SMTP not configured) → ${to}: ${subject}`);
    return false;
  }

  try {
    const transporter = nodemailer.createTransport({
      host: config.host,
      port: config.port,
      secure: config.secure,
      auth: { user: config.user, pass: config.pass },
    });

    await transporter.sendMail({
      from: `"${config.fromName}" <${config.fromEmail}>`,
      to,
      subject,
      html,
    });

    console.log(`[Email] ✓ Sent to ${to}: ${subject}`);
    return true;
  } catch (err: any) {
    console.error(`[Email] ✗ Failed to send to ${to}:`, err.message);
    return false;
  }
}

// ─── Custom template support ─────────────────────────────────────────────────

export function renderTemplate(html: string, vars: Record<string, string>): string {
  return html.replace(/\{\{(\w+)\}\}/g, (_, key) => vars[key] ?? '');
}

export function getCustomTemplate(userId: number, type: string): { subject: string; html_body: string } | null {
  try {
    const db = getDb();
    const row = db.prepare('SELECT subject, html_body, enabled FROM email_templates WHERE user_id = ? AND type = ?').get(userId, type) as any;
    if (!row || !row.html_body?.trim()) return null;
    if (row.enabled === 0) return null; // treat disabled as "no custom template" — but caller should also check isTemplateEnabled
    return { subject: row.subject, html_body: row.html_body };
  } catch { return null; }
}

// Returns false only when a DB row explicitly disables this template type. Default: enabled.
export function isTemplateEnabled(userId: number, type: string): boolean {
  try {
    const db = getDb();
    const row = db.prepare('SELECT enabled FROM email_templates WHERE user_id = ? AND type = ?').get(userId, type) as any;
    if (!row) return true; // no row means default (enabled)
    return row.enabled !== 0;
  } catch { return true; }
}

// ─── Email templates ──────────────────────────────────────────────────────────

export function bookingEmailHtml(opts: {
  leadName: string;
  fecha: string;
  horaInicio: string;
  horaFin?: string;
  titulo: string;
  descripcion?: string;
  ubicacion?: string;
  forAdmin?: boolean;
  meetingLink?: string;
  rut?: string;
}): string {
  const role = opts.forAdmin ? 'Se agendó una nueva cita en Sellia' : 'Tu cita ha sido confirmada';
  const greeting = opts.forAdmin
    ? `<p>Se ha agendado automáticamente una cita con <strong>${opts.leadName}</strong>.</p>`
    : `<p>Hola <strong>${opts.leadName}</strong>, tu cita ha sido confirmada exitosamente.</p>`;

  // Build Google Calendar link (opens Google Calendar with event pre-filled, no auth needed)
  const gcalLink = (() => {
    if (opts.forAdmin) return '';
    try {
      const start = opts.fecha.replace(/-/g, '') + 'T' + opts.horaInicio.replace(':', '') + '00';
      const endTime = opts.horaFin || opts.horaInicio;
      const end = opts.fecha.replace(/-/g, '') + 'T' + endTime.replace(':', '') + '00';
      const params = new URLSearchParams({
        action: 'TEMPLATE',
        text: opts.titulo,
        dates: `${start}/${end}`,
        details: opts.descripcion || '',
        location: opts.ubicacion || '',
      });
      return `https://calendar.google.com/calendar/render?${params.toString()}`;
    } catch { return ''; }
  })();

  const meetingBlock = opts.meetingLink ? `
    <div style="background: #eff6ff; border: 1px solid #bfdbfe; border-radius: 8px; padding: 16px; margin: 16px 0; text-align: center;">
      <p style="margin: 0 0 8px 0; font-weight: bold; color: #1d4ed8;">🎥 Reunión virtual</p>
      <a href="${opts.meetingLink}" style="display: inline-block; background: #2563eb; color: white; padding: 10px 24px; border-radius: 8px; text-decoration: none; font-weight: bold;">
        Unirse a la reunión
      </a>
      <p style="margin: 8px 0 0 0; font-size: 12px; color: #64748b;">${opts.meetingLink}</p>
    </div>` : '';

  const gcalBlock = gcalLink ? `
    <div style="text-align: center; margin: 20px 0;">
      <a href="${gcalLink}" target="_blank" style="display: inline-block; background: #4285f4; color: white; padding: 12px 28px; border-radius: 8px; text-decoration: none; font-weight: bold; font-size: 15px;">
        Agregar a Google Calendar
      </a>
    </div>` : '';

  return `
<!DOCTYPE html>
<html>
<body style="font-family: Arial, sans-serif; background: #f9fafb; padding: 24px; color: #111;">
  <div style="max-width: 520px; margin: 0 auto; background: #fff; border-radius: 12px; padding: 32px; box-shadow: 0 2px 8px rgba(0,0,0,0.08);">
    <div style="text-align:center; margin-bottom: 24px;">
      <span style="font-size: 36px;">📅</span>
      <h2 style="margin: 8px 0; color: #6366f1;">${role}</h2>
    </div>
    ${greeting}
    <div style="background: #f0f0ff; border-radius: 8px; padding: 16px; margin: 16px 0;">
      <p style="margin: 4px 0;"><strong>📌 Cita:</strong> ${opts.titulo}</p>
      <p style="margin: 4px 0;"><strong>📆 Fecha:</strong> ${opts.fecha}</p>
      <p style="margin: 4px 0;"><strong>🕐 Hora:</strong> ${opts.horaInicio}${opts.horaFin ? ` – ${opts.horaFin}` : ''}</p>
      ${opts.ubicacion ? `<p style="margin: 4px 0;"><strong>📍 Lugar:</strong> ${opts.ubicacion}</p>` : ''}
      ${opts.descripcion ? `<p style="margin: 4px 0;"><strong>📝 Descripción:</strong> ${opts.descripcion}</p>` : ''}
      ${opts.rut ? `<p style="margin: 4px 0;"><strong>🪪 RUT:</strong> ${opts.rut}</p>` : ''}
    </div>
    ${meetingBlock}
    ${gcalBlock}
    <p style="color: #666; font-size: 13px; margin-top: 24px;">Enviado por Sellia · Tu plataforma de ventas con IA</p>
  </div>
</body>
</html>`;
}

export function saleEmailHtml(opts: { leadName: string; phone: string; forAdmin?: boolean; monto?: string; descripcion?: string }): string {
  if (!opts.forAdmin) {
    return `
<!DOCTYPE html>
<html>
<body style="font-family: Arial, sans-serif; background: #f9fafb; padding: 24px; color: #111;">
  <div style="max-width: 520px; margin: 0 auto; background: #fff; border-radius: 12px; padding: 32px; box-shadow: 0 2px 8px rgba(0,0,0,0.08);">
    <div style="text-align:center; margin-bottom: 24px;">
      <span style="font-size: 36px;">🎉</span>
      <h2 style="margin: 8px 0; color: #22c55e;">¡Gracias por tu compra, ${opts.leadName}!</h2>
    </div>
    <p>Tu compra ha sido registrada exitosamente. En breve nos pondremos en contacto contigo para coordinar los próximos pasos.</p>
    <div style="background: #f0fff4; border-radius: 8px; padding: 16px; margin: 16px 0;">
      <p style="margin: 4px 0;"><strong>👤 Nombre:</strong> ${opts.leadName}</p>
      ${opts.monto ? `<p style="margin: 4px 0;"><strong>💰 Monto:</strong> ${opts.monto}</p>` : ''}
      ${opts.descripcion ? `<p style="margin: 4px 0;"><strong>📋 Concepto:</strong> ${opts.descripcion}</p>` : ''}
    </div>
    <p>Si tienes alguna pregunta, escríbenos directamente por WhatsApp.</p>
    <p style="color: #666; font-size: 13px; margin-top: 24px;">Enviado por Sellia · Tu plataforma de ventas con IA</p>
  </div>
</body>
</html>`;
  }
  return `
<!DOCTYPE html>
<html>
<body style="font-family: Arial, sans-serif; background: #f9fafb; padding: 24px; color: #111;">
  <div style="max-width: 520px; margin: 0 auto; background: #fff; border-radius: 12px; padding: 32px; box-shadow: 0 2px 8px rgba(0,0,0,0.08);">
    <div style="text-align:center; margin-bottom: 24px;">
      <span style="font-size: 36px;">🎉</span>
      <h2 style="margin: 8px 0; color: #22c55e;">¡Venta Cerrada!</h2>
    </div>
    <p>El agente IA de Sellia cerró exitosamente una venta con <strong>${opts.leadName}</strong> (WhatsApp: +${opts.phone}).</p>
    <div style="background: #f0fff4; border-radius: 8px; padding: 16px; margin: 16px 0;">
      <p style="margin: 4px 0;"><strong>👤 Cliente:</strong> ${opts.leadName}</p>
      <p style="margin: 4px 0;"><strong>📱 WhatsApp:</strong> +${opts.phone}</p>
      ${opts.monto ? `<p style="margin: 4px 0;"><strong>💰 Monto:</strong> ${opts.monto}</p>` : ''}
      ${opts.descripcion ? `<p style="margin: 4px 0;"><strong>📋 Concepto:</strong> ${opts.descripcion}</p>` : ''}
    </div>
    <p style="color: #666; font-size: 13px; margin-top: 24px;">Enviado por Sellia · Tu plataforma de ventas con IA</p>
  </div>
</body>
</html>`;
}

export function collectionPlanEmailHtml(opts: {
  debtorName: string;
  installmentsCount: number;
  amountPerInstallment: string;
  totalAmount: string;
  firstDueDate: string;
  payLink?: string;
  bankInfo?: string;
  forAdmin?: boolean;
}): string {
  const title = opts.forAdmin ? 'Nuevo plan de cobranza registrado' : 'Tu plan de pago ha sido confirmado';
  const greeting = opts.forAdmin
    ? `<p>Se ha creado un plan de pago para <strong>${opts.debtorName}</strong>.</p>`
    : `<p>Hola <strong>${opts.debtorName}</strong>, tu plan de pago ha sido registrado exitosamente.</p>`;
  return `<!DOCTYPE html>
<html>
<body style="font-family: Arial, sans-serif; background: #f9fafb; padding: 24px; color: #111;">
  <div style="max-width: 520px; margin: 0 auto; background: #fff; border-radius: 12px; padding: 32px; box-shadow: 0 2px 8px rgba(0,0,0,0.08);">
    <div style="text-align:center; margin-bottom: 24px;">
      <span style="font-size: 36px;">💳</span>
      <h2 style="margin: 8px 0; color: #6366f1;">${title}</h2>
    </div>
    ${greeting}
    <div style="background: #f0f0ff; border-radius: 8px; padding: 16px; margin: 16px 0;">
      <p style="margin: 4px 0;"><strong>💰 Total:</strong> $${opts.totalAmount}</p>
      <p style="margin: 4px 0;"><strong>📅 Cuotas:</strong> ${opts.installmentsCount} × $${opts.amountPerInstallment}</p>
      <p style="margin: 4px 0;"><strong>🗓️ Primera cuota:</strong> ${opts.firstDueDate}</p>
      ${opts.payLink ? `<p style="margin: 4px 0;"><strong>🔗 Link de pago:</strong> <a href="${opts.payLink}">${opts.payLink}</a></p>` : ''}
      ${opts.bankInfo ? `<p style="margin: 4px 0;"><strong>🏦 Transferencia:</strong> ${opts.bankInfo}</p>` : ''}
    </div>
    <p style="color: #666; font-size: 13px; margin-top: 24px;">Recibirás recordatorios automáticos antes de cada vencimiento. · Enviado por Sellia</p>
  </div>
</body>
</html>`;
}

export function collectionReminderEmailHtml(opts: {
  debtorName: string;
  installmentNum: number;
  amount: string;
  dueDate: string;
  msgType: string;
  payLink?: string;
  bankInfo?: string;
}): string {
  const titles: Record<string, string> = {
    reminder_5d: '📅 Recordatorio de pago — faltan 5 días',
    due_day: '⚠️ Tu cuota vence hoy',
    late_3d: '🔔 Cuota vencida — 3 días de atraso',
    late_7d: '❗ Cuota vencida — 7 días de atraso',
    late_15d: '🚨 Cuota vencida — 15 días de atraso',
  };
  const title = titles[opts.msgType] || 'Recordatorio de pago';
  return `<!DOCTYPE html>
<html>
<body style="font-family: Arial, sans-serif; background: #f9fafb; padding: 24px; color: #111;">
  <div style="max-width: 520px; margin: 0 auto; background: #fff; border-radius: 12px; padding: 32px; box-shadow: 0 2px 8px rgba(0,0,0,0.08);">
    <div style="text-align:center; margin-bottom: 24px;">
      <h2 style="margin: 8px 0; color: #f59e0b;">${title}</h2>
    </div>
    <p>Hola <strong>${opts.debtorName}</strong>, te recordamos que tu cuota N°${opts.installmentNum} está pendiente.</p>
    <div style="background: #fffbeb; border-radius: 8px; padding: 16px; margin: 16px 0; border-left: 4px solid #f59e0b;">
      <p style="margin: 4px 0;"><strong>💰 Monto:</strong> $${opts.amount}</p>
      <p style="margin: 4px 0;"><strong>📅 Vencimiento:</strong> ${opts.dueDate}</p>
      ${opts.payLink ? `<p style="margin: 4px 0;"><strong>🔗 Pagar online:</strong> <a href="${opts.payLink}">${opts.payLink}</a></p>` : ''}
      ${opts.bankInfo ? `<p style="margin: 4px 0;"><strong>🏦 Transferencia:</strong> ${opts.bankInfo}</p>` : ''}
    </div>
    <p style="color: #666; font-size: 13px; margin-top: 24px;">Enviado por Sellia · Si ya realizaste el pago, ignora este mensaje.</p>
  </div>
</body>
</html>`;
}

export function humanEscalationEmailHtml(opts: { leadName: string; phone: string; lastMessage: string; leadId?: number; appUrl?: string }): string {
  const chatUrl = opts.leadId ? `${opts.appUrl || 'https://app.sellia.cl'}/chats?lead=${opts.leadId}` : `${opts.appUrl || 'https://app.sellia.cl'}/chats`;
  return `
<!DOCTYPE html>
<html>
<body style="font-family: Arial, sans-serif; background: #f9fafb; padding: 24px; color: #111;">
  <div style="max-width: 520px; margin: 0 auto; background: #fff; border-radius: 12px; padding: 32px; box-shadow: 0 2px 8px rgba(0,0,0,0.08);">
    <div style="text-align:center; margin-bottom: 24px;">
      <span style="font-size: 36px;">👤</span>
      <h2 style="margin: 8px 0; color: #f59e0b;">Chat derivado a atención humana</h2>
    </div>
    <p>El agente IA derivó el siguiente chat a tu equipo porque requiere atención humana.</p>
    <div style="background: #fffbeb; border: 1px solid #fde68a; border-radius: 8px; padding: 16px; margin: 16px 0;">
      <p style="margin: 4px 0;"><strong>👤 Cliente:</strong> ${opts.leadName}</p>
      <p style="margin: 4px 0;"><strong>📱 WhatsApp:</strong> +${opts.phone}</p>
      ${opts.lastMessage ? `<p style="margin: 8px 0 4px 0;"><strong>💬 Último mensaje:</strong></p><p style="margin: 0; color: #555; font-style: italic;">"${opts.lastMessage}"</p>` : ''}
    </div>
    <div style="text-align:center; margin: 24px 0;">
      <a href="${chatUrl}" style="display:inline-block; background:#f59e0b; color:#fff; text-decoration:none; padding:14px 32px; border-radius:8px; font-size:16px; font-weight:bold;">
        💬 Abrir conversación en Sellia
      </a>
    </div>
    <p style="color: #666; font-size: 13px; margin-top: 24px;">Enviado por Sellia · Tu plataforma de ventas con IA</p>
  </div>
</body>
</html>`;
}

export function paymentPendingEmailHtml(opts: { leadName: string; phone: string; monto?: number; concepto?: string; fecha?: string; verifyUrl?: string }): string {
  return `
<!DOCTYPE html>
<html>
<body style="font-family: Arial, sans-serif; background: #f9fafb; padding: 24px; color: #111;">
  <div style="max-width: 520px; margin: 0 auto; background: #fff; border-radius: 12px; padding: 32px; box-shadow: 0 2px 8px rgba(0,0,0,0.08);">
    <div style="text-align:center; margin-bottom: 24px;">
      <span style="font-size: 36px;">💳</span>
      <h2 style="margin: 8px 0; color: #10b981;">Pago pendiente de verificación</h2>
    </div>
    <p>Un cliente está listo para pagar. El agente IA está <strong>pausado</strong> esperando tu verificación.</p>
    <div style="background: #ecfdf5; border: 1px solid #6ee7b7; border-radius: 8px; padding: 16px; margin: 16px 0;">
      <p style="margin: 4px 0;"><strong>👤 Cliente:</strong> ${opts.leadName}</p>
      ${opts.phone ? `<p style="margin: 4px 0;"><strong>📱 WhatsApp:</strong> +${opts.phone}</p>` : ''}
      ${opts.monto ? `<p style="margin: 4px 0;"><strong>💰 Monto:</strong> $${opts.monto.toLocaleString('es-CL')} CLP</p>` : ''}
      ${opts.concepto ? `<p style="margin: 4px 0;"><strong>📋 Concepto:</strong> ${opts.concepto}</p>` : ''}
      ${opts.fecha ? `<p style="margin: 4px 0;"><strong>📅 Fecha reserva:</strong> ${opts.fecha}</p>` : ''}
    </div>
    <p style="color: #444;">Verifica el pago en tu banco y confirma con un clic — el agente enviará la confirmación al cliente automáticamente.</p>
    ${opts.verifyUrl ? `
    <div style="text-align:center; margin: 24px 0;">
      <a href="${opts.verifyUrl}" style="display:inline-block; background:#10b981; color:#fff; text-decoration:none; padding:14px 32px; border-radius:8px; font-size:16px; font-weight:bold;">
        ✅ Verificar pago — el agente continuará solo
      </a>
      <p style="color:#888; font-size:11px; margin-top:8px;">Este link es de un solo uso y expira en 48 horas.</p>
    </div>
    ` : `<p style="color: #444;">Ingresa a Sellia y haz clic en <strong>"✅ Verificar pago"</strong> en el chat del cliente.</p>`}
    <p style="color: #666; font-size: 13px; margin-top: 24px;">Enviado por Sellia · Tu plataforma de ventas con IA</p>
  </div>
</body>
</html>`;
}

export function testDriveEmailHtml(opts: { leadName: string; rut?: string; email?: string; fecha: string; horaInicio: string; modelo?: string; ubicacion?: string; forAdmin?: boolean; gcalLink?: string }): string {
  const role = opts.forAdmin ? 'Nuevo Test Drive agendado' : 'Tu Test Drive está confirmado';
  return `
<!DOCTYPE html>
<html>
<body style="font-family: Arial, sans-serif; background: #f9fafb; padding: 24px; color: #111;">
  <div style="max-width: 520px; margin: 0 auto; background: #fff; border-radius: 12px; padding: 32px; box-shadow: 0 2px 8px rgba(0,0,0,0.08);">
    <div style="text-align:center; margin-bottom: 24px;">
      <span style="font-size: 36px;">🚗</span>
      <h2 style="margin: 8px 0; color: #6366f1;">${role}</h2>
    </div>
    ${opts.forAdmin
      ? `<p>Se ha agendado un test drive con <strong>${opts.leadName}</strong>.</p>`
      : `<p>Hola <strong>${opts.leadName}</strong>, tu test drive ha sido confirmado.</p>`}
    <div style="background: #f0f0ff; border-radius: 8px; padding: 16px; margin: 16px 0;">
      <p style="margin: 4px 0;"><strong>👤 Nombre:</strong> ${opts.leadName}</p>
      ${opts.rut ? `<p style="margin: 4px 0;"><strong>🪪 RUT:</strong> ${opts.rut}</p>` : ''}
      ${opts.email ? `<p style="margin: 4px 0;"><strong>📧 Email:</strong> ${opts.email}</p>` : ''}
      ${opts.modelo ? `<p style="margin: 4px 0;"><strong>🚘 Vehículo:</strong> ${opts.modelo}</p>` : ''}
      <p style="margin: 4px 0;"><strong>📆 Fecha:</strong> ${opts.fecha}</p>
      <p style="margin: 4px 0;"><strong>🕐 Hora:</strong> ${opts.horaInicio}</p>
      ${opts.ubicacion ? `<p style="margin: 4px 0;"><strong>📍 Lugar:</strong> ${opts.ubicacion}</p>` : ''}
    </div>
    ${opts.gcalLink && !opts.forAdmin ? `
    <div style="text-align: center; margin: 20px 0;">
      <a href="${opts.gcalLink}" target="_blank" style="display: inline-block; background: #4285f4; color: white; padding: 12px 28px; border-radius: 8px; text-decoration: none; font-weight: bold; font-size: 15px;">
        Agregar a Google Calendar
      </a>
    </div>` : ''}
    <p style="color: #666; font-size: 13px; margin-top: 24px;">Enviado por Sellia · Tu plataforma de ventas con IA</p>
  </div>
</body>
</html>`;
}

export function infoRequestEmailHtml(opts: { leadName: string; rut?: string; email?: string; phone?: string; interes?: string; forAdmin?: boolean }): string {
  return `
<!DOCTYPE html>
<html>
<body style="font-family: Arial, sans-serif; background: #f9fafb; padding: 24px; color: #111;">
  <div style="max-width: 520px; margin: 0 auto; background: #fff; border-radius: 12px; padding: 32px; box-shadow: 0 2px 8px rgba(0,0,0,0.08);">
    <div style="text-align:center; margin-bottom: 24px;">
      <span style="font-size: 36px;">📋</span>
      <h2 style="margin: 8px 0; color: #6366f1;">${opts.forAdmin ? 'Nueva solicitud de información' : 'Recibimos tu solicitud'}</h2>
    </div>
    ${opts.forAdmin
      ? `<p>Un cliente solicitó más información. Sus datos:</p>`
      : `<p>Hola <strong>${opts.leadName}</strong>, recibimos tu solicitud. Nos pondremos en contacto a la brevedad.</p>`}
    <div style="background: #f0f0ff; border-radius: 8px; padding: 16px; margin: 16px 0;">
      <p style="margin: 4px 0;"><strong>👤 Nombre:</strong> ${opts.leadName}</p>
      ${opts.rut ? `<p style="margin: 4px 0;"><strong>🪪 RUT:</strong> ${opts.rut}</p>` : ''}
      ${opts.email ? `<p style="margin: 4px 0;"><strong>📧 Email:</strong> ${opts.email}</p>` : ''}
      ${opts.phone ? `<p style="margin: 4px 0;"><strong>📱 Teléfono:</strong> +${opts.phone}</p>` : ''}
      ${opts.interes ? `<p style="margin: 4px 0;"><strong>💬 Interés:</strong> ${opts.interes}</p>` : ''}
    </div>
    <p style="color: #666; font-size: 13px; margin-top: 24px;">Enviado por Sellia · Tu plataforma de ventas con IA</p>
  </div>
</body>
</html>`;
}

export function newLeadEmailHtml(opts: { leadName: string; phone: string; channel: string }): string {
  return `
<!DOCTYPE html>
<html>
<body style="font-family: Arial, sans-serif; background: #f9fafb; padding: 24px; color: #111;">
  <div style="max-width: 520px; margin: 0 auto; background: #fff; border-radius: 12px; padding: 32px; box-shadow: 0 2px 8px rgba(0,0,0,0.08);">
    <div style="text-align:center; margin-bottom: 24px;">
      <span style="font-size: 36px;">📱</span>
      <h2 style="margin: 8px 0; color: #6366f1;">Nuevo Lead Recibido</h2>
    </div>
    <p>Un nuevo contacto inició una conversación en <strong>${opts.channel}</strong>.</p>
    <div style="background: #f0f0ff; border-radius: 8px; padding: 16px; margin: 16px 0;">
      <p style="margin: 4px 0;"><strong>👤 Nombre:</strong> ${opts.leadName}</p>
      <p style="margin: 4px 0;"><strong>📱 WhatsApp:</strong> +${opts.phone}</p>
      <p style="margin: 4px 0;"><strong>📡 Canal:</strong> ${opts.channel}</p>
    </div>
    <p style="color: #666; font-size: 13px; margin-top: 24px;">Enviado por Sellia · Tu plataforma de ventas con IA</p>
  </div>
</body>
</html>`;
}
