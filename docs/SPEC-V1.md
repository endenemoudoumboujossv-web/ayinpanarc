# AYINPANARC — cahier des charges technique V1 (28 décembre 2026)

> Devise : « L'intelligence sans frontières. La puissance au service de tous. »
> « Magique » est employé au sens figuré : science, ingénierie, preuves. Rien de surnaturel.

## 1. Les cinq décisions

| Question | Décision retenue | Commentaire |
|---|---|---|
| Ambition | **D — les trois** : universelle, personnelle, collective | Cap de long terme. La V1 ne couvre qu'un noyau supervisé. |
| Autonomie | **B — agent qui planifie et exécute les missions autorisées** | C (24 h/24) seulement après sécurité et journal éprouvés. |
| Modèle économique | **B — open source + services premium** | Cœur en MIT. Aucun service payant n'existe à ce jour. |
| Déploiement | **D — partout** | V1 : serveur local / navigateur. Android, cloud, robots : plus tard. |
| Relation SETPROM | **C — interconnecté, identité propre** | AYINPANARC garde son code, sa licence et sa gouvernance. |

## 2. Ce que la V1 livre réellement

- `core/brain.js` — discussion : mémoire + routeur + journal.
- `core/memory.js` — mémoire SQLite, recherche par mots-clés.
- `core/reasoning.js` — choix de l'agent et plan d'étapes explicite.
- `core/orchestrator.js` — exécution séquentielle, arrêt à chaque étape sensible.
- `intelligence/providers.js` + `model_router.js` — connecteurs OpenAI, Claude, Gemini, Mistral, DeepSeek, Ollama ; routage par tâche ; repli local.
- `tools/index.js` — horloge, calculatrice sûre, mémoire, rédaction, lecture/écriture/liste de fichiers.
- `security/permissions.js`, `approval.js`, `audit.js` — politique de risque, autorisation humaine à usage unique, journal chaîné SHA-256.
- `api/main.js` — API HTTP + service de la console.
- `frontend/index.html` — console (discussion, missions, modules, journal).
- `tests/noyau.test.js` — 8 tests automatisés.

## 3. Ce que la V1 ne fait pas (honnêtement)

- Aucun modèle entraîné par AYINPANARC ; le raisonnement vient du modèle externe éventuellement branché.
- Pas de pgvector, ni PostgreSQL, ni FastAPI, ni React, ni n8n, ni MCP dans cette V1.
- Aucune recherche web, aucune génération d'images/vidéos/musique, aucune robotique.
- Les connecteurs cloud sont écrits mais aucun appel réel n'a été testé ici (pas de clé dans le bac à sable).
- Pas de persistance des autorisations en attente après redémarrage (en mémoire).
- Interface de la console en français seulement ; l'application `index.html` à la racine reste l'app 20 langues.

## 4. Gouvernance

1. L'IA analyse et propose (plan + étapes).
2. Chaque outil a un niveau de risque : `low` s'exécute seul ; `medium` et `high` exigent une autorisation humaine explicite, à usage unique.
3. Toute étape franchie et toute décision humaine sont inscrites dans `audit_log` (chaîné par hash).
4. Le journal se vérifie : `GET /api/v1/audit` renvoie `chain.ok`.

## 5. API

| Méthode | Chemin | Rôle |
|---|---|---|
| GET | `/health` | état du serveur |
| GET | `/api/v1/info` | modules (état honnête), fournisseurs, politique |
| POST | `/api/v1/chat` | message → réponse |
| GET/POST | `/api/v1/memory` | rappel / enregistrement |
| GET/POST | `/api/v1/missions` | lister / créer une mission |
| GET | `/api/v1/missions/:id` | détail |
| POST | `/api/v1/missions/:id/run` | exécuter jusqu'à la prochaine autorisation |
| POST | `/api/v1/missions/:id/steps/:step/approve` | `approved` ou `rejected` |
| GET | `/api/v1/audit` | journal + intégrité |
| GET | `/api/v1/stats` | statistiques descriptives |

## 6. Feuille de route V2 (proposée, non commencée)

1. Persister les autorisations et migrer la mémoire vers PostgreSQL + pgvector.
2. Exposer la même API via FastAPI (Python) si l'écosystème Python est requis.
3. Brancher MCP et n8n derrière la politique de permissions.
4. Ajouter un connecteur de recherche web avec citation obligatoire des sources.
5. Interface multilingue 20 langues dans la console.
6. Connecteurs réellement testés, un par un, avec preuves d'appels.

## 7. Tests

Commande : `npm test` (Node 22.5+). Résultat du 28/12/2026 : **8 tests réussis, 0 échec**.
