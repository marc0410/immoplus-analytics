# Immo Plus — Cockpit analytique

Projet prêt à lancer/déployer, en **Next.js 16 + TypeScript + Tailwind CSS 4 + App Router**. Le dashboard du 30 novembre 2026 utilise des pages Next.js et des composants React; il fonctionne sans API ni base externe.

Le tableau de bord est accessible sans identifiant. L’export analytique `public/dashboard-data.json` est également servi sans authentification.

## Lancer en local

Prérequis : Node.js **20.9 ou supérieur**.

```bash
npm install
npm run dev
```

Ouvrez `http://localhost:3000`.

## Vérifier / construire

```bash
npm run typecheck
npm run build
npm start
```

## Déployer sur Vercel

1. Décompressez le projet puis importez le dossier dans un nouveau dépôt GitHub privé.
2. Importez ce dépôt dans Vercel avec le preset Next.js.
3. Déployez avec le preset Next.js. Aucune variable d’environnement n’est nécessaire pour accéder au tableau de bord.

Vercel gère l’installation et la commande de build automatiquement (`npm run build`). Pour une autre plateforme Node.js, utilisez `npm install`, `npm run build`, puis `npm start`.

## Données et mises à jour

Le site représente un instantané arrêté au **30 novembre 2026**. Il ne se synchronise pas automatiquement avec la base de production. Pour actualiser les chiffres, régénérez l’export analytique au même format et remplacez `public/dashboard-data.json` avant de reconstruire et redéployer. Les adresses et coordonnées de recherche ne sont pas incluses dans le dashboard.

L’onglet **Parcours** (`/journey`) suit les cohortes de réservations par mois de création. Le curseur et le bouton de lecture font évoluer les étapes demande → facture payée → séjour terminé. Les tentatives de paiement liées sont indiquées séparément, car certaines réservations payées n’ont pas de tentative retrouvée dans l’export. L’animation est désactivée si le navigateur demande une réduction des mouvements.

L’onglet **Comportements** (`/behavior`) reprend les analyses distinctes du rapport du 29 novembre : carte de chaleur jour × heure, anticipation de l’arrivée, intervalles entre demandes répétées et distribution des montants marqués payés. Son périmètre initial correspond à l’export du rapport (1er août au 20 novembre 2026 à 09:17 UTC) et peut être élargi aux filtres globaux. Les résultats sont toujours recalculés à partir de `public/dashboard-data.json`.

## Structure

```text
app/                       App Router (accueil, routes par section et layout)
components/dashboard/      Coque, vues métier et composants d’affichage
lib/dashboard/             Navigation et utilitaires de format/export
public/dashboard-data.json Instantané analytique pseudonymisé, accessible sans mot de passe
```
