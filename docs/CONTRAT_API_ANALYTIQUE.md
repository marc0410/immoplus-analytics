# Contrat API du dashboard analytique Immo Plus

## Objet et état actuel

Ce document décrit les données à fournir par `api-immoplus-v2` pour alimenter automatiquement les 20 onglets analytiques, l'onglet transversal Prévisions et l'onglet Cap 2027 du dashboard Next.js. Il s'agit d'un **contrat proposé** : les routes `/v1/analytics/*` ci-dessous n'existent pas encore. Les exemples JSON illustrent la forme et les unités attendues, **pas des résultats de production**.

Aujourd'hui, l'interface lit cinq exports figés : un export général, la segmentation, l'engagement, les opportunités et la carte de chaleur des inscriptions. Le premier est chargé en entier dans le navigateur, avec des lignes de tables et des jointures; les quatre autres sont lus ou embarqués séparément. Les filtres de réservation utilisent notamment des mois de 2026 codés en dur. Le contrat cible renvoie des agrégats calculés côté API, à la demande ou depuis un cache actualisé, et des périodes glissantes.

L'API NestJS utilise déjà le versionnement URI (`/v1/...`). Elle expose des statistiques administrateur sur les visites, réservations, biens, résidences, finances et utilisateurs, ainsi que `/v1/statistics/clients/kpis` et `/v1/statistics/pros/kpis`. Ces routes sont utiles pour réutiliser des services de calcul, mais leurs filtres et leur granularité ne couvrent pas les visualisations de ce dashboard. `/v1/pms/dashboard/*` concerne l'hôtellerie et ne doit pas être mélangé aux indicateurs de la marketplace.

## Conventions communes

Toutes les routes sont sous `/v1/analytics`. Les routes `POST` reçoivent un corps JSON validé par DTO. `GET` n'a pas de corps. Toute période est un intervalle **[from, to)** en dates ISO `YYYY-MM-DD`; `to` est exclu. `timezone` vaut `Africa/Abidjan` par défaut pour les découpages jour/heure, après vérification du fuseau d'enregistrement des dates en base. Les montants sont des entiers en **FCFA**; les durées sont en minutes ou jours explicitement nommés. `null` indique une métrique non calculable; zéro signifie une valeur effectivement nulle.

Le champ `filters` commun est un sous-ensemble de : `from`, `to`, `timezone`, `cityId`, `communeId`, `customerRole`, `residenceType`, `hostId`, `reservationStatus`, `invoiceStatus`. Les valeurs autorisées et leur compatibilité sont indiquées par chaque route; une dimension sans rapport est rejetée (`400`), jamais ignorée. `hostId` et les identifiants géographiques ne transitent que comme filtres internes; les réponses restent agrégées. Limiter les intervalles, valeurs de dimensions et taille des listes pour préserver la base.

Chaque réponse suit cette enveloppe (les exemples ci-dessous montrent surtout `data`) :

```json
{
  "data": {},
  "meta": {
    "generatedAt": "2026-12-01T10:15:00Z",
    "sourceMaxUpdatedAt": "2026-12-01T10:14:40Z",
    "timezone": "Africa/Abidjan",
    "filtersApplied": {},
    "scope": "filtered",
    "freshnessSeconds": 20,
    "warnings": []
  }
}
```

`generatedAt` date le calcul ou le cache; `sourceMaxUpdatedAt` date le dernier changement source connu. Si les sources n'ont pas de `updated_at` fiable, renvoyer `null` et une entrée dans `warnings`. Les exemples sont abrégés à un ou deux points de graphique, sans points de suspension dans le JSON. Les tableaux réels contiennent la série complète demandée.

## Catalogue des endpoints à créer

### 1. Métadonnées, fraîcheur et filtres

**Description.** Initialiser les filtres du dashboard, afficher la dernière actualisation et désactiver les modules dont la source est indisponible. Les valeurs de filtre sont des codes stables, accompagnés d'un libellé.

**Endpoint.** `GET /v1/analytics/meta` — sans payload.

**Réponse `data`.**

```json
{
  "availableFrom": "2025-01-01",
  "availableToExclusive": "2026-12-02",
  "defaultPeriodDays": 90,
  "filters": {
    "cities": [{"id": 1, "label": "Abidjan"}],
    "communes": [{"id": 12, "cityId": 1, "label": "Cocody"}],
    "customerRoles": [{"value": "customer", "label": "Client"}],
    "residenceTypes": [{"value": "appartement", "label": "Appartement"}],
    "reservationStatuses": [{"value": "terminee", "label": "Terminée"}]
  },
  "modules": [{"name": "bookings", "available": true, "sourceMaxUpdatedAt": "2026-12-01T10:14:40Z"}]
}
```

### 2. Vue générale

**Description.** KPI cohérents pour l'onglet Accueil : comptes, offre, réservations, encaissement et interactions. Chaque montant porte sa définition pour éviter de confondre GMV réservé, GMV payé, transactions PSP et commissions.

**Endpoint.** `POST /v1/analytics/overview/query`.

**Payload.** `{"filters":{"from":"2026-09-01","to":"2026-12-01","timezone":"Africa/Abidjan"}}`

**Réponse `data`.**

```json
{
  "kpis": {
    "accountsTotal": 9356,
    "newAccounts": 120,
    "activeResidences": 84,
    "reservationsCreated": 41,
    "reservationsPaid": 19,
    "reservationsCompleted": 12,
    "paidReservationGmvFcfa": 2100000,
    "successfulPaymentAmountFcfa": 2300000,
    "commissionRecordedFcfa": 180000,
    "conversationsCreated": 62,
    "paymentAttempts": 80
  },
  "reservationStatus": [{"status": "en_cours", "count": 8}],
  "trend": [{"period": "2026-11", "reservationsCreated": 14, "reservationsPaid": 7, "paidReservationGmvFcfa": 790000}],
  "quality": [{"code": "PAYMENT_SCOPE_DIFFERS", "severity": "info", "message": "Les paiements incluent plusieurs services."}]
}
```

### 3. Réservations et parcours

**Description.** Statuts actuels, créations par période, motifs d'échec, entonnoir par cohorte de création et répétition client. Les transitions historiques ne sont mesurables que si les événements existent; le statut courant ne doit pas servir à inventer une date de transition.

**Endpoint.** `POST /v1/analytics/bookings/query`.

**Payload.** `{"filters":{"from":"2026-09-01","to":"2026-12-01","cityId":1,"reservationStatus":null},"granularity":"month"}`

**Réponse `data`.**

```json
{
  "created": 41,
  "paid": 19,
  "completed": 12,
  "paidReservationGmvFcfa": 2100000,
  "recordedCommissionOnPaidFcfa": 180000,
  "averagePaidBasketFcfa": 110526,
  "currentStatus": [{"status": "terminee", "count": 12}],
  "invoiceStatus": [{"status": "paye", "count": 19}],
  "createdTrend": [{"period": "2026-11", "created": 14, "paid": 7, "paidGmvFcfa": 790000}],
  "createdWeekday": [{"weekday": 0, "count": 7}],
  "failureReasons": [{"reason": "payment_timeout", "count": 3}],
  "cohortFunnel": [{"cohort": "2026-11", "created": 14, "withPaymentAttempt": 9, "currentlyPaid": 7, "completedAndPaid": 5, "paidGmvFcfa": 790000}],
  "customersWithBookings": 35,
  "repeatCustomers": 6
}
```

