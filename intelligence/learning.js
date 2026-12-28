// AYIN EVOLVE (V1) — statistiques descriptives issues du journal de preuves. Aucune modification de modele.
export function providerStats(audit, limit = 500) {
  const rows = audit.list(limit).filter((r) => r.action === 'chat.reply');
  const providers = {};
  for (const row of rows) { let provider = 'inconnu'; try { provider = JSON.parse(row.detail || '{}').provider || 'inconnu'; } catch { /* ignore */ } providers[provider] = providers[provider] || { replies: 0 }; providers[provider].replies += 1; }
  return { window: rows.length, providers, note: 'Mesure descriptive, pas une preuve de qualite.' };
}
