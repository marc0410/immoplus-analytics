"use client";

import Link from "next/link";
import { useEffect, useMemo, useRef, useState } from "react";
import { ArrowRight2, Chart2, InfoCircle, TickCircle } from "iconsax-react";
import raw from "@/public/outlook-2027.json";
import { format } from "@/lib/dashboard/format";
import { RecommendationPanel } from "./Recommendations";

type MonthValue = { month: string; count: number };
type ProjectedMonth = { month: string; point: number };
type OutlookCategory = {
  id: string;
  label: string;
  group: string;
  description: string;
  metric: string;
  source: string;
  detail: string;
  history: MonthValue[];
  observed2026: number;
  status: "backtested" | "limited" | "insufficient";
  reason: string | null;
  model: string | null;
  backtest: { folds: number; mae: number; naiveMae: number } | null;
  bridgeDec2026: number | null;
  forecast: ProjectedMonth[];
  annualTotal: number | null;
  annualHorizonValidated: boolean;
};

const data = raw as { year: number; sourceCutoff: string; lastMonthCoverage: number; method: string; categories: OutlookCategory[] };
const groups = ["Tous", "Séjour", "Immobilier", "iMatch", "Audience"];
const monthNames = ["Jan", "Fév", "Mar", "Avr", "Mai", "Juin", "Juil", "Aoû", "Sep", "Oct", "Nov", "Déc"];
const modelNames: Record<string, string> = { last: "Dernier mois", mean3: "Moyenne sur 3 mois", damped_trend: "Tendance amortie" };

function YearChart({ category, month }: { category: OutlookCategory; month: number }) {
  const scrollRef = useRef<HTMLDivElement>(null);
  const observed = category.history.filter((item) => item.month.startsWith("2026-")).map((item) => ({ index: Number(item.month.slice(5)) - 1, value: item.count }));
  const projected = category.forecast.map((item, index) => ({ index: index + 12, value: item.point }));
  const bridge = category.bridgeDec2026 == null ? [] : [{ index: 11, value: category.bridgeDec2026 }];
  const values = [...observed, ...bridge, ...projected].map((item) => item.value);
  const ceiling = Math.max(1, ...values) * 1.12;
  const width = 900, height = 310, left = 52, right = 864, top = 24, bottom = 242;
  const x = (index: number) => left + index / 23 * (right - left);
  const y = (value: number) => bottom - value / ceiling * (bottom - top);
  const path = (points: { index: number; value: number }[]) => points.map((item, index) => `${index ? "L" : "M"} ${x(item.index)} ${y(item.value)}`).join(" ");
  const futurePath = path([...observed.slice(-1), ...bridge, ...projected]);
  const selected = projected[month - 1];
  useEffect(() => {
    const container = scrollRef.current;
    if (!container || container.scrollWidth <= container.clientWidth) return;
    const index = category.annualTotal == null ? Math.max(0, observed.at(-1)?.index ?? 0) : 11 + month;
    const target = x(index) / width * container.scrollWidth - container.clientWidth * .45;
    container.scrollTo({ left: Math.max(0, target), behavior: "smooth" });
  }, [category.id, month]);
  return <div className="outlook-chart-scroll" ref={scrollRef}><svg className="outlook-chart" viewBox={`0 0 ${width} ${height}`} role="img" aria-label={`${category.metric} : historique 2026 et ${category.annualTotal == null ? "prévision indisponible" : "projection mensuelle 2027"}`}>
    <defs><clipPath id={`outlook-reveal-${category.id}`} clipPathUnits="userSpaceOnUse"><rect className="outlook-reveal" x={x(10)} y="0" width={right - x(10) + 6} height={height} /></clipPath></defs>
    <rect x={x(11.5)} y={top} width={right - x(11.5)} height={bottom - top} className="outlook-future-zone" />
    {[0, .5, 1].map((share) => <g key={share}><line x1={left} x2={right} y1={y(ceiling * share)} y2={y(ceiling * share)} className="outlook-gridline" /><text x="4" y={y(ceiling * share) + 4}>{format(Math.round(ceiling * share))}</text></g>)}
    <line x1={x(11.5)} x2={x(11.5)} y1={top} y2={bottom} className="outlook-year-line" />
    {selected && <line x1={x(selected.index)} x2={x(selected.index)} y1={top} y2={bottom} className="outlook-cursor" />}
    <path d={path(observed)} className="outlook-history" pathLength="1" />
    {projected.length > 0 && <g clipPath={`url(#outlook-reveal-${category.id})`}><path d={futurePath} className="outlook-future" />{projected.map((item) => <circle key={item.index} cx={x(item.index)} cy={y(item.value)} r={item.index === selected?.index ? 5 : 3} className={item.index === selected?.index ? "outlook-selected-dot" : "outlook-future-dot"}><title>{`${monthNames[item.index - 12]} 2027 : ${format(item.value)}`}</title></circle>)}</g>}
    {observed.map((item) => <circle key={item.index} cx={x(item.index)} cy={y(item.value)} r="2.5" className="outlook-history-dot"><title>{`${monthNames[item.index]} 2026 : ${format(item.value)}`}</title></circle>)}
    {[0, 3, 6, 9, 12, 15, 18, 21, 23].map((index) => <text key={index} x={x(index)} y="275" textAnchor={index === 0 ? "start" : index === 23 ? "end" : "middle"}>{monthNames[index % 12]} {index < 12 ? "26" : "27"}</text>)}
    <text x={x(5.5)} y="301" textAnchor="middle" className="outlook-axis-year">OBSERVÉ 2026</text><text x={x(17.5)} y="301" textAnchor="middle" className="outlook-axis-year">PROJECTION 2027</text>
  </svg></div>;
}