**Sources.** `reservations`, `payments`, `reservation_failure_reasons`, `reservation_failure_reason_catalog`, `residences`, `users`, `roles`. Une réservation a une tentative si un paiement a `collection = "reservations"` et `item_id = reservations.id`, quel que soit son statut; dédupliquer par réservation. « Terminée et payée » combine `status_reservation = "terminee"` et `status_facture = "paye"`. `COUNT(DISTINCT reservations.id)` évite de multiplier les réservations après jointure avec des motifs ou tentatives.

### 4. Comportement et horaires des réservations

**Description.** Heures et jours de création, délai de réservation avant séjour, durée du séjour, panier et temps de réponse. La carte de chaleur utilise le jour local et l'heure locale de `created_at`, avec une cellule par couple jour/heure.

**Endpoint.** `POST /v1/analytics/bookings/behavior/query`.

**Payload.** `{"filters":{"from":"2026-09-01","to":"2026-12-01","timezone":"Africa/Abidjan","cityId":1},"granularity":"week"}`

**Réponse `data`.**

```json
{
  "requests": 41,
  "paid": 19,
  "distinctCustomers": 35,
  "customersWithMultipleRequests": 6,
  "customersWithMultiplePaidRequests": 2,
  "weekdayHourCells": [{"weekday": 0, "hourBandStart": 8, "requests": 4, "paid": 2}],
  "leadTimeDays": [{"band": "same_day", "requests": 8, "paid": 3}],
  "leadCoverage": 38,
  "invalidLeadDates": 1,
  "stayLengthDays": [{"band": "2-3", "count": 11}],
  "paidAmountBandsFcfa": [{"minInclusive": 0, "maxExclusive": 10000, "paid": 2, "amountFcfa": 12000}],
  "paidAmountCoverage": 18,
  "basketFcfa": {"count": 18, "average": 85000, "median": 70000},
  "successiveRequestIntervals": {"count": 8, "medianMinutes": 1140, "bands": [{"band": "under_1h", "count": 2}]},
  "responseTimeMinutes": {"count": 25, "median": 36, "p90": 180},
  "monthlyRepeatRate": [{"period": "2026-11", "customers": 12, "repeatCustomers": 2, "rate": 0.1667}]
}
```

**Sources.** `reservations`, dates de séjour, dates de réponse disponibles; distinguer délai renseigné et délai reconstruit. `weekday` : lundi=0 à dimanche=6; `hourBandStart` : 0, 4, 8, 12, 16 ou 20. Une métrique de délai doit toujours donner son dénominateur `count`. Les intervalles successifs se calculent entre demandes d'un même client **dans la sélection filtrée**. Le panneau historique du rapport 2026 ne peut rester une option par défaut dans une page automatisée : le remplacer par une période personnalisée explicite.

### 5. Marché et offre

**Description.** Offre par ville, type et statut de validation; demande issue des réservations et visites; écart de couverture par zone. Les biens à vendre/louer et les résidences de séjour gardent des dénominateurs séparés.

**Endpoint.** `POST /v1/analytics/market/query`.

**Payload.** `{"filters":{"from":"2026-09-01","to":"2026-12-01","cityId":null},"groupBy":"city"}`

**Réponse `data`.**

```json
{
  "residences": {"total": 100, "activeValidatedAvailable": 75, "byType": [{"type": "appartement", "count": 48}]},
  "listings": {"total": 60, "validated": 42},
  "zones": [{"cityId": 1, "communeId": 12, "city": "Abidjan", "commune": "Cocody", "activeResidences": 55, "validatedListings": 32, "reservationsCreated": 28, "reservationsPaid": 12, "visitRequests": 16}],
  "priceBandsFcfa": [{"minInclusive": 0, "maxExclusive": 25000, "reservationsCreated": 6, "reservationsPaid": 2, "activeResidences": 4}],
  "residenceValidation": [{"status": "approved", "count": 80}],
  "listingValidation": [{"status": "approved", "count": 42}]
}
```

**Sources.** `residences`, `biens_immobiliers`, `villes`, `communes`, `reservations`, `demandes_visites`. Les stocks d'offre sont mesurés **à la date de calcul**, sauf historique de statut disponible; les flux de demande respectent la période choisie.

### 6. Disponibilité, calendrier et frictions

**Description.** Disponibilité et blocages explicites du calendrier, changements, contrôles et réconciliations; comparer uniquement les nuits couvertes par les données. Une nuit absente du calendrier ne signifie pas « disponible ».

**Endpoint.** `POST /v1/analytics/availability/query`.

**Payload.** `{"filters":{"from":"2026-12-01","to":"2027-01-01","cityId":1},"granularity":"day"}`

**Réponse `data`.**

```json
{
  "calendarCoverage": {"residencesWithEntries": 32, "nightsWithEntries": 420},
  "nightStatus": [{"status": "blocked", "count": 95}],
  "blockedWeekdayCity": [{"weekday": 5, "cityId": 1, "city": "Abidjan", "count": 22}],
  "blockedDateCity": [{"date": "2026-12-05", "cityId": 1, "city": "Abidjan", "count": 4}],
  "nightStatusBySource": [{"source": "host", "status": "BLOCKED", "count": 18}],
  "nightStatusByMonth": [{"month": "2026-12", "status": "BLOCKED", "count": 95}],
  "changes": [{"action": "block", "count": 18}],
  "checks": {"total": 30, "failed": 4},
  "paymentReconciliations": {"total": 9, "unresolved": 2}
}
```

**Sources.** `residence_availability_nights`, `availability_events`, `availability_checks`, `availability_payment_reconciliations`, `residences`.

### 7. Préférences et géographie de la demande

**Description.** Intentions louer/acheter/investir, localités, types de biens et budgets déclarés; comparer demande déclarée et offre exploitable. Une préférence peut cibler plusieurs communes : compter des préférences distinctes par cellule et expliciter que la somme des zones peut dépasser le total.

**Endpoint.** `POST /v1/analytics/preferences/query`.

**Payload.** `{"filters":{"from":"2026-09-01","to":"2026-12-01","cityId":1},"groupBy":"commune"}`

**Réponse `data`.**

```json
{
  "preferences": 310,
  "withLocality": 280,
  "localityLinks": 420,
  "budgetFilled": 270,
  "budgetMissing": 40,
  "intent": [{"code": "rent", "label": "Louer", "count": 175}],
  "intentByZone": [{"intent": "Louer", "cityId": 1, "communeId": 12, "countDistinctPreferences": 38}],
  "intentByCity": [{"intent": "Louer", "cityId": 1, "city": "Abidjan", "countDistinctPreferences": 65}],
  "propertyTypes": [{"type": "apartment", "countDistinctPreferences": 120}],
  "budgetFcfa": [{"intent": "rent", "band": "100000-250000", "count": 44}],
  "shortStaySearches": {"total": 147, "matchedToCity": 146, "byCity": [{"cityId": 1, "city": "Abidjan", "count": 117}]},
  "coverage": [{"cityId": 1, "communeId": 12, "preferences": 38, "validatedListings": 11, "activeResidences": 8}]
}
```

