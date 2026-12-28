// AYIN SECURITY — politique de risque : seules les operations a risque faible s'executent seules.
export const RISK = Object.freeze({ LOW: 'low', MEDIUM: 'medium', HIGH: 'high' });
export const RISK_LABELS = Object.freeze({ low: 'faible', medium: 'moyen', high: 'eleve' });
export class PermissionPolicy {
  constructor({ autoApprove = [RISK.LOW], deniedTools = [] } = {}) { this.autoApprove = new Set(autoApprove); this.deniedTools = new Set(deniedTools); }
  /** Retourne 'denied' | 'auto' | 'approval'. */
  decision(tool) {
    if (!tool || !tool.name) return 'denied';
    if (this.deniedTools.has(tool.name)) return 'denied';
    const risk = tool.risk || RISK.HIGH;
    return this.autoApprove.has(risk) ? 'auto' : 'approval';
  }
  describe() { return { auto_approve: [...this.autoApprove], denied_tools: [...this.deniedTools], rule: 'Un outil a risque moyen ou eleve attend toujours une autorisation humaine explicite.' }; }
}