function MonthBars({ category, selected, onSelect }: { category: OutlookCategory; selected: number; onSelect: (month: number) => void }) {
  const projected = category.annualTotal != null;
  const values = projected ? category.forecast.map((item) => item.point) : Array.from({ length: 12 }, (_, index) => category.history.find((item) => item.month === `2026-${String(index + 1).padStart(2, "0")}`)?.count ?? 0);
  const max = Math.max(1, ...values);
  return <div className="outlook-bars" role="group" aria-label={projected ? "Choisir un mois de 2027" : "Historique mensuel 2026"}>{values.map((value, index) => projected ? <button key={index} type="button" className={`outlook-month${selected === index + 1 ? " active" : ""}`} onClick={() => onSelect(index + 1)} aria-pressed={selected === index + 1} title={`${monthNames[index]} 2027 : ${format(value)}`}><span className="outlook-month-value">{format(value)}</span><span className="outlook-month-track"><i style={{ height: `${Math.max(3, value / max * 100)}%` }} /></span><strong>{monthNames[index]}</strong></button> : <div key={index} className="outlook-month observed" title={`${monthNames[index]} 2026 : ${format(value)}`}><span className="outlook-month-value">{value ? format(value) : "—"}</span><span className="outlook-month-track"><i style={{ height: `${value ? Math.max(3, value / max * 100) : 0}%` }} /></span><strong>{monthNames[index]}</strong></div>)}</div>;
}