**Sources.** `user_preferences` (`budget_min`, `budget_max`), `user_preference_communes`, `user_preference_property_types`, `intents`, `communes`, `villes`, `property_types`, `reverse_searches` et offre. Dans l'export audité, `search_history` contient zéro ligne; les 147 « recherches de court séjour » actuellement affichées correspondent aux **recherches inversées** et ne sont pas des sessions de recherche générale. Le nom `shortStaySearches` est conservé pour identifier le panneau existant, mais l'interface doit l'intituler « recherches inversées de séjour ». `matchedToCity` compte seulement les recherches dont la localité a pu être résolue. Le filtre temporel porte sur la création de chaque événement, pas sur le stock d'offre.

### 8. Comptes, clients et carte de chaleur des inscriptions

**Description.** Croissance des comptes, profil actuel, onboarding, segmentation client et carte jour × heure. Permet de filtrer par client, pro particulier ou pro entreprise, sans confondre rôle actuel et rôle lors de l'inscription.

**Endpoint.** `POST /v1/analytics/accounts/query`.

**Payload.** `{"filters":{"from":"2026-09-01","to":"2026-12-01","timezone":"Africa/Abidjan"},"roles":["customer","pro_particulier","pro_entreprise"],"includeDeleted":true,"granularity":"month"}`

**Réponse `data`.**

```json
{
  "newAccounts": 120,
  "byCurrentRole": [{"role": "customer", "count": 100}],
  "createdTrend": [{"period": "2026-11", "role": "customer", "count": 40}],
  "registrationHeatmap": [{"role": "customer", "weekday": 0, "hour": 9, "count": 5}],
  "excludedInternalRoles": 2,
  "missingCreationDate": 0,
  "deletedAccountsIncluded": 3,
  "roleAtSignupAvailable": false,
  "clientScoresTotal": 90,
  "clientScoredWithReservation": 35,
  "clientScoredRecurrent": 12,
  "clientBadges": [{"badge": "bronze", "count": 18}],
  "clientSegments": [{"segment": "loyal", "count": 21}],
  "clientRisks": [{"level": "low", "count": 73}],
  "clientSegmentRisk": [{"segment": "loyal", "level": "normal", "count": 19}],
  "clientScoreBands": [{"band": "75-100", "count": 32}],
  "customersWithBooking": 35,
  "customersWithMultipleBookings": 6,
  "repeatRate": 0.1714,
  "repeatCohorts": [{"cohort": "2026-09", "customers": 12, "matured30Days": true, "repeatWithin30Days": 2, "repeatWithin90Days": 4}],
  "signupToFirstBookingDays": {"count": 28, "median": 15}
}
```

**Sources.** `users`, `roles`, `client_scores`, `reservations`, éventuellement événements de changement de rôle s'ils existent. `client_scores` représente les comptes scorés, pas tous les utilisateurs : fournir les dénominateurs dans les graphiques. La carte reflète le **rôle actuel** jusqu'à disponibilité d'un historique fiable. Les cohortes de retour sont ancrées sur le mois de **première réservation**; les fenêtres de 30/90 jours immatures sont signalées séparément. Le graphique « profils à l'inscription » existant doit être renommé « rôles actuels des comptes » tant qu'un historique de rôle ne permet pas de prouver le rôle initial.

### 9. Professionnels, demandes et certification

**Description.** Suivre l'entrée dans le parcours pro, demandes par statut/activité, passage à la certification et scores détaillés. Ne pas interpréter la certification actuelle comme l'état au moment de la demande.

**Endpoint.** `POST /v1/analytics/professionals/query`.

**Payload.** `{"filters":{"from":"2026-09-01","to":"2026-12-01","cityId":1},"cohortBy":"application_created_at"}`

**Réponse `data`.**

```json
{
  "applications": 42,
  "distinctApplicants": 40,
  "applicationStatus": [{"status": "approved", "count": 23}],
  "applicationActivity": [{"activity": "agent", "count": 17}],
  "applicationActivityStatus": [{"activity": "agent", "status": "approved", "count": 8}],
  "applicationTrend": [{"period": "2026-11", "status": "pending", "count": 4}],
  "applicationCertificationLink": [{"applicationStatus": "approved", "linked": true, "count": 22}],
  "applicantsWithCurrentCertification": 22,
  "certifications": {"total": 90, "status": [{"status": "en_progression", "count": 53}], "scoreBands": [{"band": "75-100", "count": 28}], "averageComponents": {"information": 72, "reservations": 61, "reviews": 55, "reliability": 80}},
  "missingInformation": [{"field": "identity", "count": 9}]
}
```

**Sources.** `demandes_pro_particulier`, `pro_certifications`, `users`. Les routes existantes `/v1/statistics/pros/kpis` et `/v1/statistics/pros` peuvent fournir une partie des calculs, sans exposer leurs listes individuelles au dashboard.

### 10. Notifications et engagement

**Description.** Volume, destinataires distincts, catégories, lectures observées, installations push actives. `read_at` prouve seulement une lecture enregistrée; il ne mesure pas à lui seul la livraison ni le taux de consultation réel.

**Endpoint.** `POST /v1/analytics/notifications/query`.

**Payload.** `{"filters":{"from":"2026-09-01","to":"2026-12-01"},"granularity":"month"}`

**Réponse `data`.**

```json
{
  "created": 1200,
  "markedRead": 24,
  "distinctRecipients": 340,
  "byCategory": [{"category": "alert", "created": 880, "markedRead": 12, "distinctRecipients": 260}],
  "trend": [{"period": "2026-11", "created": 410, "markedRead": 8}],
  "pushInstallations": {"total": 700, "disabled": 50, "byApp": [{"app": "client", "count": 530}], "byPlatform": [{"platform": "android", "count": 500}]}
}
```

**Sources.** `notifications`, `push_installations`. Période sur `notifications.created_at`; les installations sont un stock actuel, daté par `sourceMaxUpdatedAt`.

### 11. Inscription et vérification téléphonique

**Description.** Défis OTP, statuts, tentatives, canaux et envois enregistrés pour localiser les points de friction. Un envoi `SENT` n'est pas une preuve de réception.

**Endpoint.** `POST /v1/analytics/authentication/query`.

**Payload.** `{"filters":{"from":"2026-09-01","to":"2026-12-01"},"granularity":"week"}`

**Réponse `data`.**

```json
{
  "challenges": 120,
  "status": [{"status": "VERIFIED", "count": 63}],
  "attemptBands": [{"band": "0", "count": 38}],
  "trend": [{"period": "2026-W48", "status": "expired", "count": 5}],
  "challengeChannels": [{"channel": "sms", "count": 95}],
  "deliveries": {"attempts": 116, "linkedChallenges": 110, "deliveredAtFilled": 0, "byChannel": [{"channel": "sms", "count": 95}], "status": [{"status": "SENT", "count": 116}]}
}
```

**Sources.** `auth_phone_challenges`, `auth_otp_deliveries`. Ne jamais exposer numéro, code OTP ou identifiant de défi.

### 12. Demandes de visite

**Description.** Conversion des demandes par type, statut, paiement et ville, rapportée au stock d'annonces concerné.

**Endpoint.** `POST /v1/analytics/visits/query`.

**Payload.** `{"filters":{"from":"2026-09-01","to":"2026-12-01","cityId":1},"granularity":"month"}`

**Réponse `data`.**

