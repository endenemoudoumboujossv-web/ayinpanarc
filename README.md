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
