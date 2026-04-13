import OpenAI from 'openai';
import { getDb } from '../db.js';
const CHUNK_SIZE = 700;
const CHUNK_OVERLAP = 120;
const TOP_K = 12;
// If KB is small enough, skip RAG and return full text directly
const FULL_KB_THRESHOLD_CHARS = 6000;
function chunkText(text) {
    const chunks = [];
    // Split first by double newline (sections), then by size
    const sections = text.split(/\n{2,}/);
    let current = '';
    for (const section of sections) {
        if ((current + '\n\n' + section).length <= CHUNK_SIZE) {
            current = current ? current + '\n\n' + section : section;
        }
        else {
            if (current.length > 50)
                chunks.push(current.trim());
            // If a single section is too big, split it by size
            if (section.length > CHUNK_SIZE) {
                let start = 0;
                while (start < section.length) {
                    const end = Math.min(start + CHUNK_SIZE, section.length);
                    const chunk = section.slice(start, end).trim();
                    if (chunk.length > 50)
                        chunks.push(chunk);
                    start += CHUNK_SIZE - CHUNK_OVERLAP;
                }
                current = '';
            }
            else {
                current = section;
            }
        }
    }
    if (current.trim().length > 50)
        chunks.push(current.trim());
    return chunks;
}
function cosineSimilarity(a, b) {
    let dot = 0, normA = 0, normB = 0;
    for (let i = 0; i < a.length; i++) {
        dot += a[i] * b[i];
        normA += a[i] * a[i];
        normB += b[i] * b[i];
    }
    const denom = Math.sqrt(normA) * Math.sqrt(normB);
    return denom === 0 ? 0 : dot / denom;
}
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
export async function buildKbEmbeddings(userId, kbContent) {
    const key = getOpenAIKey();
    if (!key || !kbContent?.trim())
        return;
    const chunks = chunkText(kbContent);
    if (chunks.length === 0)
        return;
    const openai = new OpenAI({ apiKey: key });
    const db = getDb();
    try {
        db.prepare('DELETE FROM kb_embeddings WHERE user_id = ?').run(userId);
        const BATCH = 50;
        const insert = db.prepare('INSERT INTO kb_embeddings (user_id, chunk_index, chunk_text, embedding) VALUES (?, ?, ?, ?)');
        const insertBatch = db.transaction((items) => {
            for (const item of items) {
                insert.run(userId, item.idx, item.text, JSON.stringify(item.vec));
            }
        });
        for (let i = 0; i < chunks.length; i += BATCH) {
            const batch = chunks.slice(i, i + BATCH);
            const resp = await openai.embeddings.create({
                model: 'text-embedding-3-small',
                input: batch,
            });
            insertBatch(resp.data.map((d, idx) => ({
                idx: i + idx,
                text: batch[idx],
                vec: d.embedding,
            })));
        }
        console.log(`[RAG] Built ${chunks.length} embeddings for user ${userId}`);
    }
    catch (err) {
        console.error(`[RAG] Failed to build embeddings for user ${userId}:`, err.message);
    }
}
export async function retrieveRelevantKb(userId, query, fullKbFallback, topK = TOP_K) {
    // Guard: empty query can't be embedded — return full KB directly
    if (!query.trim())
        return fullKbFallback;
    // Small KBs: skip RAG entirely and use full text (avoids chunk misses)
    if (fullKbFallback.length <= FULL_KB_THRESHOLD_CHARS)
        return fullKbFallback;
    const key = getOpenAIKey();
    if (!key)
        return fullKbFallback;
    const db = getDb();
    const rows = db.prepare('SELECT chunk_text, embedding FROM kb_embeddings WHERE user_id = ? ORDER BY chunk_index ASC').all(userId);
    // No embeddings yet → fall back to full KB (truncated)
    if (rows.length === 0) {
        console.log(`[RAG] No embeddings for user ${userId}, using full KB`);
        return fullKbFallback;
    }
    try {
        const openai = new OpenAI({ apiKey: key });
        const queryResp = await openai.embeddings.create({
            model: 'text-embedding-3-small',
            input: query,
        });
        const queryVec = queryResp.data[0].embedding;
        const scored = rows.map(r => ({
            text: r.chunk_text,
            score: cosineSimilarity(queryVec, JSON.parse(r.embedding)),
        }));
        scored.sort((a, b) => b.score - a.score);
        const top = scored.slice(0, topK);
        console.log(`[RAG] Top chunk scores for user ${userId}: ${top.map(t => t.score.toFixed(3)).join(', ')}`);
        // Lower threshold to capture more relevant content; always return at least topK chunks
        const threshold = 0.20;
        const relevant = scored.filter(s => s.score >= threshold).slice(0, topK);
        const result = relevant.length > 0 ? relevant : top;
        return result.map(r => r.text).join('\n\n');
    }
    catch (err) {
        console.error(`[RAG] Retrieval failed for user ${userId}:`, err.message);
        return fullKbFallback;
    }
}
