// AYIN BRAIN — orchestrateur : execute les etapes dans l'ordre, s'arrete a chaque etape sensible
// tant qu'un humain ne l'a pas autorisee. Chaque transition est journalisee.
import { randomUUID } from 'node:crypto';
import { buildPlan } from './reasoning.js';

export class Orchestrator {
  constructor({ db, tools, policy, approvals, audit }) {
    this.db = db; this.tools = tools; this.policy = policy; this.approvals = approvals; this.audit = audit;
    db.exec(`CREATE TABLE IF NOT EXISTS missions (id TEXT PRIMARY KEY, goal TEXT NOT NULL, agent TEXT NOT NULL, status TEXT NOT NULL, created_at TEXT NOT NULL, updated_at TEXT NOT NULL)`);
    db.exec(`CREATE TABLE IF NOT EXISTS mission_steps (mission_id TEXT NOT NULL, step_id TEXT NOT NULL, position INTEGER NOT NULL, title TEXT NOT NULL, tool TEXT NOT NULL, args TEXT NOT NULL, risk TEXT NOT NULL, status TEXT NOT NULL, approval_id TEXT, result TEXT, error TEXT, PRIMARY KEY (mission_id, step_id))`);
  }

  createMission(goal) {
    const text = String(goal ?? '').trim();
    if (text.length < 3) { const e = new Error('Objectif trop court : decrivez la mission en quelques mots.'); e.status = 400; e.code = 'GOAL_TOO_SHORT'; throw e; }
    const id = randomUUID(); const plan = buildPlan(text, { tools: this.tools }); const now = new Date().toISOString();
    this.db.prepare('INSERT INTO missions (id, goal, agent, status, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?)').run(id, text, plan.agent, 'draft', now, now);
    const ins = this.db.prepare('INSERT INTO mission_steps (mission_id, step_id, position, title, tool, args, risk, status) VALUES (?, ?, ?, ?, ?, ?, ?, ?)');
    plan.steps.forEach((s, i) => ins.run(id, s.id, i, s.title, s.tool, JSON.stringify(s.args), s.risk, 'pending'));
    this.audit.append({ actor: 'brain', action: 'mission.created', subject: id, detail: JSON.stringify({ agent: plan.agent, steps: plan.steps.length }) });
    return this.getMission(id);
  }

  getMission(id) {
    const m = this.db.prepare('SELECT * FROM missions WHERE id = ?').get(id);
    if (!m) { const e = new Error('Mission introuvable.'); e.status = 404; e.code = 'MISSION_NOT_FOUND'; throw e; }
    const steps = this.db.prepare('SELECT * FROM mission_steps WHERE mission_id = ? ORDER BY position ASC').all(id).map((s) => {
      const out = { id: s.step_id, title: s.title, tool: s.tool, risk: s.risk, status: s.status, approvalId: s.approval_id, error: s.error };
      out.args = JSON.parse(s.args);
      out.result = s.result ? JSON.parse(s.result) : null;
      return out;
    });
    return { id: m.id, goal: m.goal, agent: m.agent, status: m.status, createdAt: m.created_at, updatedAt: m.updated_at, steps };
  }

  listMissions(limit = 20) {
    const rows = this.db.prepare('SELECT id FROM missions ORDER BY created_at DESC LIMIT ?').all(Math.max(1, Math.min(100, Number(limit) || 20)));
    return rows.map((r) => this.getMission(r.id));
  }

  _saveStep(s) { this.db.prepare('UPDATE mission_steps SET status = ?, approval_id = ?, result = ?, error = ? WHERE mission_id = ? AND step_id = ?').run(s.status, s.approvalId, s.result ? JSON.stringify(s.result) : null, s.error ?? null, s.missionId, s.id); }
  _setStatus(id, status) { this.db.prepare('UPDATE missions SET status = ?, updated_at = ? WHERE id = ?').run(status, new Date().toISOString(), id); }

