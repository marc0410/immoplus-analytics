# Immo Plus — Cockpit analytique

Projet prêt à lancer/déployer, en **Next.js 16 + TypeScript + Tailwind CSS 4 + App Router**. Le dashboard du 30 novembre 2026 utilise des pages Next.js et des composants React; il fonctionne sans API ni base externe.

Le tableau de bord est accessible sans identifiant. L’export analytique `public/dashboard-data.json` est également servi sans authentification.

Le thème **Sombre** est actif par défaut, quel que soit le réglage du système. Le sélecteur en haut de page permet de choisir **Sombre** ou **Clair**; un choix manuel est conservé dans le navigateur.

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

L’onglet **Marketing** (`/marketing`) regroupe huit objectifs : clients, pros, résidences, réservations, candidatures pro, visites, intentions et autres biens. Chaque objectif propose une carte jour × heure (1 h ou 3 h), un classement de créneaux récurrents et une lecture en activité, résultats qualifiés ou taux de qualification. Les clients sont activés par une demande sous 7 jours ; les pros par une résidence sous 14 jours. Les cohortes trop récentes sont exclues des taux. Les autres qualités sont des états à l’export. Le volet réservations croise paiement, délai de réponse et calendrier, puis distingue les heures de création, de déclaration des motifs et d’envoi des relances. Les créneaux sont exportables en CSV et accompagnés d’un plan de test et de sources Google/Meta.

Régénération marketing : `python3 scripts/build-marketing-insights.py /chemin/vers/export_raw_db_md`. Le fichier `public/marketing-insights.json` est anonyme et chargé uniquement dans cet onglet. Les comparaisons excluent la journée partiellement exportée et normalisent les volumes par occurrence du jour de semaine. Les dépenses et conversions publicitaires attribuées étant absentes, les créneaux restent des hypothèses à tester. Voir [la méthode marketing](docs/METHODE_MARKETING.md) pour les sources, définitions et limites. Vérifications : `python3 scripts/test-marketing-insights.py`, `node --experimental-strip-types --test scripts/test-marketing-ranking.mjs` (Node 22.6+), puis `npm run build`.

Le site représente un instantané arrêté au **30 novembre 2026**. Il ne se synchronise pas automatiquement avec la base de production. Pour actualiser les chiffres, régénérez l’export analytique au même format et remplacez `public/dashboard-data.json` avant de reconstruire et redéployer. Les adresses et coordonnées de recherche ne sont pas incluses dans le dashboard.

L’onglet **Parcours** (`/journey`) suit les cohortes de réservations par mois de création. Le curseur et le bouton de lecture font évoluer les étapes demande → facture payée → séjour terminé. Les tentatives de paiement liées sont indiquées séparément, car certaines réservations payées n’ont pas de tentative retrouvée dans l’export. L’animation est désactivée si le navigateur demande une réduction des mouvements.

L’onglet **Comportements** (`/behavior`) reprend les analyses distinctes du rapport du 29 novembre : carte de chaleur jour × heure, anticipation de l’arrivée, intervalles entre demandes répétées et distribution des montants marqués payés. Son périmètre initial correspond à l’export du rapport (1er août au 20 novembre 2026 à 09:17 UTC) et peut être élargi aux filtres globaux. Les résultats sont toujours recalculés à partir de `public/dashboard-data.json`.

L’onglet **Délais & statuts** (`/timing`) contient une carte de chaleur jour × heure filtrable par mois et statut. Elle compare les statuts actuels des demandes selon leur heure de création, les actions de calendrier distinctes selon l’heure de l’événement, et les réponses pros selon leur heure d’envoi. Le délai médian est calculé uniquement pour les demandes ayant une date de réponse valide. Les événements de calendrier de cet export couvrent novembre 2026 seulement; les autres mois affichent cette absence. Régénération : `python3 scripts/build-timing-heatmap.py /chemin/vers/export_raw_db_md`. Ces agrégats n’utilisent pas les filtres globaux des réservations.

L’onglet **Segmentation** (`/segmentation`) croise les intentions louer, acheter et investir avec les villes et communes réellement sélectionnées. Il montre aussi les statuts et composantes de certification pro, puis les segments, badges, réservations et risques issus de `client_scores`. Ces agrégats proviennent des exports Markdown du dépôt voisin `db`; aucun identifiant utilisateur ou professionnel n’est publié. Ils ne suivent pas les filtres globaux de réservations.

