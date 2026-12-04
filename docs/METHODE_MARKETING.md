# Marketing : méthode de préparation des campagnes

L’onglet `/marketing` exploite l’export du 30 novembre 2026. Il propose des créneaux de test ; il ne mesure pas l’effet d’une publicité. Les recommandations de canal et de message sont des hypothèses éditoriales, pas des résultats observés par canal.

## Périmètre et dates

Le générateur lit les exports Markdown locaux, sans connexion à la production. Le jour de l’export est exclu des comparaisons horaires puisqu’il est incomplet. La sélection initiale couvre les 90 derniers jours complets. Chaque mois et tout l’historique restent sélectionnables. Les heures sont conservées telles qu’exportées ; vérifier leur correspondance avec le fuseau du compte publicitaire avant toute programmation.

Le premier événement connu d’une source marque le début de son observation, sans prouver une instrumentation exhaustive. Les jours sans événement après cette date comptent dans le dénominateur : 20 demandes pendant 4 lundis correspondent à 5 demandes par lundi. Une période antérieure au premier événement n’est pas présentée comme une période observée avec zéro activité.

## Objectifs et résultats qualifiés

| Objectif | Heure analysée | Résultat qualifié |
| --- | --- | --- |
| Clients | Création du compte, rôle client actuel | Au moins une réservation créée entre inscription et J7, avec 7 jours de recul |
| Pros | Création du compte, rôle pro actuel | Au moins une résidence non migrée détenue par le pro entre inscription et J14, avec 14 jours de recul |
| Résidences | Création, hors lignes migrées | Validée, disponible et non supprimée à l’export |
| Réservations | Création de la demande | Facture marquée payée à l’export |
| Candidatures pro | Création du dossier | Dossier approuvé à l’export |
| Visites | Création de la demande de visite | Visite terminée à l’export |
| Intentions | Création de la préférence | Pas de conversion liée ; lecture en volume uniquement |
| Autres biens | Création du bien, hors lignes migrées | Validé, disponible et non supprimé à l’export |

Un utilisateur peut porter plusieurs demandes, préférences ou dossiers ; seuls les comptes représentent une acquisition unique. Les rôles actuels peuvent différer des rôles à l’inscription. Les utilisateurs supprimés après inscription restent comptés. Les lignes migrées sont exclues de l’activation par résidence pour éviter de compter un import comme une création. Pour J7/J14, une cohorte immature ne contribue ni au numérateur ni au dénominateur, même si elle a déjà converti. Les qualités à l’export n’ont pas une durée de maturation homogène.

## Classement des créneaux

- Lecture activité : au moins 5 événements répartis sur 3 dates actives et 3 occurrences possibles du jour ; classement par volume moyen par occurrence.
- Lecture résultats qualifiés : au moins 5 résultats qualifiés répartis sur 3 dates, puis classement par volume qualifié moyen.
- Lecture taux : au moins 20 cas évaluables sur 3 dates évaluables ; classement par borne basse de Wilson à 95 % plutôt que taux brut. Les cartes masquent les taux avec moins de 20 cas.

Ces seuils sont des garde-fous descriptifs. Les événements peuvent être corrélés, les créneaux sont comparés en grand nombre, et aucun ajustement causal ni test de différence entre heures n’est effectué. La borne de Wilson sert au classement prudent, pas à déclarer un horaire gagnant. Les cartes de récupération présentent des volumes bruts ou une part des demandes, avec dénominateur explicite.

## Réservations, calendrier et relances

Le délai pro est `date_reponse_proprietaire - created_at`, uniquement si les deux dates sont valides et que le délai est positif ou nul. Les absences de réponse ne deviennent pas des délais nuls. Le calendrier compte les actions `HOST` dédupliquées globalement par `change_request_id`, à la première heure de l’action. Plusieurs nuits touchées ne créent pas plusieurs actions. Les événements système sont exclus. La couverture du calendrier est affichée séparément ; elle ne couvre que novembre dans l’export actuel. Les chiffres croisés sont ceux de la plateforme, sans restriction aux mêmes hôtes ou résidences.

Trois horloges sont distinguées :

1. `reservations.created_at` : heure de départ d’une demande portant un statut actuel. Ce n’est pas l’heure du changement de statut.
2. `reservation_failure_reasons.responded_at` : heure de déclaration du motif. Les 61 déclarations disponibles ne forment pas un historique exhaustif d’échecs.
3. `reservation_reminders.sent_at` : heure d’une relance enregistrée. Les 1 252 lignes ne prouvent ni réception ni effet sur une conversion.

`updated_at` n’est jamais utilisé comme date de transition. Les séquences proposées utilisent des déclencheurs métier (acceptation, échéance réelle, annulation, besoin encore ouvert), sans inventer des délais universels de relance. Aucun message ni publicité n’est envoyé par cet onglet.

## Protocole de test proposé

Comparer les créneaux candidats à une diffusion large, avec même objectif, création et audience comparable ; utiliser le mécanisme d’expérimentation de la plateforme quand compatible. Le partage initial 50/50 du budget et quatre semaines d’observation sont des hypothèses de travail. Fixer le coût maximal, l’effet minimal et le volume nécessaire avant lancement. Laisser ensuite mûrir les cohortes J7/J14. Si l’échantillon est trop faible, ne pas déclarer de vainqueur.

Les données internes de publicité (115 impressions, 16 clics) ne remplacent pas les exports Meta/Google. La table de prospects marketing pro est vide. Sans dépenses, exposition et conversions attribuées, aucun CPA, CAC ou ROAS n’est calculé. Il faut relier campagne, canal, création, coût, exposition, utilisateur acquis et conversion métier horodatée pour évaluer les tests. La marge après acquisition nécessite aussi des coûts fiables.

Sources primaires consultées le 4 décembre 2026 : [Meta — tests A/B](https://business.facebook.com/business/measurement/ab-testing), [Google — Conversion Lift](https://support.google.com/google-ads/answer/12003020?hl=fr), [Google — programmation des annonces](https://support.google.com/google-ads/answer/2404244?hl=fr). Les campagnes Google pour applications ne supportent pas la programmation horaire décrite par cette dernière source.

## Reproduction et contrôles

```sh
python3 scripts/build-marketing-insights.py ../db/export_raw_db_md
python3 scripts/test-marketing-insights.py
node --experimental-strip-types --test scripts/test-marketing-ranking.mjs
npm run build
```

Le JSON public ne contient que des agrégats, des compteurs de qualité et des dates de couverture. Les identifiants utilisés pour les jointures restent dans le processus local de génération.
