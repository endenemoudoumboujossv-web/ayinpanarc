# AyinPanArc

IA libre, multilingue, qui agit : un chat et un agent à étapes, dans une seule page HTML, sans serveur.

## Ce que c'est
- **Chat** : vous écrivez, l'application répond. Sans clé, elle répond par des règles locales (ce n'est pas une IA). Avec une clé Gemini gratuite (Google AI Studio), elle appelle le modèle et rédige de vraies réponses.
- **Agent** : vous décrivez un objectif, l'application construit un plan de 5 étapes que vous validez une à une. Chaque validation est inscrite dans un journal de preuves local.
- **20 langues** : interface traduite, arabe et ourdou en lecture de droite à gauche.
- **Mode code** : la configuration s'affiche en JSON.

## Limites
- La clé API est stockée uniquement dans le navigateur de l'appareil (localStorage). Elle n'est jamais envoyée ailleurs qu'à l'API Google.
- Les étapes de l'agent en mode local existent en français et en anglais.
- Aucun paiement, aucun abonnement, aucune publicité, aucune collecte de données.
- Aucune promesse de revenu, de viralité ou de certification.

## Installation
1. Téléchargez index.html.
2. Ouvrez-le dans Chrome, Safari ou Firefox (téléphone ou ordinateur).
3. Facultatif : créez une clé Gemini gratuite sur https://aistudio.google.com/apikey puis collez-la dans « Clé API Gemini ».

## Licence
MIT — voir LICENSE.

---

## Noyau V1 (v0.1.0) — 28 décembre 2026

Le `index.html` ci-dessus reste l'application autonome 20 langues. S'y ajoute un noyau logiciel testé, sans aucune dépendance npm (Node 22.5 ou plus) :

- cerveau, mémoire SQLite, planificateur d'agent, orchestrateur avec autorisation humaine par étape sensible ;
- routeur de modèles : OpenAI, Claude, Gemini, Mistral, DeepSeek, Ollama — repli sur le mode local si aucune clé ;
- journal de preuves chaîné SHA-256, vérifiable ;
- API HTTP + console web (discussion, missions, modules, journal).

### Démarrer

```bash
npm start      # http://localhost:8787
npm test       # 8 tests automatisés
```

Documentation : docs/SPEC-V1.md.

### Limites V1

Aucun modèle entraîné par AYINPANARC ; pas de recherche web ni de génération média ; connecteurs cloud écrits mais non testés ici ; console en français seulement ; pas encore de PostgreSQL/pgvector, FastAPI, React, n8n ni MCP.
