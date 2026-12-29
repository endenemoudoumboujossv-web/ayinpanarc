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


---

## Suite V0.2 (v0.2.0) — 28 décembre 2026

La V0.2 ajoute au noyau :

- **AYIN SUITE** (`/suite`) : catalogue de référence des **45 applications et micro-SaaS** avec identifiant, type, état daté (27/12/2026) et lien public éventuel. Filtres par statut et recherche.
- **AYIN SOCIAL** (onglet « Réseau Ayin » dans `/suite`) : micro-réseau local en SQLite — profils, publications (500 caractères), J'aime, abonnements, fil public ou personnel.
- API : `/api/v1/suite`, `/api/v1/suite/:id`, `/api/v1/social/profiles`, `/api/v1/social/feed`, `/api/v1/social/posts`, `/api/v1/social/posts/:id/like`, `/api/v1/social/follows`.

### Démarrer

```bash
npm start      # console : http://localhost:8787 — suite : http://localhost:8787/suite
npm test       # 11 tests automatisés (8 noyau + 3 suite/réseau)
```

Documentation : docs/SPEC-V1.md, docs/SPEC-V2.md.

### Ce que « intégré » veut dire

Le réseau social tourne réellement dans le même serveur et la même base que le noyau. Les 45 applications sont **cataloguées** avec des liens externes : pas de fusion technique, pas de SSO, pas de facturation commune. La présence d'une URL ne prouve pas un service opérationnel.

### Limites V0.2

Pas d'authentification (démonstration locale à ne pas exposer sur Internet), pas de fédération, pas de messages privés, pas de suppression de publication, pas de modération. État des applications figé à l'inventaire du 27 décembre 2026.

---

## Pôle Télétravail V0.3 (v0.3.0) — 29 décembre 2026

La V0.3 ajoute **AYIN TÉLÉTRAVAIL** (`/teletravail` et page statique `teletravail.html`) :

- 14 plateformes réunies : TELUS Digital AI Community, Outlier, Welo Data, Clickworker, Mindrift, Appen / CrowdGen, OneForma, Prolific, RWS TrainAI, Lionbridge AI Opportunities, GoTranscript, TranscribeMe, Rev et Tafio.
- Priorités, filtres et suivi **local** des statuts (à faire, compte créé, candidature envoyée, test en cours, en attente, refusé). Les notes restent dans le navigateur ; rien n'est envoyé.
- Règles affichées : inscription gratuite, ne jamais payer pour postuler, vérifier l'éligibilité pays et le droit au travail, aucune promesse de place ni de revenu, anglais élémentaire annoncé honnêtement, objectif de 20 h par semaine.
- Les comptes et les tests restent faits par l'utilisateur. AYINPANARC ouvre les pages officielles et garde la trace locale, rien de plus.

### Démarrer

```bash
npm start      # console : http://localhost:8787 — télétravail : http://localhost:8787/teletravail
npm test       # 11 tests automatisés
```

### Limites V0.3

Les liens externes ne sont pas des intégrations ni des promesses de mission. Les taux et disponibilités changent ; vérifier chaque page officielle avant de créer un compte. Aucun mot de passe, aucune donnée bancaire et aucun test ne sont gérés par l'application.