```json
{
  "requests": 45,
  "distinctListingsRequested": 31,
  "validatedListings": 100,
  "byTypeStatus": [{"type": "physical", "status": "accepted", "count": 12}],
  "byTypeInvoiceStatus": [{"type": "physical", "invoiceStatus": "paid", "count": 8}],
  "byCityStatus": [{"cityId": 1, "city": "Abidjan", "status": "valide", "count": 18}],
  "trend": [{"period": "2026-11", "count": 15}]
}
```

**Sources.** `demandes_visites`, `biens_immobiliers`, `villes`. La ville provient du bien associé, si disponible.

### 13. Relances de réservation

**Description.** Quantifier les relances créées, par type et état de canal, puis examiner les réservations associées. Ne conclure à une amélioration de conversion que sur une comparaison de cohortes définie.

**Endpoint.** `POST /v1/analytics/reminders/query`.

**Payload.** `{"filters":{"from":"2026-09-01","to":"2026-12-01"},"granularity":"month"}`

**Réponse `data`.**

```json
{
  "reminders": 120,
  "byKind": [{"kind": "payment", "count": 65}],
  "byChannelState": [{"channel": "push", "state": "failed", "count": 4}],
  "byKindChannelState": [{"kind": "payment", "channel": "push", "state": "sent", "count": 42}],
  "trend": [{"period": "2026-11", "count": 39}],
  "distinctReservations": 91
}
```

**Sources.** `reservation_reminders`, `reservations`. État `sent` = tentative/envoi enregistré, pas réception prouvée.

### 14. Matching, alertes et recherche inversée

**Description.** Pipeline de demande depuis alertes ou recherches inversées jusqu'aux propositions, vues et matchs. Les comptes doivent être dédupliqués par entité d'origine; afficher séparément les deux parcours si leurs identifiants ne se rejoignent pas.

**Endpoint.** `POST /v1/analytics/matching/query`.

**Payload.** `{"filters":{"from":"2026-09-01","to":"2026-12-01","cityId":1},"cohortBy":"request_created_at"}`

**Réponse `data`.**

```json
{
  "alerts": {"created": 110, "byStatus": [{"status": "active", "count": 72}], "proposals": 40, "professionalViews": 61, "matches": 9},
  "availabilityEvents": {"total": 27, "byAction": [{"action": "block", "count": 10}]},
  "notificationCollections": [{"collection": "alert", "count": 880}],
  "video": {"videos": 30, "views": 1200, "likes": 74, "averageWatchMs": 18000, "viewsTrend": [{"period": "2026-11", "count": 115}]},
  "reverseSearch": {"requests": 35, "sessions": 28, "proposals": 14, "checkouts": 3, "byStatus": [{"status": "open", "count": 12}]},
  "trend": [{"period": "2026-11", "alertsCreated": 33, "reverseRequests": 11}]
}
```

**Sources.** `alerts`, `alert_proposals`, `alert_professional_views`, `alert_matches`, `reverse_searches`, `reverse_search_v2_requests`, `reverse_search_v2_sessions`, `reverse_search_v2_proposals`, `reverse_search_v2_checkouts`, `feed_videos`, `video_view_events`, `video_likes`, `availability_events`, `notifications`. Vérifier les clés de liaison et les différences entre versions avant tout taux de conversion. Les métriques média et disponibilité sont des panneaux de contexte séparés, pas des étapes du tunnel de matching.

### 15. Messages et conversations

**Description.** Volume, rôles des participants, délais de réponse et conversations reliées à une réservation. Ne transmettre aucun contenu de message à l'interface.

**Endpoint.** `POST /v1/analytics/messaging/query`.

**Payload.** `{"filters":{"from":"2026-09-01","to":"2026-12-01"},"granularity":"month"}`

**Réponse `data`.**

```json
{
  "conversationsCreated": 62,
  "messagesCreated": 410,
  "conversationsWithReservation": 19,
  "bySenderRole": [{"role": "customer", "count": 240}],
  "byMessageType": [{"type": "text", "count": 350}],
  "classifiedTextMessages": 160,
  "topics": [{"topic": "disponibilite", "count": 34}],
  "byRecipientRole": [{"role": "pro_particulier", "pairs": 60, "medianMinutes": 24, "within15Minutes": 22}],
  "responseGapMinutes": {"pairs": 112, "median": 24, "p90": 200},
  "moderation": [{"status": "flagged", "count": 3}],
  "conversationBookingLink": {"withReservationForeignKey": 19, "sameUserReservationsLinkable": 25, "note": "Liaison indicative par utilisateur."},
  "trend": [{"period": "2026-11", "conversations": 20, "messages": 132}]
}
```

**Sources.** `conversations`, `conversation_messages`, éventuellement `chat_sessions`/`chat_messages` selon le parcours retenu, `reservations`, `users`, `roles`. Ne pas additionner deux systèmes de messagerie sans déduplication/documentation. Les thèmes ne sont publiés que sous forme de comptes agrégés après classification côté serveur; aucune phrase ni extrait du message dans la réponse.

### 16. Paiements et économie

**Description.** Transactions par service, méthode et statut, sommes effectivement réussies, GMV des réservations payées et commissions enregistrées. Donner les deux bases côte à côte, sans les forcer à se réconcilier si le paiement couvre d'autres collections.

**Endpoint.** `POST /v1/analytics/payments/query`.

**Payload.** `{"filters":{"from":"2026-09-01","to":"2026-12-01"},"granularity":"month"}`

**Réponse `data`.**

```json
{
  "transactions": 80,
  "successfulTransactions": 50,
  "successfulAmountFcfa": 4200000,
  "paidReservationGmvFcfa": 3900000,
  "recordedReservationCommissionFcfa": 340000,
  "configuredCommissionPercent": 10,
  "theoreticalCommissionAtConfiguredRateFcfa": 390000,
  "successfulPaymentsMinusPaidReservationGmvFcfa": 300000,
  "byStatus": [{"status": "successful", "count": 50}],
  "byCollectionStatus": [{"collection": "reservations", "status": "successful", "count": 39, "amountFcfa": 3900000}],
  "byCollection": [{"collection": "reservations", "count": 64}],
  "byMethod": [{"method": "wave", "count": 55}],
  "trend": [{"period": "2026-11", "successfulAmountFcfa": 1400000, "paidReservationGmvFcfa": 1300000}]
}
```

**Sources.** `payments`, `reservations`, éventuellement `reservation_payment_requirements` et événements PSP pour audit. Éviter le double comptage des tentatives et des webhooks; définir les statuts réussis par enum de l'API.

### 17. Portefeuilles, retraits et transferts

**Description.** Flux monétaires de sortie, demandes par statut, tentatives de transfert et transactions de portefeuille. Une demande et ses transferts ne sont pas une seule ligne comptable.

**Endpoint.** `POST /v1/analytics/payouts/query`.

**Payload.** `{"filters":{"from":"2026-09-01","to":"2026-12-01"},"granularity":"month"}`

**Réponse `data`.**

```json
{
  "withdrawalRequests": 40,
  "requestedAmountFcfa": 2500000,
  "requestStatus": [{"status": "completed", "count": 24, "amountFcfa": 1600000}],
  "operatorStatus": [{"operator": "wave", "status": "COMPLETED", "count": 23}],
  "transfers": 35,
  "transferStatus": [{"status": "success", "count": 25}],
  "requestsWithTransfer": 30,
  "walletTransactions": {"count": 98, "byType": [{"type": "withdrawal", "count": 38}]},
  "trend": [{"period": "2026-11", "requests": 13, "completed": 7}],
  "requestTrendByStatus": [{"period": "2026-11", "status": "COMPLETED", "count": 7}]
}
```

