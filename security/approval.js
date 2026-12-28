// AYIN SECURITY — demandes d'autorisation humaine, a usage unique. V1 : stockage en memoire du serveur.
import { randomUUID } from 'node:crypto';
export class ApprovalGate {
  constructor({ audit } = {}) { this.audit = audit; this.entries = new Map(); }
  request({ missionId, stepId, title, risk }) {
    const entry = { id: randomUUID(), missionId, stepId, title, risk, status: 'pending', createdAt: new Date().toISOString() };
    this.entries.set(entry.id, entry);
    this.audit?.append({ actor: 'orchestrator', action: 'approval.requested', subject: `${missionId}/${stepId}`, detail: `${title} (risque ${risk})` });
    return entry;
  }
  get(id) { return this.entries.get(id) || null; }
  decide(id, decision) {
    const entry = this.entries.get(id);
    if (!entry) { const e = new Error("Demande d'autorisation introuvable ou expiree."); e.status = 404; e.code = 'APPROVAL_NOT_FOUND'; throw e; }
    if (!['approved', 'rejected'].includes(decision)) { const e = new Error('Decision invalide : utilisez approved ou rejected.'); e.status = 400; e.code = 'INVALID_DECISION'; throw e; }
    if (entry.status !== 'pending') { const e = new Error(`Cette demande a deja ete traitee (${entry.status}).`); e.status = 409; e.code = 'ALREADY_DECIDED'; throw e; }
    entry.status = decision; entry.decidedAt = new Date().toISOString();
    this.audit?.append({ actor: 'human', action: `approval.${decision}`, subject: `${entry.missionId}/${entry.stepId}`, detail: entry.title });
    return entry;
  }
  isApproved(id) { return this.entries.get(id)?.status === 'approved'; }
  pending() { return [...this.entries.values()].filter((e) => e.status === 'pending'); }
}
