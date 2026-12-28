# AYINPANARC V0.2 — Suite unifiée et premier réseau intégré

Date : 28 décembre 2026. Licence MIT. Node >= 22.5, aucune dépendance npm.

## 1. Ce qui change par rapport à la V0.1

- **AYIN SUITE** : catalogue de référence des **45 applications, micro-SaaS et sites** du registre (inventaire du 27 décembre 2026).
  Chaque fiche porte : identifiant, nom, type, état daté, lien public éventuel, statut normalisé
  (`en_ligne`, `prototype`, `concept`, `hors_service`, `autre`).
- **AYIN SOCIAL** : micro-réseau local stocké dans SQLite. Profils, publications (500 caractères maximum),
  mentions J'aime (une seule par profil et par publication), abonnements, fil public ou fil personnel.
- **Console** : nouvel onglet « Suite & Réseau » (`/suite`), lien depuis la console principale (`/`).

## 2. Ce que « intégré » veut dire — et ne veut pas dire

- **Réseau social** : réellement intégré. Les tables, l'API et la page sont dans le même processus et la même base.
- **Applications et micro-SaaS** : **cataloguées**, pas fusionnées. Une URL du catalogue est un lien externe.
  La présence d'une URL ne prouve ni un backend opérationnel, ni un paiement actif, ni un utilisateur.
- **Pas de SSO** entre les projets, pas de facturation, pas de connexion aux comptes des autres applications.
- **Pas de fédération** (pas de ActivityPub, pas d'e-mail, pas de messages privés, pas d'images).

## 3. API

| Méthode | Route | Rôle |
|---|---|---|
| GET | `/api/v1/suite` | Catalogue + compteurs. Filtres `?status=` et `?q=` |
| GET | `/api/v1/suite/:id` | Une fiche (ex. `SET-039`) |
| GET | `/api/v1/social/profiles` | Liste des profils avec compteurs |
| POST | `/api/v1/social/profiles` | `{ handle, displayName }` — identifiant 3-24 caractères `a-z0-9_` |
| GET | `/api/v1/social/profiles/:handle` | Profil + publications, abonnés, abonnements |
| GET | `/api/v1/social/feed?handle=&` | Fil public, ou fil personnel si `handle` est fourni |
| POST | `/api/v1/social/posts` | `{ handle, body }` — 500 caractères maximum |
| POST | `/api/v1/social/posts/:id/like` | `{ handle }` — idempotent |
| POST | `/api/v1/social/follows` | `{ follower, followee }` — idempotent, pas d'auto-abonnement |

Codes d'erreur métier : 400 (saisie invalide), 404 (profil, publication ou application inconnus), 409 (identifiant déjà pris).

## 4. Limites connues

- Pas d'authentification : la démonstration stocke le profil courant dans le navigateur. Toute personne ayant accès
  au serveur peut publier sous n'importe quel identifiant. **Ne pas exposer telle quelle sur Internet.**
- Les autres applications restent des liens externes ; leur état est celui de l'inventaire du 27 décembre 2026 et peut avoir changé.
- Pas de modération, pas de suppression de publication, pas de signalement, pas de pagination au-delà de 100 éléments.
- Aucun paiement, aucune publicité, aucune promesse de revenu.

## 5. Tests

`npm test` exécute le noyau V0.1 (8 tests) et `tests/suite-social.test.js` :
catalogue (45 fiches, filtres), réseau (validation, unicité des J'aime, abonnements, fil) et parcours HTTP complet.
