import OpenAI from 'openai';
import { getDb } from '../db.js';
import { buildKbEmbeddings } from './ragService.js';
function getOpenAIKey() {
    try {
        const db = getDb();
        const row = db.prepare("SELECT value FROM global_settings WHERE key = 'openai_api_key'").get();
        return row?.value || process.env.OPENAI_API_KEY || null;
    }
    catch {
        return process.env.OPENAI_API_KEY || null;
    }
}
export async function learnFromConversation(userId, leadId, outcome) {
    const key = getOpenAIKey();
    if (!key)
        return;
    const db = getDb();
    // Avoid learning from the same lead twice
    const existing = db.prepare('SELECT id FROM brain_insights WHERE lead_id = ?').get(leadId);
    if (existing)
        return;
    const messages = db.prepare("SELECT role, content FROM messages WHERE lead_id = ? AND role IN ('user','assistant') ORDER BY created_at ASC").all(leadId);
    if (messages.length < 3)
        return;
    const conversationText = messages
        .map(m => `${m.role === 'user' ? 'Cliente' : 'Agente'}: ${m.content}`)
        .join('\n')
        .slice(0, 8000);
    const outcomeLabel = outcome === 'won' ? 'VENTA CERRADA (éxito)' : 'LEAD PERDIDO (fracaso)';
    try {
        const openai = new OpenAI({ apiKey: key });
        const resp = await openai.chat.completions.create({
            model: 'gpt-4o-mini',
            temperature: 0.2,
            messages: [
                {
                    role: 'system',
                    content: `Eres un analista de ventas experto. Analiza esta conversación y extrae aprendizajes concretos para mejorar futuras ventas. Resultado final: ${outcomeLabel}.

Responde SOLO con este JSON (sin markdown):
{
  "resumen": "Qué pasó en 2-3 oraciones",
  "factores_clave": "Qué fue determinante para el resultado",
  "objeciones": "Objeciones del cliente y cómo se manejaron (escribe 'ninguna' si no hubo)",
  "aprendizaje": "Qué hacer igual o diferente en conversaciones similares"
}`
                },
                { role: 'user', content: conversationText }
            ]
        });
        const raw = resp.choices[0]?.message?.content?.trim() || '';
        let summary = raw;
        try {
            const parsed = JSON.parse(raw);
            summary = `RESULTADO: ${outcomeLabel}
RESUMEN: ${parsed.resumen}
FACTORES CLAVE: ${parsed.factores_clave}
OBJECIONES: ${parsed.objeciones}
APRENDIZAJE: ${parsed.aprendizaje}`;
        }
        catch { /* use raw if JSON parse fails */ }
        db.prepare('INSERT INTO brain_insights (user_id, lead_id, outcome, summary) VALUES (?, ?, ?, ?)').run(userId, leadId, outcome, summary);
        console.log(`[Brain] Learned from lead ${leadId} (${outcome}) for user ${userId}`);
        // Rebuild embeddings with new knowledge (async, non-blocking)
        rebuildBrainEmbeddings(userId).catch(err => console.error('[Brain] Failed to rebuild embeddings:', err?.message));
    }
    catch (err) {
        console.error(`[Brain] Failed to learn from lead ${leadId}:`, err.message);
    }
}
export async function rebuildBrainEmbeddings(userId) {
    const db = getDb();
    const kb = db.prepare('SELECT content FROM knowledge_base WHERE user_id = ?').get(userId);
    const kbContent = kb?.content?.trim() || '';
    const insights = db.prepare('SELECT summary FROM brain_insights WHERE user_id = ? ORDER BY created_at DESC LIMIT 100').all(userId);
    if (insights.length === 0 && !kbContent)
        return;
    const insightsText = insights.length > 0
        ? '\n\n--- APRENDIZAJES DE CONVERSACIONES ANTERIORES ---\n' +
            insights.map(i => i.summary).join('\n\n---\n')
        : '';
    await buildKbEmbeddings(userId, kbContent + insightsText);
    console.log(`[Brain] Rebuilt embeddings for user ${userId} (${insights.length} insights + KB)`);
}
