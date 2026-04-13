/**
 * abandonedCartScheduler.ts
 *
 * Runs every 30 minutes. For each user with abandoned cart recovery enabled:
 *  - Finds leads where a cart link was sent but no purchase confirmed after X hours
 *  - Sends a WhatsApp recovery message
 *  - Marks the record as recovered to avoid duplicate messages
 */
import { getDb } from '../db.js';
async function sendWhatsAppMessage(phoneNumberId, accessToken, to, message) {
    const resp = await fetch(`https://graph.facebook.com/v21.0/${phoneNumberId}/messages`, {
        method: 'POST',
        headers: { 'Authorization': `Bearer ${accessToken}`, 'Content-Type': 'application/json' },
        body: JSON.stringify({ messaging_product: 'whatsapp', to, type: 'text', text: { body: message } }),
    });
    if (!resp.ok)
        throw new Error(`WhatsApp error: ${JSON.stringify(await resp.json().catch(() => ({})))}`);
}
async function checkAbandonedCarts() {
    try {
        const db = getDb();
        // Get all users with abandoned cart recovery enabled
        const configs = db.prepare(`
      SELECT es.*, u.id as user_id
      FROM ecommerce_settings es
      JOIN users u ON u.id = es.user_id
      WHERE es.abandoned_cart_enabled = 1
    `).all();
        for (const cfg of configs) {
            try {
                // Find abandoned carts: link sent, not purchased, not yet recovered, past the threshold
                const abandoned = db.prepare(`
          SELECT cls.*, l.name as lead_name, l.phone_number, l.status as lead_status
          FROM cart_links_sent cls
          JOIN leads l ON l.id = cls.lead_id
          WHERE cls.user_id = ?
            AND cls.purchased = 0
            AND cls.recovered = 0
            AND l.status NOT IN ('Cerrado Ganado', 'Cerrado Perdido')
            AND cls.sent_at <= datetime('now', ? || ' hours')
        `).all(cfg.user_id, `-${cfg.abandoned_cart_hours}`);
                if (abandoned.length === 0)
                    continue;
                const waCfg = db.prepare('SELECT * FROM whatsapp_configs WHERE user_id = ? AND enabled = 1').get(cfg.user_id);
                for (const cart of abandoned) {
                    try {
                        // Mark as recovered immediately to prevent duplicate sends
                        db.prepare(`UPDATE cart_links_sent SET recovered = 1, recovered_at = datetime('now') WHERE id = ?`).run(cart.id);
                        const recoveryMsg = (cfg.recovery_message || 'Hola {nombre}! 👋 Vi que estabas interesado en {producto}. ¿Pudiste completar tu compra? Si tienes alguna duda puedo ayudarte ahora mismo 😊')
                            .replace(/\{nombre\}/gi, cart.lead_name || 'ahí')
                            .replace(/\{producto\}/gi, cart.product_name || 'el producto');
                        if (waCfg && cart.phone_number) {
                            await sendWhatsAppMessage(waCfg.phone_number_id, waCfg.access_token, cart.phone_number, recoveryMsg);
                            db.prepare("INSERT INTO messages (lead_id, role, content, source) VALUES (?, 'assistant', ?, 'bot')").run(cart.lead_id, recoveryMsg);
                            db.prepare("UPDATE leads SET last_activity_at = datetime('now'), updated_at = datetime('now') WHERE id = ?").run(cart.lead_id);
                        }
                        db.prepare('INSERT INTO notifications (user_id, type, title, message, lead_id) VALUES (?, ?, ?, ?, ?)').run(cfg.user_id, 'message', `🛒 Carrito abandonado recuperado: ${cart.lead_name}`, `Se envió mensaje de recuperación a ${cart.lead_name} por "${cart.product_name}". Lleva más de ${cfg.abandoned_cart_hours}h sin completar la compra.`, cart.lead_id);
                        console.log(`[AbandonedCart] Recovery sent to lead ${cart.lead_id} (${cart.lead_name}) for "${cart.product_name}"`);
                    }
                    catch (cartErr) {
                        console.error(`[AbandonedCart] Error for cart ${cart.id}:`, cartErr.message);
                        // Revert recovered flag so it can be retried
                        try {
                            db.prepare('UPDATE cart_links_sent SET recovered = 0 WHERE id = ?').run(cart.id);
                        }
                        catch { /* ignore */ }
                    }
                }
            }
            catch (userErr) {
                console.error(`[AbandonedCart] Error for user ${cfg.user_id}:`, userErr.message);
            }
        }
    }
    catch (err) {
        console.error('[AbandonedCart] Scheduler error:', err.message);
    }
}
export function startAbandonedCartScheduler() {
    // Run every 30 minutes
    setInterval(checkAbandonedCarts, 30 * 60 * 1000);
    // Run once after 2 minutes on startup
    setTimeout(checkAbandonedCarts, 2 * 60 * 1000);
    console.log('[AbandonedCart] Scheduler started (checks every 30 min)');
}