**Sources.** `wallet_withdrawal_requests`, `transfers`, `wallet_transactions`; jointure dédupliquée par demande et transfert, sans addition des montants de tables différentes.

### 18. Dictionnaire et qualité des données

**Description.** Remplacer la liste de 176 tables envoyée au navigateur par un catalogue paginé et des indicateurs de complétude utiles à la décision. Ne jamais inclure les valeurs brutes sensibles.

**Endpoint.** `GET /v1/analytics/catalog?domain=bookings&page=1&pageSize=25`.

**Payload (query string).** `{"domain":"bookings","page":1,"pageSize":25}`

**Réponse `data`.**

```json
{
  "items": [{"dataset": "reservations", "description": "Réservations de séjours", "rowCount": 2667, "maxUpdatedAt": "2026-12-01T10:14:40Z", "metrics": ["created", "paid", "gmvFcfa"], "quality": [{"field": "created_at", "nonNullRate": 1}]}],
  "page": 1,
  "pageSize": 25,
  "totalItems": 30
}
```

### 19. Explorateur d'agrégats

**Description.** Offrir des répartitions et séries ad hoc sur les seules dimensions et métriques autorisées par le catalogue, avec pagination et bornes strictes. Aucune ligne brute, recherche libre SQL, texte ou champ personnel.

**Endpoint.** `POST /v1/analytics/explorer/query`.

**Payload.**

```json
{
  "dataset": "reservations",
  "metrics": ["count", "paidGmvFcfa"],
  "dimensions": ["city", "month"],
  "filters": {"from": "2026-09-01", "to": "2026-12-01"},
  "sort": {"by": "count", "direction": "desc"},
  "page": 1,
  "pageSize": 25
}
```

**Réponse `data`.**

```json
{
  "columns": ["city", "month", "count", "paidGmvFcfa"],
  "rows": [{"city": "Abidjan", "month": "2026-11", "count": 12, "paidGmvFcfa": 620000}],
  "page": 1,
  "pageSize": 25,
  "totalGroups": 18,
  "suppressedGroups": 0
}
```

Pour les très petits groupes, appliquer un seuil de publication défini par l'équipe produit et comptabiliser les groupes masqués. Le CSV doit exporter la même agrégation et les mêmes filtres que la vue, via un export serveur borné ou un téléchargement des groupes affichés.

### 20. Délais de réponse et de paiement

**Description.** Alimenter l'onglet Délais & statuts avec la couverture des horodatages, les délais de réponse pro, les délais entre acceptation et paiement, et les échéances dépassées. Ces mesures dépendent de dates et sous-populations différentes : le nombre de dossiers mesurables accompagne chaque valeur.

**Endpoint.** `POST /v1/analytics/timing/query`.

**Payload.** `{"filters":{"from":"2026-09-01","to":"2026-12-01","cityId":1,"timezone":"Africa/Abidjan"},"responseBandMinutes":[0,15,60,1440],"paymentBandMinutes":[0,15,60,1440]}`

**Réponse `data`.**

```json
{
  "reservations": 41,
  "response": {
    "measurable": 29,
    "medianMinutes": 36,
    "bands": [{"minInclusive": 0, "maxExclusive": 15, "count": 8}],
    "paidByResponseBand": [{"minInclusive": 0, "maxExclusive": 15, "reservations": 8, "paid": 5}],
    "byCurrentStatus": [{"status": "terminee", "measurable": 7, "medianMinutes": 28}]
  },
  "payment": {
    "reservationsWithAttempt": 24,
    "acceptedWithReplyTimestamp": 20,
    "paidWithMeasurableLag": 13,
    "successLagMinutes": {"count": 13, "median": 42, "bands": [{"minInclusive": 0, "maxExclusive": 15, "count": 3}]},
    "successfulAttemptLagMinutes": {"count": 12, "median": 38},
    "failedAttemptLagMinutes": {"count": 9, "median": 55},
    "deadlinesRecorded": 16,
    "unpaidWithDeadline": 8,
    "unpaidAfterDeadline": 4
  }
}
```

**Sources.** `reservations.date_reponse_proprietaire`, `reservations.delais_pro_reponse`, `reservations.delais_paiement_client`, `payments.created_at`, `payments.paid_at`, `payments.payment_status`, et les éventuelles échéances explicites des exigences de paiement. Vérifier dans le service existant l'interprétation exacte des durées `delais_*`; ne pas ajouter un délai enregistré à une date sans confirmer son unité. Un paiement tenté n'est pas un paiement réussi. Les délais négatifs ou sans date de départ sont exclus et comptés dans `meta.warnings`.

### 21. Simulations prospectives transversales

**Description.** Alimenter l'onglet Prévisions et le simulateur de chacun des 20 onglets avec des valeurs de référence fraîches et, lorsque les données le permettent, des effets estimés par expérience ou cohorte. Le dashboard actuel applique trois variations choisies par l'utilisateur sur un volume observé : il s'agit d'un **scénario conditionnel**, pas d'un modèle prédictif validé. L'API doit conserver cette distinction et ne jamais produire un intervalle de confiance inventé.

**Endpoint.** `POST /v1/analytics/forecasts/scenarios`.

**Payload.**

```json
{
  "section": "bookings",
  "filters": {"from": "2026-09-01", "to": "2026-12-01", "timezone": "Africa/Abidjan"},
  "horizonMonths": 6,
  "assumptions": [
    {"action": "targeted_reminders", "assumedMetricChangePct": 5},
    {"action": "host_capacity", "assumedMetricChangePct": 8},
    {"action": "payment_flow", "assumedMetricChangePct": 4}
  ]
}
```

**Réponse `data`.**

```json
{
  "section": "bookings",
  "metric": "paid_reservations",
  "baseline": 19,
  "baselinePopulation": 41,
  "projectedAtComparableScope": 22,
  "horizonMonths": 6,
  "curve": [{"month": 0, "observedReference": 19, "scenarioEquivalent": 19}, {"month": 6, "observedReference": 19, "scenarioEquivalent": 22}],
  "method": "user_assumptions_additive",
  "causalEvidence": "none",
  "confidenceInterval": null,
  "warnings": ["Trajectoire illustrative; les effets des actions ne sont pas estimés sur un essai contrôlé."]
}
```

**Règles.** `section` doit être l'un des 20 identifiants analytiques autorisés; aucune hypothèse n'est acceptée hors des trois actions documentées pour cette section. Le `baseline` provient de la même période que les filtres quand la métrique est un flux; un stock porte sa date d'observation. L'API fournit `baselinePopulation` pour plafonner les métriques de sous-ensemble. Si l'API mesure ensuite un effet réel par cohorte ou test contrôlé, publier la méthode, l'échantillon, la période et l'incertitude avant de qualifier le résultat de prédiction. La vue actuelle garde ses scénarios dans le navigateur et utilise l'export du 30 novembre 2026; ce endpoint n'est pas encore branché.

### 22. Prévisions statistiques des flux mensuels

