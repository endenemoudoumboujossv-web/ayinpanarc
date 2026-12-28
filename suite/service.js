// AYIN SUITE — catalogue de reference des applications et micro-SaaS.
// Ce module ne fait que lire un etat date ; il ne prouve pas qu'une URL est un service operationnel.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const DEFAULT_CATALOG = path.join(HERE, 'catalog.json');
const STATUSES = ['en_ligne', 'prototype', 'concept', 'hors_service', 'autre'];

function norm(s) {
  return String(s ?? '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');
}

export class SuiteCatalog {
  constructor({ file = DEFAULT_CATALOG } = {}) {
    const catalog = JSON.parse(fs.readFileSync(file, 'utf8'));
    this.catalog = catalog;
    this.apps = Array.isArray(catalog.apps) ? catalog.apps : [];
  }

  counts() {
    const c = { total: this.apps.length, avec_lien: 0 };
    for (const s of STATUSES) c[s] = 0;
    for (const a of this.apps) {
      c[a.status] = (c[a.status] || 0) + 1;
      if (a.url) c.avec_lien += 1;
    }
    return c;
  }

  stats() {
    return { ...this.counts(), source: this.catalog.source, captured_at: this.catalog.captured_at, note: this.catalog.note };
  }

  list({ status = null, q = null } = {}) {
    let out = this.apps;
    if (status) out = out.filter((a) => a.status === status);
    if (q) {
      const n = norm(q);
      out = out.filter((a) => norm(a.name + ' ' + a.id + ' ' + a.state + ' ' + a.type).includes(n));
    }
    return out;
  }

  get(id) {
    return this.apps.find((a) => a.id === id) || null;
  }
}