export function YearOutlook() {
  const [group, setGroup] = useState("Tous");
  const [selectedId, setSelectedId] = useState("short_stays");
  const [month, setMonth] = useState(1);
  const visible = useMemo(() => data.categories.filter((item) => group === "Tous" || item.group === group), [group]);
  const selected = data.categories.find((item) => item.id === selectedId) || data.categories[0];
  const forecastable = data.categories.filter((item) => item.annualTotal != null).length;
  const available = selected.annualTotal != null;
  const currentMonth = selected.forecast[month - 1];
  const shortStays = data.categories.find((item) => item.id === "short_stays")!;
  const rentals = data.categories.find((item) => item.id === "rental_supply")!;
  const hotels = data.categories.find((item) => item.id === "hotels")!;
  const matches = data.categories.find((item) => item.id === "imatch_matches")!;
  const searches = data.categories.find((item) => item.id === "stay_searches")!;
  const selectCategory = (id: string) => { setSelectedId(id); setMonth(1); };
  const selectGroup = (nextGroup: string) => {
    setGroup(nextGroup);
    const first = data.categories.find((item) => nextGroup === "Tous" || item.group === nextGroup);
    if (first) selectCategory(first.id);
  };
  return <div className="outlook-page">
    <section className="outlook-hero"><div><span className="eyebrow">CAP 2027 · 12 MOIS</span><h2>Lire l'année à venir, activité par activité.</h2><p>Trajectoires calculées à partir des volumes mensuels observés. Les chiffres de 2027 prolongent le modèle qui a le mieux résisté aux tests courts. Leur horizon annuel reste exploratoire.</p><Link href="/forecasts" className="outlook-hero-link">Voir les prévisions à 3 mois <ArrowRight2 size={16} color="currentColor" /></Link></div><div className="outlook-hero-stat"><span>Séries exploitables</span><strong>{forecastable}<small> / {data.categories.length}</small></strong><p>Les autres parcours restent visibles avec leurs données observées et les mesures manquantes.</p></div></section>

    <div className="outlook-summary"><div><span>Horizon affiché</span><strong>Jan–Déc 2027</strong><small>12 points mensuels par série exploitable</small></div><div><span>Validation disponible</span><strong>1 mois</strong><small>Tests glissants sur l'historique</small></div><div><span>Dernière observation</span><strong>Novembre 2026</strong><small>Mois partiel ({Math.round(data.lastMonthCoverage * 100)} % de sa durée), arrêté le 30 à 10:53 UTC</small></div></div>

    <section className="outlook-detail" aria-labelledby="outlook-detail-title"><div className="outlook-detail-head"><div><span className="eyebrow">{selected.group.toUpperCase()} · {available ? "TRAJECTOIRE EXPLORATOIRE" : "HISTORIQUE À COMPLÉTER"}</span><h3 id="outlook-detail-title">{selected.label}</h3><p>{selected.description} · {selected.source}</p></div><span className={`outlook-state ${available ? "ready" : "waiting"}`}>{available ? <TickCircle size={15} color="currentColor" /> : <InfoCircle size={15} color="currentColor" />}{available ? "Projection 2027" : "Prévision indisponible"}</span></div>
      <div className="outlook-main-grid"><div><YearChart category={selected} month={month} /><small className="outlook-scroll-hint">Faire glisser la courbe pour voir la fin de 2027.</small><div className="outlook-legend"><span><i /> Volume observé</span><span><i className="future" /> Projection du modèle</span><span><i className="zone" /> Année 2027</span></div></div><aside className="outlook-reading">{available ? <><span className="outlook-reading-label">TOTAL PROJETÉ EN 2027</span><strong>≈ {format(selected.annualTotal || 0)}</strong><small>{selected.metric.toLowerCase()} sur 12 mois</small><div className="outlook-reading-rule" /><div><span>{monthNames[month - 1]} 2027</span><b>{format(currentMonth?.point ?? 0)}</b></div><div><span>Modèle retenu</span><b>{modelNames[selected.model || ""] || selected.model}</b></div><div><span>Erreur testée à 1 mois</span><b>{format(selected.backtest?.mae ?? 0)} / mois</b></div><p>{selected.backtest?.folds} tests passés. Aucune fourchette chiffrée n'est validée pour l'ensemble de 2027.</p></> : <><span className="outlook-reading-label">OBSERVÉ JAN–NOV 2026</span><strong>{format(selected.observed2026)}</strong><small>{selected.metric.toLowerCase()} jusqu'à l'export</small><div className="outlook-reading-rule" /><p>{selected.reason}</p><p>{selected.detail}</p></>}</aside></div>
      <div className="outlook-monthly-head"><div><h4>{available ? "Profil mensuel projeté · 2027" : "Volumes mensuels observés · 2026"}</h4><p>{available ? "Sélectionnez un mois pour lire sa valeur sur la courbe." : "Les mois sans activité enregistrée apparaissent sans barre."}</p></div><span>{available ? "Projection, pas objectif commercial" : `${selected.history.length} mois d'historique`}</span></div><MonthBars category={selected} selected={month} onSelect={setMonth} /><p className="outlook-detail-note">{selected.detail} {available && "Le total annuel additionne les 12 valeurs du modèle; il n'est pas validé par un test rétrospectif à 12 mois. Aucune saisonnalité n'est estimée avec cet historique."}</p>
    </section>

    <section className="outlook-catalog" aria-labelledby="outlook-catalog-title"><div className="outlook-catalog-heading"><div><span className="eyebrow">PANORAMA PRODUIT</span><h3 id="outlook-catalog-title">Choisir un parcours à examiner</h3><p>Séjours, location, hôtels, iMatch et audience sont comptés séparément.</p></div><div className="outlook-filters" role="group" aria-label="Filtrer les parcours">{groups.map((item) => <button key={item} type="button" className={group === item ? "active" : ""} onClick={() => selectGroup(item)} aria-pressed={group === item}>{item}</button>)}</div></div><div className="outlook-category-grid">{visible.map((item) => <button key={item.id} type="button" className={`outlook-category${selected.id === item.id ? " active" : ""}`} onClick={() => selectCategory(item.id)} aria-pressed={selected.id === item.id}><span className="outlook-category-top"><span>{item.group}</span>{item.annualTotal == null ? <InfoCircle size={17} color="currentColor" /> : <Chart2 size={17} color="currentColor" />}</span><strong>{item.label}</strong><small>{item.metric}</small><span className="outlook-category-values"><span><em>Jan–Nov 2026</em><b>{format(item.observed2026)}</b></span><span><em>2027 projeté</em><b>{item.annualTotal == null ? "—" : `≈ ${format(item.annualTotal)}`}</b></span></span><span className={`outlook-category-foot ${item.annualTotal == null ? "waiting" : ""}`}>{item.annualTotal == null ? "Historique insuffisant" : "Voir les 12 mois"}<ArrowRight2 size={15} color="currentColor" /></span></button>)}</div></section>

    <RecommendationPanel scope="Pistes fondées sur l'export du 30 novembre 2026; mesurer leur effet avant de les intégrer aux prévisions." items={[
      { title: "Suivre les demandes de courts séjours chaque mois", evidence: `Le modèle prolonge ${format(shortStays.forecast[0]?.point ?? 0)} demandes mensuelles, soit environ ${format(shortStays.annualTotal ?? 0)} sur 2027; l'erreur passée à un mois est de ${format(shortStays.backtest?.mae ?? 0)} demandes.`, action: "Comparer chaque mois réel à la projection et examiner séparément la disponibilité et les paiements avant d'augmenter l'acquisition." },
      { title: "Diagnostiquer l'offre de location", evidence: `${format(rentals.observed2026)} annonces de location mensuelle ont été créées de janvier à novembre 2026; le modèle retenu prolonge ${format(rentals.forecast[0]?.point ?? 0)} créations mensuelles.`, action: "Ventiler les créations par ville, type de bien et statut de publication pour identifier où renforcer l'offre." },
      { title: "Instrumenter les nouveaux parcours", evidence: `L'export compte ${format(hotels.observed2026)} réservations PMS, ${format(matches.observed2026)} correspondances d'alertes et ${format(searches.observed2026)} recherches inversées; leurs séries restent trop courtes.`, action: "Suivre les réservations hôtelières, correspondances iMatch et recherches générales avec une date et un statut cohérents avant de prévoir 2027." },
    ]} />

    <section className="outlook-method"><div><span className="eyebrow">LECTURE DES PRÉVISIONS</span><h3>Ce que les chiffres permettent de décider</h3><p>Les courbes repèrent un rythme d'activité à surveiller. Elles n'attribuent aucun effet à la communication, au recrutement, aux prix ou à une amélioration de l'application. Ces décisions demandent des tests mesurés.</p></div><div><h4>Pour les parcours encore non prévisibles</h4><p>Hôtels : collecter chaque réservation et nuit vendue pendant plusieurs mois. iMatch : suivre l'alerte, la proposition, la correspondance et la conversion avec leurs dates. Trouver un séjour : enregistrer les recherches générales; l'export actuel ne contient que des recherches inversées.</p></div></section>
  </div>;
}