**Description.** Calculer les prévisions sur les séries réellement observées, indépendamment des curseurs de la section 21. La version locale lit l'export du 30 novembre 2026, compare « dernier mois », moyenne des trois derniers mois et tendance amortie, puis évalue les erreurs en rejouant les prévisions sur des dates passées. À chaque date de validation, la sélection du modèle est refaite avec les seules données alors connues. L'API devra recalculer ces résultats après chaque actualisation des agrégats.

**Endpoint.** `POST /v1/analytics/forecasts/series`.

**Payload.**

```json
{
  "sections": ["overview", "bookings", "payments", "professionals"],
  "horizonMonths": 3,
  "timezone": "Africa/Abidjan",
  "filters": {"cityId": null, "role": null},
  "asOf": null
}
```

**Réponse `data` abrégée.**

```json
{
  "asOf": "2026-11-30T10:53:39Z",
  "horizonMonths": 3,
  "method": "rolling_origin_nested_selection",
  "sections": [
    {
      "section": "bookings",
      "metric": "reservation_requests_created",
      "unit": "requests_per_month",
      "source": "reservations.created_at",
      "scope": "global",
      "status": "backtested",
      "history": [{"month": "2026-11", "count": 269, "complete": false}],
      "model": "last",
      "backtest": {"folds": 4, "mae": 58, "naiveMae": 58},
      "forecast": [{"month": "2026-12", "point": 269, "lower": 150, "upper": 388, "errorSample": 4}],
      "intervalMethod": "maximum_past_absolute_error",
      "coverageProbability": null,
      "causalEvidence": "none",
      "warnings": ["Novembre est incomplet; la fourchette ne garantit aucune probabilité de couverture."]
    },
    {
      "section": "authentication",
      "metric": "phone_challenges_created",
      "unit": "challenges_per_month",
      "source": "auth_phone_challenges.created_at",
      "scope": "global",
      "status": "insufficient",
      "history": [{"month": "2026-11", "count": 1023, "complete": false}],
      "model": null,
      "backtest": null,
      "forecast": [],
      "reason": "Un seul mois observé; série trop courte pour un test glissant."
    }
  ]
}
```

**Règles.** Une ligne mensuelle par indicateur, y compris les mois à zéro; distinguer absence de données et vrai zéro. Utiliser les dates d'événement métier et les mêmes conditions de statut que les onglets sources. Publier la date de clôture, la complétude du dernier mois, la taille de chaque échantillon de validation et la définition de la métrique. Un modèle sélectionné sur quatre erreurs passées n'est pas une garantie de précision future; si son erreur dépasse celle de la référence simple, l'afficher. Les bornes calculées à partir de l'erreur maximale passée sont **des repères empiriques**, pas des intervalles de confiance. Les retourner à `null` si aucun test du même horizon n'existe. Marquer `limited` pour une validation trop courte et `insufficient` si aucune prévision défendable n'est possible. Les effets de communication, recrutement et améliorations du produit appartiennent exclusivement aux scénarios ou à une estimation causale fondée sur une expérience.

**État actuel.** L'export statique permet une prévision sur 10 des 20 onglets, dont les professionnels avec validation limitée; les autres manquent d'historique mensuel. Plusieurs onglets utilisent le même flux sous des angles différents : `overview` et `customers` partagent les créations de comptes, `bookings` et `behavior` les demandes de réservation, `preferences` et `segmentation` les préférences. Le serveur doit calculer chaque série source une seule fois et la réutiliser. Après actualisation de l'export, régénérer la prévision locale avec `python3 scripts/build-statistical-forecasts.py --cutoff 2026-11-30T10:53:39Z`, en remplaçant la date par la clôture réelle du nouvel export; la page Next.js ne lit pas encore cet endpoint.

### 23. Cap 2027 : trajectoires par activité

**Description.** Alimenter l'onglet annuel avec les séries mensuelles de réservation de court séjour, paiements de réservation réussis, annonces de location mensuelle créées, visites immobilières, résidences créées, comptes créés, réservations PMS, alertes et correspondances iMatch, recherches inversées de séjour et préférences « louer ». Les flux sont **distincts** : aucune somme transversale n'est autorisée. La courbe 2027 actuelle extrapole le modèle retenu mois par mois; elle n'a pas de validation rétrospective à douze mois. Un total annuel est donc une **projection exploratoire**, même lorsque les erreurs à un mois ont été testées.

**Endpoint.** `POST /v1/analytics/forecasts/outlook`.

**Payload.**

```json
{
  "year": 2027,
  "categories": ["short_stays", "paid_stays", "rental_supply", "property_visits", "residence_supply", "new_accounts", "hotels", "imatch_alerts", "imatch_matches", "stay_searches", "renting_intentions", "moving_matches"],
  "timezone": "Africa/Abidjan",
  "asOf": null
}
```

**Réponse `data` abrégée.**

```json
{
  "year": 2027,
  "asOf": "2026-11-30T10:53:39Z",
  "categories": [
    {
      "id": "short_stays",
      "metric": "reservation_requests_created",
      "source": "reservations.created_at",
      "status": "backtested",
      "observed2026": 2519,
      "observedThrough": "2026-11",
      "history": [{"month": "2026-11", "count": 269, "complete": false}],
      "model": "last",
      "oneMonthBacktest": {"folds": 4, "mae": 58, "naiveMae": 58},
      "forecast": [{"month": "2027-01", "point": 269}],
      "annualTotal": 3228,
      "annualHorizonValidated": false,
      "annualPredictionInterval": null
    },
    {
      "id": "hotels",
      "metric": "pms_reservations_created",
      "source": "pms_reservations.created_at",
      "status": "insufficient",
      "observed2026": 29,
      "observedThrough": "2026-11",
      "history": [{"month": "2026-11", "count": 18, "complete": false}],
      "model": null,
      "oneMonthBacktest": null,
      "forecast": [],
      "annualTotal": null,
      "reason": "Historique mensuel insuffisant."
    }
  ]
}
```

**Sources et limites.** `short_stays` = demandes créées, pas nuitées ni séjours payés. `paid_stays` = transactions `payments.collection=reservations` avec `payment_status=successful`, pas des clients uniques. `rental_supply` = `biens_immobiliers.created_at` avec `type_location=mois`, donc créations d'offres et non baux signés; le type est celui observé à l'export. `property_visits` = `demandes_visites.created_at`; `residence_supply` = `residences.created_at`; `new_accounts` = `users.created_at`. `hotels` lit `pms_reservations` séparément des réservations marketplace; les compteurs répétés de `pms_analytics_snapshots` ne sont pas additionnés comme réservations uniques sans rapprochement. `imatch_alerts` lit `alerts.created_at`, `imatch_matches` lit `alert_matches.notified_at`, `moving_matches` lit `immo_relais_matches.created_at` : ne jamais traiter ces trois flux comme une seule population. `stay_searches` lit `reverse_searches.created_at` et ne représente pas les recherches générales, car `search_history` est vide dans l'export. `renting_intentions` relie `user_preferences.intent_id` à `intents.code=location`; ce sont des déclarations, pas des locations réalisées.

**Règles de prévision.** Retourner les 12 mois de janvier à décembre, la date du dernier événement connu, la complétude du dernier mois, le nombre de validations et l'erreur mesurée. Ne pas appliquer une saisonnalité annuelle à seulement quatorze mois d'historique. Si l'horizon demandé dépasse les horizons validables, ne pas inventer de fourchette ou de probabilité; `annualPredictionInterval` reste `null`. Les séries PMS, iMatch, recherche et intentions trop courtes restent à `insufficient`. Pour les rendre prévisibles, collecter les mêmes événements datés pendant plusieurs mois, puis rejouer les modèles sur une année passée avant d'annoncer une précision annuelle. L'onglet actuel utilise l'export statique du 30 novembre 2026; le script local régénère aussi `outlook-2027.json` avec la commande de la section 22.