  _resolve(value, results) {
    if (typeof value === 'string') return value.replace(/\{\{steps\.(s\d+)\}\}/g, (_, sid) => { const r = results[sid]; if (r == null) return ''; const t = typeof r === 'string' ? r : JSON.stringify(r); return t.length > 6000 ? t.slice(0, 6000) + '\n[tronque]' : t; });
    if (Array.isArray(value)) return value.map((v) => this._resolve(v, results));
    if (value && typeof value === 'object') { const out = {}; for (const [k, v] of Object.entries(value)) out[k] = this._resolve(v, results); return out; }
    return value;
  }

  async runMission(id) {
    let m = this.getMission(id);
    if (['done', 'failed', 'rejected'].includes(m.status)) return m;
    if (m.status === 'draft') { this._setStatus(id, 'running'); this.audit.append({ actor: 'human', action: 'mission.started', subject: id }); }
    const results = {};
    for (const st of m.steps) if (st.status === 'done') results[st.id] = st.result;

    for (const step of m.steps) {
      if (step.status === 'done') continue;
      if (step.status === 'rejected') { this._setStatus(id, 'rejected'); return this.getMission(id); }
      const tool = this.tools.get(step.tool);
      const decision = this.policy.decision(tool);
      if (decision === 'denied') { this._fail(id, step, `Outil refuse par la politique : ${step.tool}`); return this.getMission(id); }
      if (decision === 'approval') {
        if (!step.approvalId) {
          const entry = this.approvals.request({ missionId: id, stepId: step.id, title: step.title, risk: step.risk });
          this._saveStep({ ...step, missionId: id, status: 'awaiting_approval', approvalId: entry.id });
          this._setStatus(id, 'awaiting_approval');
          return this.getMission(id);
        }
        if (!this.approvals.isApproved(step.approvalId)) {
          const entry = this.approvals.get(step.approvalId);
          if (entry?.status === 'rejected') { this._saveStep({ ...step, missionId: id, status: 'rejected' }); this._setStatus(id, 'rejected'); return this.getMission(id); }
          this._setStatus(id, 'awaiting_approval'); return this.getMission(id);
        }
      }
      const args = this._resolve(step.args, results);
      try {
        const result = await tool.run(args);
        const updated = { ...step, missionId: id, status: 'done', result };
        this._saveStep(updated); results[step.id] = result;
        this.audit.append({ actor: 'tool', action: 'tool.executed', subject: `${id}/${step.id}`, detail: JSON.stringify({ tool: step.tool, risk: step.risk }) });
      } catch (err) { this._fail(id, step, err.message || String(err)); return this.getMission(id); }
    }
    this._setStatus(id, 'done'); this.audit.append({ actor: 'orchestrator', action: 'mission.done', subject: id });
    return this.getMission(id);
  }

  _fail(id, step, message) { this._saveStep({ ...step, missionId: id, status: 'failed', error: message }); this._setStatus(id, 'failed'); this.audit.append({ actor: 'tool', action: 'tool.failed', subject: `${id}/${step.id}`, detail: message }); }

  /** Decision humaine sur une etape en attente. 'approved' ne execute rien ici : runMission reprend. */
  decideStep(missionId, stepId, decision) {
    const m = this.getMission(missionId); const step = m.steps.find((s) => s.id === stepId);
    if (!step) { const e = new Error('Etape introuvable dans cette mission.'); e.status = 404; e.code = 'STEP_NOT_FOUND'; throw e; }
    if (!step.approvalId) { const e = new Error("Cette etape n'attend aucune autorisation."); e.status = 409; e.code = 'NO_PENDING_APPROVAL'; throw e; }
    const entry = this.approvals.decide(step.approvalId, decision);
    if (entry.status === 'rejected') { this._setStatus(missionId, 'rejected'); this.audit.append({ actor: 'human', action: 'mission.rejected', subject: missionId }); }
    return this.getMission(missionId);
  }
}
