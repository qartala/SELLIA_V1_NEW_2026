import { Router, Response } from 'express';
import { getDb } from '../db.js';
import { AuthRequest } from '../types.js';
import { buildKbEmbeddings } from '../services/ragService.js';

const router = Router();

// GET /api/knowledge
router.get('/', (req: AuthRequest, res: Response) => {
  try {
    const db = getDb();
    const kb = db.prepare('SELECT * FROM knowledge_base WHERE user_id = ?').get(req.userId) as any;
    if (!kb) {
      res.json({ content: '', agentName: 'Agente IA', systemPrompt: '', businessHours: '', fewShotExamples: '', businessType: 'general', responseDelayMin: 0, responseDelayMax: 0, virtualMeetingsEnabled: false, agentObjective: 'agendar', agentObjections: '', agentRestrictions: '', crossSellingStrategy: '', upsellingStrategy: '', openaiApiKey: '', leadCaptureFields: '' });
      return;
    }
    res.json({
      content: kb.content || '',
      agentName: kb.agent_name || 'Agente IA',
      systemPrompt: kb.system_prompt || '',
      businessHours: kb.business_hours || '',
      fewShotExamples: kb.few_shot_examples || '',
      businessType: kb.business_type || 'general',
      catalogJson: kb.catalog_json || '[]',
      responseDelayMin: kb.response_delay_min ?? 0,
      responseDelayMax: kb.response_delay_max ?? 0,
      virtualMeetingsEnabled: !!kb.virtual_meetings_enabled,
      agentObjective: kb.agent_objective || 'agendar',
      agentObjections: kb.agent_objections || '',
      agentRestrictions: kb.agent_restrictions || '',
      crossSellingStrategy: kb.cross_selling_strategy || '',
      upsellingStrategy: kb.upselling_strategy || '',
      openaiApiKey: kb.openai_api_key || '',
      leadCaptureFields: kb.lead_capture_fields || '',
    });
  } catch (error) {
    console.error('Get knowledge error:', error);
    res.status(500).json({ error: 'Error interno' });
  }
});

// PUT /api/knowledge
router.put('/', (req: AuthRequest, res: Response) => {
  try {
    const {
      content, agentName, systemPrompt, businessHours, fewShotExamples,
      businessType, catalogJson, responseDelayMin, responseDelayMax,
      virtualMeetingsEnabled, agentObjective, agentObjections, agentRestrictions,
      crossSellingStrategy, upsellingStrategy, openaiApiKey, leadCaptureFields,
    } = req.body;
    const vmEnabled = virtualMeetingsEnabled ? 1 : 0;
    const db = getDb();

    const existing = db.prepare('SELECT id FROM knowledge_base WHERE user_id = ?').get(req.userId);
    if (existing) {
      db.prepare(`UPDATE knowledge_base SET
        content = ?,
        agent_name = COALESCE(?, agent_name),
        system_prompt = COALESCE(?, system_prompt),
        business_hours = COALESCE(?, business_hours),
        few_shot_examples = COALESCE(?, few_shot_examples),
        business_type = COALESCE(?, business_type),
        catalog_json = COALESCE(?, catalog_json),
        response_delay_min = COALESCE(?, response_delay_min),
        response_delay_max = COALESCE(?, response_delay_max),
        virtual_meetings_enabled = COALESCE(?, virtual_meetings_enabled),
        agent_objective = COALESCE(?, agent_objective),
        agent_objections = COALESCE(?, agent_objections),
        agent_restrictions = COALESCE(?, agent_restrictions),
        cross_selling_strategy = COALESCE(?, cross_selling_strategy),
        upselling_strategy = COALESCE(?, upselling_strategy),
        openai_api_key = COALESCE(?, openai_api_key),
        lead_capture_fields = COALESCE(?, lead_capture_fields),
        updated_at = datetime('now')
        WHERE user_id = ?`)
        .run(
          content ?? '',
          agentName ?? null, systemPrompt ?? null, businessHours ?? null,
          fewShotExamples ?? null, businessType ?? null, catalogJson ?? null,
          responseDelayMin ?? null, responseDelayMax ?? null, vmEnabled,
          agentObjective ?? null, agentObjections ?? null, agentRestrictions ?? null,
          crossSellingStrategy ?? null, upsellingStrategy ?? null,
          openaiApiKey ?? null, leadCaptureFields ?? null,
          req.userId
        );
    } else {
      db.prepare(`INSERT INTO knowledge_base
        (user_id, content, agent_name, system_prompt, business_hours, few_shot_examples,
         business_type, catalog_json, response_delay_min, response_delay_max,
         virtual_meetings_enabled, agent_objective, agent_objections, agent_restrictions,
         cross_selling_strategy, upselling_strategy, openai_api_key, lead_capture_fields)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`)
        .run(
          req.userId, content || '',
          agentName || 'Agente IA', systemPrompt || '', businessHours || '',
          fewShotExamples || '', businessType || 'general', catalogJson || '[]',
          responseDelayMin ?? 0, responseDelayMax ?? 0, vmEnabled,
          agentObjective || 'agendar', agentObjections || '', agentRestrictions || '',
          crossSellingStrategy || '', upsellingStrategy || '',
          openaiApiKey || '', leadCaptureFields || ''
        );
    }

    res.json({ success: true });

    // Build RAG embeddings asynchronously (don't block response)
    if (content?.trim()) {
      buildKbEmbeddings(req.userId!, content).catch((err: any) => {
        console.error(`[KB] Failed to build embeddings for user ${req.userId}:`, err?.message || err);
      });
    }
  } catch (error) {
    console.error('Update knowledge error:', error);
    res.status(500).json({ error: 'Error interno' });
  }
});

export default router;