Les onglets **Notifications** (`/notifications`), **Inscription** (`/authentication`) et **Parcours pro** (`/professionals`) exploitent les exports de notifications, installations push, défis téléphoniques, envois OTP, demandes de statut pro et certifications. Ils utilisent `public/engagement-data.json`, agrégat sans identifiants personnels. Les filtres propres à ces vues ne modifient pas les réservations. Une notification « marquée lue » ne prouve pas qu’un push a été livré; les envois OTP ne comportent pas de confirmation de livraison dans cet export.

L’onglet **Inscription** montre aussi une carte de chaleur jour de semaine × heure de création des comptes, avec filtres par mois et profil actuel (client, pro particulier ou pro entreprise). Elle utilise `public/registration-heatmap.json`, généré par `python3 scripts/build-registration-heatmap.py /chemin/vers/export_raw_db_md`. Les heures sont conservées telles qu’enregistrées dans MySQL, sans conversion de fuseau; le rôle actuel peut différer du rôle à la création. Les comptes supprimés après inscription restent comptés, tandis que les rôles internes sont exclus.

Les onglets **Visites immobilières** (`/visits`), **Calendrier offre** (`/availability`) et **Reversements** (`/payouts`) complètent l’analyse des réservations. Ils exploitent les demandes de visite, les biens, les états de nuit, les demandes de retrait, les transferts et les mouvements de portefeuille. L’onglet Notifications ajoute une matrice des résultats de relances par scénario et canal. Ces vues utilisent `public/opportunity-data.json`, un agrégat sans identifiants individuels. Les nuits enregistrées ne constituent pas un inventaire complet des disponibilités et le statut « envoyé » d’une relance ne confirme pas sa réception.

Pour régénérer ces vues après un nouvel export : `python3 scripts/build-opportunity-insights.py /chemin/vers/export_raw_db_md`. Le script exige les tables `villes`, `biens_immobiliers`, `residences`, `demandes_visites`, `wallet_withdrawal_requests`, `transfers`, `wallet_transactions`, `residence_availability_nights` et `reservation_reminders`. Il ne lit pas la base en direct : les chiffres restent ceux du dernier export, ici le 30 novembre 2026.

Les filtres globaux des réservations sont affichés sur les onglets **Vue d’ensemble**, **Réservations**, **Parcours** et **Comportements**, qui les utilisent réellement.

Pour régénérer ces trois vues après un nouvel export : `python3 scripts/build-engagement-insights.py /chemin/vers/export_raw_db_md`. Le script exige les tables `notifications`, `push_installations`, `auth_phone_challenges`, `auth_otp_deliveries`, `demandes_pro_particulier` et `pro_certifications`.

Chaque onglet se termine par des **recommandations** courtes reliées aux indicateurs affichés. Leur périmètre est indiqué dans la section : certaines suivent les filtres de réservations, d’autres décrivent l’instantané global. Ce sont des pistes de vérification ou de test, pas des décisions automatiques.

Pour régénérer l’agrégat après un nouvel export : `python3 scripts/build-segmentation.py /chemin/vers/export_raw_db_md`. Le script écrit `public/segmentation-data.json`. Les tables requises sont `user_preferences`, `user_preference_communes`, `intents`, `communes`, `villes`, `pro_certifications` et `client_scores`. Les intentions non renseignées restent séparées; une préférence peut sélectionner plusieurs localités. Les scores sont des valeurs calculées par l’application et doivent être interprétés avec leurs règles métier.

## Structure

```text
app/                       App Router (accueil, routes par section et layout)
components/dashboard/      Coque, vues métier et composants d’affichage
lib/dashboard/             Navigation et utilitaires de format/export
public/dashboard-data.json Instantané analytique pseudonymisé, accessible sans mot de passe
public/segmentation-data.json Agrégats anonymes de préférences et de scores
public/engagement-data.json Agrégats anonymes de notifications, inscription et parcours pro
public/registration-heatmap.json Agrégats anonymes jour × heure des inscriptions client et pro
public/opportunity-data.json Agrégats anonymes de visites, retraits, calendrier et relances
public/timing-heatmap.json Agrégats anonymes des statuts, actions calendrier et réponses pros par jour × heure
scripts/build-segmentation.py Régénération de ces agrégats depuis l’export brut
scripts/build-engagement-insights.py Régénération des trois onglets d’engagement
scripts/build-registration-heatmap.py Régénération de la carte de chaleur des inscriptions
scripts/build-opportunity-insights.py Régénération des nouvelles vues depuis l’export brut
scripts/build-timing-heatmap.py Régénération du croisement temporel des réservations et du calendrier
```