## Audit de couverture des 20 onglets analytiques

Cette matrice résulte d'une lecture des composants réellement affichés, y compris leurs cartes de chaleur, filtres et exports. Les champs listés sont **obligatoires** pour reproduire les analyses actuelles sans transférer de lignes brutes au navigateur; les exemples JSON précédents n'illustrent qu'une partie des séries.

| Onglet | Données minimales à fournir | Contrôle de filtre ou d'export |
|---|---|---|
| Vue d'ensemble | demandes, payées, terminées, GMV payé, commission sur payées, comptes totaux, statuts, tendance mensuelle, offre prête, conversations, tentatives PSP | 6 filtres de réservations; distinguer les KPI globaux des KPI filtrés |
| Réservations | mêmes KPI filtrés, panier moyen payé, tendance demandes/payées/GMV, motifs d'échec, jours de création | filtre statut et CSV des réservations filtrées : voir règle d'export ci-dessous |
| Parcours | cohorte mensuelle avec demandes, réservations avec tentative, payées, terminées **et payées**, GMV payé | animation et export CSV calculables directement depuis `cohortFunnel` |
| Comportements | 7 × 6 cellules demandes/payées, créneaux dominants, anticipation avec payées, couverture des dates, intervalles entre demandes, récurrence, montants payés par tranche et somme | période personnalisée; mêmes filtres que les réservations |
| Visites immobilières | statuts, types, type × statut, type × facture, ville × statut, tendance, annonces liées et stock d'annonces | filtre type de visite et carte ville × statut |
| Zones & prix | ville et commune : offre prête, demandes, payées; bandes de prix; stocks de résidences | stock à date de calcul, flux dans la période |
| Calendrier offre | nuits par statut et source, mois, blocages par **date × ville**, résidences couvertes | filtres mois et ville de la carte |
| Délais & statuts | couverture des réponses, médiane et tranches, paiement par tranche de réponse, tentatives liées, médiane de paiement, échéances non payées | `timing/query` et dénominateur de chaque délai |
| Intentions | préférences, budgets renseignés/manquants, intentions, villes et types, **recherches inversées localisées** | ne pas fusionner préférence enregistrée et recherche inversée; `search_history` est vide dans l'export |
| Segmentation | intention × ville/commune, liens géographiques, statuts/scores/composantes pro; badges/segments/risques/scores client, segment × risque, clients scorés récurrents/avec réservation | filtres intention puis ville; stocks de scores à date de calcul |
| Notifications | collection × volume/lecture/destinataires, tendance par collection, installations par application et plateforme | filtre collection; section de relances via `reminders/query` |
| Inscription | défi × statut/semaine, tentatives, envois, livraison horodatée, canaux; inscription par rôle × mois × jour × heure | sélecteurs semaine, profil et mois indépendants |
| Parcours pro | demandes, personnes, activité × statut, mois × statut, lien demande × certification; score de certification | filtre activité; les certifications restent un stock daté |
| Clients & offre | comptes, clients avec demande, clients récurrents, résidences et types, cohortes de ré-réservation à 30/90 jours, créations mensuelles | exposer maturité de cohorte et rôle **actuel** |
| Matching & médias | alertes/statuts, propositions, recherches inversées/statuts, vues et likes vidéo, événements de disponibilité, notifications par collection | métriques contextuelles distinctes du tunnel de matching |
| Messages | volumes, types, thèmes classifiés, réponses par rôle destinataire, conversations liées à réservation et réservations liables | aucun texte de message transmis |
| Paiements | tentatives/réussites, statuts, méthodes, collections, montant réussi, GMV payé, commission enregistrée/théorique, taux configuré, écart de rapprochement | période cohérente, sans addition des tentatives |
| Reversements | statuts et montants des demandes, opérateur × statut, tentatives de transfert/statuts, demandes liées, portefeuille par type, évolution mensuelle | ne pas additionner demandes et transferts |
| Dictionnaire | toutes tables consultables, colonnes, types, rôle, taux rempli, distinct sûr, sensibilité, compte de tables vides, qualité, totaux | recherche table **ou colonne**, filtre vide/avec données, export CSV complet, mapping local |
| Explorateur | jeux/colonnes/dimensions/mesures autorisés, choix d'un champ de date, nombre de groupes et d'observations par groupe, somme/moyenne | CSV de la même requête; limite de groupes et suppression des petits effectifs |

L'onglet transversal **Prévisions** réunit les 20 métriques de référence, leurs trois actions, les scénarios sauvegardés localement et les prévisions statistiques des séries disponibles. L'onglet **Cap 2027** présente douze parcours produit, dont six trajectoires annuelles exploratoires et six séries encore insuffisantes. Leurs futurs branchements passent par `forecasts/scenarios`, `forecasts/series` et `forecasts/outlook`; la réalisation d'un endpoint de scénario ne rendra pas ses hypothèses causalement validées.

### Exigences transversales révélées par l'audit

- **Périmètre des filtres.** Le shell actuel applique `period`, `status`, `role`, `rtype`, `city`, `host` uniquement aux quatre premiers onglets. Chaque réponse doit indiquer `filtersApplied` et `scope` (`filtered` ou `global`) par bloc de métriques, afin de ne pas présenter un stock global comme une mesure filtrée. Les identifiants de l'API (`cityId`, `hostId`) remplacent les noms comme valeur de filtre; les libellés viennent de `meta`.
- **Séries complètes.** Les exemples à une ligne ne sont pas une limite : renvoyer toutes les cellules demandées par la période, y compris les catégories de statut réellement présentes en base. Un `0` peut être rendu côté interface pour une cellule absente; les `null` restent réservés aux données inconnues.
- **Statuts réels.** Le contrat doit reprendre les enums de l'API. L'export de contrôle emploie notamment `paye`/`non_paye` pour `reservations.status_facture`, `terminee` pour un séjour terminé, `successful`/`failed` pour `payments.payment_status`, et `reservations` pour `payments.collection`. Ne pas traduire ces codes en anglais avant le calcul; traduire seulement le libellé de présentation.
- **Retours clients.** Le taux de ré-réservation à 30/90 jours ne se déduit pas de `client_scores.client_recurrent` seul : il faut les dates des réservations par client et ne comparer que les cohortes arrivées à maturité.
- **Recommandations.** Toutes les vues comportent un panneau de conseils. Les règles doivent consommer les mêmes chiffres et le même périmètre que les graphiques; un conseil ne peut citer un chiffre global dans une sélection filtrée sans le signaler. Les seuils et tailles minimales d'échantillon sont documentés dans les services.

### Export et dictionnaire : contrats complémentaires indispensables

L'export « réservations filtrées » du dashboard nécessite une route dédiée, car `bookings/query` ne retourne volontairement que des agrégats. Proposition : `POST /v1/analytics/bookings/export`, même `filters` que `bookings/query`, réponse `text/csv` contenant **date de création au jour**, statut réservation/facture, montant réservation, commission, rôle client, type de résidence et ville, sans identifiant, nom ou contact. Appliquer contrôle d'accès, limite de période et plafond de lignes; un export exhaustif doit être asynchrone si nécessaire.

Le catalogue a besoin du contrat détaillé suivant en plus de l'exemple de la section 18 : `GET /v1/analytics/catalog?query=reservation&scope=has&page=1&pageSize=25` renvoie `summary` (`tableCount`, `rowCount`, `emptyTableCount`, `qualityChecks`) et, pour chaque table, `name`, `rowCount`, `columnCount`, `columns` (`name`, `inferredType`, `role`, `fillRate`, `distinctSafe`, `sensitive`, `allowedAsDimension`, `allowedMeasures`, `dateGranularities`). `query` cherche dans le nom de table **et des colonnes**; `scope` vaut `all|has|empty`. Un catalogue paginé est compatible avec la vue, mais le CSV complet demande `POST /v1/analytics/catalog/export`, payload `{"query":"","scope":"all","columnRoleOverrides":{}}`, réponse `text/csv`. Les overrides de mapping conservés dans le navigateur sont des annotations de présentation; ils ne modifient ni le schéma réel ni les permissions d'exploration.

Pour l'explorateur, `POST /v1/analytics/explorer/query` accepte en outre `dateField` (champ temporel autorisé par le catalogue), `dateGranularity` (`day|week|month`), et `metricOperations` (`count`, `sum`, `avg` sur métrique autorisée). La réponse renvoie `observationCount` par groupe, `measureObservationCount` pour une moyenne, `truncated` et `totalGroups`. La pagination doit être stable. `POST /v1/analytics/explorer/export` accepte le même JSON de requête sans `page` ni `pageSize` et retourne `text/csv` pour les groupes autorisés, sous les mêmes limites de confidentialité et de volume. La promesse actuelle « n'importe quelle table » est irréalisable en sécurité avec un explorateur d'agrégats limité : l'interface devra annoncer « tables et dimensions autorisées », tout en laissant **les 176 tables** visibles dans le dictionnaire si leur métadonnée est disponible.

## Correspondance avec les onglets

| Onglet | Route principale | Compléments |
|---|---|---|
| Accueil | `overview/query` | `meta` |
| Prévisions | `forecasts/series`, `forecasts/scenarios` | toutes les routes source des 20 onglets |
| Cap 2027 | `forecasts/outlook` | séries mensuelles de réservation, paiement, location, visites, PMS, iMatch, recherches et préférences |
| Réservations | `bookings/query` | `payments/query` |
| Parcours | `bookings/query` | `payments/query` pour les contrôles de rapprochement |
| Comportement | `bookings/behavior/query` | — |
| Visites | `visits/query` | `market/query` |
| Marché | `market/query` | `preferences/query` |
| Disponibilité | `availability/query` | — |
| Temporalité | `timing/query` | `bookings/query` |
| Préférences | `preferences/query` | `market/query` |
| Segmentation | `accounts/query` | `professionals/query`, `preferences/query` |
| Notifications | `notifications/query` | `reminders/query` |
| Inscription et vérification | `authentication/query` | `accounts/query` |
| Professionnels | `professionals/query` | — |
| Clients | `accounts/query` | `market/query` |
| Matching | `matching/query` | — |
| Messages | `messaging/query` | — |
| Paiements | `payments/query` | — |
| Retraits | `payouts/query` | — |
| Dictionnaire | `catalog` | `catalog/export` |
| Explorateur | `explorer/query` | `catalog`, export CSV de la même requête |

La carte de chaleur des **inscriptions** utilise `accounts/query` et la carte de chaleur des **réservations** utilise `bookings/behavior/query`. Les recommandations de chaque onglet sont dérivées de seuils documentés et des métriques renvoyées par sa route; si elles doivent être centralisées, ajouter ensuite `recommendations` avec `ruleId`, `priority`, `message`, `metric`, `observedValue`, `threshold`, `sampleSize` et `asOf` dans les réponses concernées. Ne pas créer des conseils à partir d'un échantillon insuffisant.

## Mise en œuvre et actualisation

1. **Contrat et sécurité.** Créer un module `analytics` NestJS dédié, DTO validés et services qui réutilisent les calculs existants quand la définition concorde. L'accès API doit être réservé à un compte de service ou à un rôle analytique. Le dashboard actuel n'impose plus de mot de passe; ne placer aucun JWT administrateur ni secret dans le navigateur. Utiliser des routes serveur Next.js comme relais, avec jeton conservé côté serveur, et ne renvoyer au client que des agrégats autorisés.
2. **Calcul.** Écrire une définition SQL/testable par métrique (source, date d'ancrage, statut, unité, dénominateur, traitement des suppressions). `COUNT(DISTINCT ...)` après jointures un-à-plusieurs. Vérifier que les statuts et enums des exemples sont remplacés par les valeurs exactes de l'API. Pour une périodicité proche du temps réel, servir les résultats depuis un cache Redis ou des tables d'agrégats actualisées par tâche; recalculer à la demande les petites plages si leur coût reste borné.
3. **Fraîcheur.** Cible initiale proposée : 1 minute pour réservations et paiements, 5 minutes pour les autres agrégats, 1 heure pour catalogue/qualité. Exposer la fraîcheur réelle dans `meta`; la page peut rafraîchir après retour au premier plan et périodiquement, sans WebSocket obligatoire. Les corrections d'anciennes lignes et les suppressions imposent un recalcul de fenêtre ou un suivi des événements, pas seulement un `created_at` supérieur au dernier passage.
4. **Migration de l'interface.** Remplacer les cinq fichiers JSON statiques par des appels par onglet, avec cache de requêtes, état de chargement et erreur locale. Brancher les filtres sur `meta`, transmettre l'intervalle choisi et supprimer les libellés de date d'export figés. Ne plus transférer les lignes des 176 tables au navigateur. Les exports CSV utilisent les mêmes filtres et définitions que les KPI affichés.
5. **Validation.** Comparer les agrégats API au dernier export sur **la même date d'arrêt**, les mêmes critères d'exclusion et le même fuseau; vérifier les totaux réservations, paiements, préférences, pro, notifications et la matrice 7 × 24 des inscriptions. Tester la cohérence `somme des statuts = total` quand les classes sont exclusives. Documenter explicitement les différences dues aux données créées depuis l'export.

### Points de vigilance métier

- Réservation `status_reservation`, facture `status_facture` et transaction `payments.payment_status` mesurent des étapes différentes. Les sommes financières restent séparées par collection et par succès confirmé.
- Les statuts courants ne reconstruisent pas un historique de transitions. Les cohortes du document sont des créations classées par **état actuel**.
- Le nombre de préférences par commune ou type de bien peut excéder le nombre total de préférences, car une personne peut sélectionner plusieurs cibles.
- Le rôle `users.role_id` reflète l'état actuel, pas nécessairement celui à l'inscription. La chaleur horaire exige de fixer et documenter le fuseau des `created_at` de MySQL.
- Une notification sans `read_at`, un OTP marqué `SENT` ou une relance marquée `sent` ne prouvent ni non-réception ni réception.
- Les nuits calendaires enregistrées sont une couverture partielle; ne pas calculer un taux d'occupation global sans calendrier exhaustif et réservations réconciliées.
- Les métriques de score pro et client portent sur les comptes scorés; afficher le nombre de comptes sans score quand on compare les populations.
