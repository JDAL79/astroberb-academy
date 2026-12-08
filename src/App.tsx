import React, { useState, useEffect, useCallback } from 'react';

const SUPPORT_EMAIL = 'contact@astroberb.com';
const VERIFY_CODE_ENDPOINT = '/api/verify-code';

// Chemins des fichiers multimédias dans public/
const WELCOME_VIDEO_URL = '/welcome.mp4';
const PROMO_LOGO_VIDEO_URL = '/promo-logo.mp4';
const PROMO_MODULES_VIDEO_URL = '/promo-modules.mp4';
const LOGO_URL = '/logo.jpg';
const FOUNDER_MEADE_PHOTO_URL = '/founder-meade.jpg';
const FOUNDER_CELESTRON_PHOTO_URL = '/founder-celestron.jpg';

type CalculatorType = 'sampling' | 'torque' | 'exposure' | 'focus' | 'compare' | 'npf' | 'none';

interface Slide {
  title: string;
  subtitle: string;
  bullets: string[];
  proTip: string;
}

interface LessonSection {
  heading: string;
  body: string;
  highlight?: string;
}

interface QuizQuestion {
  question: string;
  options: string[];
  correct: number;
  explanation: string;
}

interface DownloadDoc {
  id: string;
  name: string;
  title: string;
  sections: { title: string; content: string[] }[];
}

interface GlossaryItem {
  termFr: string;
  termEn: string;
  defFr: string;
  defEn: string;
  moduleRef: number;
}

interface AstroHourForecast {
  time: string;
  cloudCover: number;
  cloudLow: number;
  cloudMid: number;
  cloudHigh: number;
  tempC: number;
  humidity: number;
  dewPointC: number;
  windKmh: number;
  seeingArcsec: number;
}

interface AstroWeatherData {
  placeName: string;
  lat: number;
  lon: number;
  sunsetStr: string;
  astroDuskStr: string;
  astroDawnStr: string;
  sunriseStr: string;
  moonIlluminationPct: number;
  moonPhaseLabelFr: string;
  moonPhaseLabelEn: string;
  currentClarityScore: number;
  currentClarityLabelFr: string;
  currentClarityLabelEn: string;
  currentSeeingArcsec: number;
  seeingVerdictFr: string;
  seeingVerdictEn: string;
  dewAlertFr: string;
  dewAlertEn: string;
  windAlertFr: string;
  windAlertEn: string;
  hours: AstroHourForecast[];
}

interface VisibleTargetItem {
  id: string;
  nameFr: string;
  nameEn: string;
  catalog: string;
  typeFr: string;
  typeEn: string;
  raHours: number;
  declinationDeg: number;
  bestMonths: number[];
  filterTipFr: string;
  filterTipEn: string;
}

interface ComputedVisibleTarget extends VisibleTargetItem {
  maxAltitudeDeg: number;
  currentAltitudeDeg: number;
  statusLabelFr: string;
  statusLabelEn: string;
  bestSlotFr: string;
  bestSlotEn: string;
  visibilityScore: number;
}

const escapeHtml = (str: string): string =>
  str
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');

const clampNumber = (raw: number, min: number, max: number, fallback: number): number => {
  if (Number.isNaN(raw) || !Number.isFinite(raw)) return fallback;
  return Math.max(min, Math.min(max, raw));
};

function estimateSeeingArcsec(
  windKmh: number,
  cloudHigh: number,
  cloudMid: number,
  humidity: number
): number {
  const windPenalty = Math.max(0, (windKmh - 10) * 0.045);
  const highCloudPenalty = (cloudHigh / 100) * 0.65;
  const midCloudPenalty = (cloudMid / 100) * 0.45;
  const humidityPenalty = humidity > 85 ? ((humidity - 85) / 15) * 0.35 : 0;
  const raw = 1.65 + windPenalty + highCloudPenalty + midCloudPenalty + humidityPenalty;
  return Number(clampNumber(raw, 1.1, 5.5, 2.4).toFixed(1));
}

const RAD = Math.PI / 180;
const DEG = 180 / Math.PI;

function getJulianDate(date: Date): number {
  return date.getTime() / 86400000 - 0.5 + 2440587.5;
}

function getSunDeclinationAndEqTime(jd: number): { decl: number; eqTimeMin: number } {
  const n = jd - 2451545.0;
  const g = ((357.529 + 0.98560028 * n) % 360) * RAD;
  const q = ((280.459 + 0.98564736 * n) % 360) * RAD;
  const L =
    (q + (1.915 * Math.sin(g) + 0.020 * Math.sin(2 * g)) * RAD) % (2 * Math.PI);
  const e = (23.439 - 0.00000036 * n) * RAD;
  const decl = Math.asin(Math.sin(e) * Math.sin(L));
  let ra = Math.atan2(Math.cos(e) * Math.sin(L), Math.cos(L));
  if (ra < 0) ra += 2 * Math.PI;
  let eqDeg = (q - ra) * DEG;
  while (eqDeg > 180) eqDeg -= 360;
  while (eqDeg < -180) eqDeg += 360;
  return { decl, eqTimeMin: eqDeg * 4 };
}

function formatLocalTimeFromMinutes(
  utcMinutes: number,
  offsetMinutes: number,
  locale: 'fr-FR' | 'en-US'
): string {
  let localMin = (utcMinutes + offsetMinutes) % 1440;
  if (localMin < 0) localMin += 1440;
  const hh = Math.floor(localMin / 60) % 24;
  const mm = Math.floor(localMin % 60);
  const d = new Date();
  d.setHours(hh, mm, 0, 0);
  return d.toLocaleTimeString(locale, { hour: '2-digit', minute: '2-digit' });
}

function computeSunEvents(lat: number, lon: number, date: Date, locale: 'fr-FR' | 'en-US') {
  const startOfDayUtc = Date.UTC(
    date.getFullYear(),
    date.getMonth(),
    date.getDate(),
    12,
    0,
    0
  );
  const jdNoon = getJulianDate(new Date(startOfDayUtc));
  const { decl, eqTimeMin } = getSunDeclinationAndEqTime(jdNoon);
  const latRad = lat * RAD;
  const solarNoonUtcMin = 720 - lon * 4 - eqTimeMin;
  const tzOffsetMin = -date.getTimezoneOffset();

  const angleForZenith = (zenithDeg: number): number | null => {
    const cosH =
      (Math.cos(zenithDeg * RAD) - Math.sin(latRad) * Math.sin(decl)) /
      (Math.cos(latRad) * Math.cos(decl));
    if (cosH < -1 || cosH > 1) return null;
    return Math.acos(cosH) * DEG * 4;
  };

  const haSunset = angleForZenith(90.833);
  const haAstro = angleForZenith(108.0);

  return {
    sunsetStr:
      haSunset !== null
        ? formatLocalTimeFromMinutes(solarNoonUtcMin + haSunset, tzOffsetMin, locale)
        : '—',
    sunriseStr:
      haSunset !== null
        ? formatLocalTimeFromMinutes(solarNoonUtcMin - haSunset, tzOffsetMin, locale)
        : '—',
    astroDuskStr:
      haAstro !== null
        ? formatLocalTimeFromMinutes(solarNoonUtcMin + haAstro, tzOffsetMin, locale)
        : '—',
    astroDawnStr:
      haAstro !== null
        ? formatLocalTimeFromMinutes(solarNoonUtcMin - haAstro, tzOffsetMin, locale)
        : '—',
  };
}

function computeMoonInfo(date: Date): {
  illuminationPct: number;
  labelFr: string;
  labelEn: string;
} {
  const synodicMonth = 29.53058867;
  const knownNewMoonMs = Date.UTC(2024, 0, 11, 11, 57, 0);
  const daysSince = (date.getTime() - knownNewMoonMs) / 86400000;
  let phase = (daysSince % synodicMonth) / synodicMonth;
  if (phase < 0) phase += 1;

  const illuminationPct = Math.round(
    ((1 - Math.cos(phase * 2 * Math.PI)) / 2) * 100
  );

  let labelFr = 'Croissant';
  let labelEn = 'Crescent';
  if (phase < 0.04 || phase >= 0.96) {
    labelFr = 'Nouvelle Lune (Ciel idéal)';
    labelEn = 'New Moon (Darkest skies)';
  } else if (phase < 0.22) {
    labelFr = 'Premier Croissant';
    labelEn = 'Waxing Crescent';
  } else if (phase < 0.28) {
    labelFr = 'Premier Quartier';
    labelEn = 'First Quarter';
  } else if (phase < 0.47) {
    labelFr = 'Gibbeuse Croissante';
    labelEn = 'Waxing Gibbous';
  } else if (phase < 0.53) {
    labelFr = 'Pleine Lune (Privilégier SHO / Dual-Band)';
    labelEn = 'Full Moon (Favor SHO / Dual-Band)';
  } else if (phase < 0.72) {
    labelFr = 'Gibbeuse Décroissante';
    labelEn = 'Waning Gibbous';
  } else if (phase < 0.78) {
    labelFr = 'Dernier Quartier';
    labelEn = 'Third Quarter';
  } else {
    labelFr = 'Dernier Croissant';
    labelEn = 'Waning Crescent';
  }

  return { illuminationPct, labelFr, labelEn };
}

function computeTargetAltitudeAtDate(
  raHours: number,
  declinationDeg: number,
  latDeg: number,
  lonDeg: number,
  date: Date
): number {
  const jd = getJulianDate(date);
  const d = jd - 2451545.0;
  let gmstHours = (18.697374558 + 24.06570982441908 * d) % 24;
  if (gmstHours < 0) gmstHours += 24;

  let lstHours = (gmstHours + lonDeg / 15) % 24;
  if (lstHours < 0) lstHours += 24;

  let haDeg = (lstHours - raHours) * 15;
  while (haDeg > 180) haDeg -= 360;
  while (haDeg < -180) haDeg += 360;

  const latRad = latDeg * RAD;
  const decRad = declinationDeg * RAD;
  const haRad = haDeg * RAD;

  const sinAlt =
    Math.sin(latRad) * Math.sin(decRad) +
    Math.cos(latRad) * Math.cos(decRad) * Math.cos(haRad);

  return Number((Math.asin(clampNumber(sinAlt, -1, 1, 0)) * DEG).toFixed(1));
}

function evaluateVisibleTargets(
  targets: VisibleTargetItem[],
  latDeg: number,
  lonDeg: number,
  now: Date
): ComputedVisibleTarget[] {
  const month = now.getMonth() + 1;
  const sampleOffsetsHours = [0, 2, 4, 6, 8];

  return targets
    .map((item) => {
      const currentAlt = computeTargetAltitudeAtDate(
        item.raHours,
        item.declinationDeg,
        latDeg,
        lonDeg,
        now
      );

      let maxAlt = currentAlt;
      let bestOffset = 0;

      for (const offset of sampleOffsetsHours) {
        const sampleDate = new Date(now.getTime() + offset * 3600 * 1000);
        const alt = computeTargetAltitudeAtDate(
          item.raHours,
          item.declinationDeg,
          latDeg,
          lonDeg,
          sampleDate
        );
        if (alt > maxAlt) {
          maxAlt = alt;
          bestOffset = offset;
        }
      }

      const isGoodMonth = item.bestMonths.includes(month);
      const isAboveHorizonNow = currentAlt >= 15;
      const reachesGoodHeightTonight = maxAlt >= 25;

      let bestSlotFr = 'Soirée / début de nuit';
      let bestSlotEn = 'Early evening';
      if (bestOffset >= 5) {
        bestSlotFr = 'Fin de nuit / avant l’aube';
        bestSlotEn = 'Late night / pre-dawn';
      } else if (bestOffset >= 2) {
        bestSlotFr = 'Milieu de nuit';
        bestSlotEn = 'Mid-night';
      }

      let statusLabelFr = 'Hauteur limitée à cette latitude';
      let statusLabelEn = 'Low elevation at this latitude';
      if (maxAlt < 12) {
        statusLabelFr = 'Trop bas ou invisible à cette latitude';
        statusLabelEn = 'Too low or below horizon here';
      } else if (isAboveHorizonNow && isGoodMonth) {
        statusLabelFr = `Visible maintenant (${currentAlt > 0 ? `${currentAlt}°` : 'horizon'}) • Pic ${maxAlt}°`;
        statusLabelEn = `Visible now (${currentAlt > 0 ? `${currentAlt}°` : 'horizon'}) • Peak ${maxAlt}°`;
      } else if (reachesGoodHeightTonight) {
        statusLabelFr = `${bestSlotFr} • Culmine à ${maxAlt}°`;
        statusLabelEn = `${bestSlotEn} • Peaks at ${maxAlt}°`;
      }

      const visibilityScore =
        (isGoodMonth ? 30 : 0) +
        (isAboveHorizonNow ? 40 : 0) +
        Math.max(0, Math.min(30, maxAlt));

      return {
        ...item,
        maxAltitudeDeg: maxAlt,
        currentAltitudeDeg: currentAlt,
        statusLabelFr,
        statusLabelEn,
        bestSlotFr,
        bestSlotEn,
        visibilityScore,
      };
    })
    .filter((t) => t.maxAltitudeDeg >= 15)
    .sort((a, b) => b.visibilityScore - a.visibilityScore)
    .slice(0, 6);
}

const SEASONAL_ASTRO_TARGETS: VisibleTargetItem[] = [
  {
    id: 'm42',
    nameFr: 'Nébuleuse d’Orion',
    nameEn: 'Orion Nebula',
    catalog: 'M42 / NGC 1976',
    typeFr: 'Nébuleuse en émission & réflexion',
    typeEn: 'Emission & reflection nebula',
    raHours: 5.588,
    declinationDeg: -5.39,
    bestMonths: [10, 11, 12, 1, 2, 3],
    filterTipFr: 'Grand champ ou focale courte/moyenne ; poses courtes pour protéger le cœur.',
    filterTipEn: 'Widefield to medium focal length; short subs protect the bright core.',
  },
  {
    id: 'm45',
    nameFr: 'Les Pléiades',
    nameEn: 'Pleiades Cluster',
    catalog: 'M45',
    typeFr: 'Amas ouvert & nébulosité bleue',
    typeEn: 'Open cluster & reflection nebulosity',
    raHours: 3.79,
    declinationDeg: 24.12,
    bestMonths: [9, 10, 11, 12, 1, 2],
    filterTipFr: 'Bande large (UV/IR Cut) sous ciel sombre pour les nébulosités de réflexion.',
    filterTipEn: 'Broadband (UV/IR Cut) under dark skies for reflection wisps.',
  },
  {
    id: 'm31',
    nameFr: 'Galaxie d’Andromède',
    nameEn: 'Andromeda Galaxy',
    catalog: 'M31',
    typeFr: 'Galaxie spirale',
    typeEn: 'Spiral galaxy',
    raHours: 0.712,
    declinationDeg: 41.27,
    bestMonths: [8, 9, 10, 11, 12, 1],
    filterTipFr: 'Focale 250–600 mm ; étirement GHS progressif pour les bandes de poussière.',
    filterTipEn: '250–600mm focal length; gentle GHS stretch brings out dust lanes.',
  },
  {
    id: 'ngc2237',
    nameFr: 'Nébuleuse de la Rosette',
    nameEn: 'Rosette Nebula',
    catalog: 'NGC 2237',
    typeFr: 'Nébuleuse en émission (Hα / OIII)',
    typeEn: 'Emission nebula (Hα / OIII)',
    raHours: 6.533,
    declinationDeg: 5.05,
    bestMonths: [11, 12, 1, 2, 3],
    filterTipFr: 'Excellente cible Dual-Band ou SHO même avec présence lunaire.',
    filterTipEn: 'Great Dual-Band or SHO target even when the Moon is up.',
  },
  {
    id: 'ic434',
    nameFr: 'Nébuleuse de la Tête de Cheval & Flamme',
    nameEn: 'Horsehead & Flame Nebulae',
    catalog: 'IC 434 / NGC 2024',
    typeFr: 'Nébuleuse sombre & émission',
    typeEn: 'Dark & emission nebula',
    raHours: 5.683,
    declinationDeg: -2.46,
    bestMonths: [11, 12, 1, 2],
    filterTipFr: 'Dual-Band ou bande large avec bon signal sur Alnitak maîtrisé.',
    filterTipEn: 'Dual-band or broadband with Alnitak glare well controlled.',
  },
  {
    id: 'ic1805',
    nameFr: 'Nébuleuse du Cœur & de l’Âme',
    nameEn: 'Heart & Soul Nebulae',
    catalog: 'IC 1805 / IC 1848',
    typeFr: 'Nébuleuses en émission',
    typeEn: 'Emission nebulae',
    raHours: 2.545,
    declinationDeg: 61.45,
    bestMonths: [9, 10, 11, 12, 1],
    filterTipFr: 'Idéal en Dual-Band ou SHO sur plusieurs heures d’intégration.',
    filterTipEn: 'Ideal for Dual-Band or SHO multi-hour sessions.',
  },
  {
    id: 'm65',
    nameFr: 'Triplet du Lion',
    nameEn: 'Leo Triplet',
    catalog: 'M65 / M66 / NGC 3628',
    typeFr: 'Groupe de galaxies',
    typeEn: 'Galaxy group',
    raHours: 11.315,
    declinationDeg: 13.1,
    bestMonths: [2, 3, 4, 5],
    filterTipFr: 'Focale moyenne à longue (500–1200 mm) et ciel bien dégagé.',
    filterTipEn: 'Medium to long focal length (500–1200mm) under clear skies.',
  },
  {
    id: 'ngc7000',
    nameFr: 'Nébuleuse Amérique du Nord',
    nameEn: 'North America Nebula',
    catalog: 'NGC 7000',
    typeFr: 'Nébuleuse en émission',
    typeEn: 'Emission nebula',
    raHours: 20.98,
    declinationDeg: 44.33,
    bestMonths: [6, 7, 8, 9, 10],
    filterTipFr: 'Superbe au grand champ ou en Dual-Band / SHO.',
    filterTipEn: 'Great at wide focal lengths or in Dual-Band / SHO.',
  },
];

const GLOSSARY_TERMS: GlossaryItem[] = [
  {
    termFr: 'Backfocus',
    termEn: 'Backfocus',
    defFr: "Distance mécanique exacte (généralement 55,0 mm) entre la bague arrière de votre correcteur/réducteur et la surface du capteur CMOS.",
    defEn: "The exact mechanical distance (typically 55.0mm) between the rear shoulder of your flattener/reducer and the CMOS sensor plane.",
    moduleRef: 1,
  },
  {
    termFr: 'Tilt',
    termEn: 'Sensor Tilt',
    defFr: "Défaut d'alignement mécanique où le plan du capteur n'est pas parfaitement orthogonal à l'axe optique, créant des coins flous.",
    defEn: "Mechanical misalignment where the sensor plane is not perfectly orthogonal to the optical axis, causing blurry corners.",
    moduleRef: 1,
  },
  {
    termFr: 'Échantillonnage',
    termEn: 'Pixel Scale',
    defFr: "Portion de ciel en secondes d'arc capturée par un pixel unique de votre caméra (exprimé en ''/px). Doit être adapté au seeing.",
    defEn: "The portion of the sky in arcseconds captured by a single camera pixel (''/px). Must match atmospheric seeing.",
    moduleRef: 1,
  },
  {
    termFr: 'Monture Harmonique',
    termEn: 'Harmonic Mount',
    defFr: "Monture équatoriale légère à réducteurs Strainwave offrant un couple élevé sans nécessiter de contrepoids lourds.",
    defEn: "Lightweight equatorial mount using strainwave gear reducers providing high torque without heavy counterweights.",
    moduleRef: 2,
  },
  {
    termFr: 'Plate Solving',
    termEn: 'Plate Solving',
    defFr: "Technique astrométrique où le logiciel analyse une photo du ciel pour identifier instantanément les coordonnées de pointage exactes.",
    defEn: "Astrometric technique where software analyzes a sky photo to instantly identify exact pointing coordinates.",
    moduleRef: 3,
  },
  {
    termFr: 'Dithering',
    termEn: 'Dithering',
    defFr: "Décalage aléatoire de quelques pixels entre les poses pour éliminer le bruit de trame (Walking Noise) à l'empilement.",
    defEn: "Random shifting of a few pixels between exposures to eliminate fixed-pattern walking noise during stacking.",
    moduleRef: 3,
  },
  {
    termFr: 'Gain HCG',
    termEn: 'HCG Gain',
    defFr: "Seuil de conversion à haut gain sur les capteurs CMOS Sony (ex: Gain 100) qui fait chuter drastiquement le bruit de lecture.",
    defEn: "High Conversion Gain threshold on Sony CMOS sensors (e.g. Gain 100) that drastically reduces read noise.",
    moduleRef: 4,
  },
  {
    termFr: 'Filtre Dual-Band',
    termEn: 'Dual-Band Filter',
    defFr: "Filtre interférentiel à bande étroite (ex: 3nm ou 7nm) ne laissant passer que les raies Ha et OIII pour imager en ville.",
    defEn: "Narrowband interference filter passing only Ha and OIII emission lines for city imaging with color cameras.",
    moduleRef: 4,
  },
  {
    termFr: 'CFZ (Zone Critique de Focus)',
    termEn: 'CFZ (Critical Focus Zone)',
    defFr: "Plage microscopique de mise au point où l'optique reste parfaitement diffraction-limitée.",
    defEn: "The microscopic focus range where optics remain diffraction-limited.",
    moduleRef: 5,
  },
  {
    termFr: 'HFR (Half Flux Radius)',
    termEn: 'HFR (Half Flux Radius)',
    defFr: "Rayon contenant 50 % de l'énergie lumineuse d'une étoile. Indicateur universel de la qualité de focalisation.",
    defEn: "Radius containing 50% of a star's light energy. Universal indicator of focus quality.",
    moduleRef: 5,
  },
  {
    termFr: 'GHS (Generalized Hyperbolic Stretch)',
    termEn: 'GHS Stretch',
    defFr: "Outil d'étirement d'histogramme non-linéaire permettant de révéler les extensions faibles tout en protégeant les cœurs brillants.",
    defEn: "Non-linear histogram stretch tool designed to reveal faint extensions while protecting bright cores.",
    moduleRef: 6,
  },
  {
    termFr: 'SPCC',
    termEn: 'SPCC Calibration',
    defFr: "Étalonnage colorimétrique spectrophotométrique basé sur le catalogue Gaia pour restituer les vraies teintes des astres.",
    defEn: "Spectrophotometric color calibration using the Gaia star catalog to render true astronomical colors.",
    moduleRef: 6,
  },
  {
    termFr: 'Règle NPF',
    termEn: 'NPF Rule',
    defFr: "Formule moderne calculant le temps de pose maximal sans filé d'étoiles sur trépied fixe en tenant compte du capteur et de l'optique.",
    defEn: "Modern formula calculating maximum untracked exposure time on a static tripod based on sensor and optics.",
    moduleRef: 7,
  },
];

const FREE_SAMPLE_PDF: Record<'fr' | 'en', DownloadDoc> = {
  fr: {
    id: 'free-sample-guide-fr',
    name: 'Échantillon Gratuit : Guide Rapide de Démarrage Sans Prise de Tête (PDF)',
    title: 'Échantillon Gratuit Astroberb : Bien Démarrer en Astrophotographie',
    sections: [
      {
        title: '1. La Méthode en 3 Temps',
        content: [
          'Avant la nuit : choisir une focale adaptée à vos cibles, vérifier le tirage/backfocus et préparer votre liste de câbles.',
          'Pendant la nuit : mise en station soignée, mise au point nette et poses régulières avec dithering.',
          'Après la nuit : calibration propre, retrait des gradients et étirement progressif sans écrêter le fond de ciel.',
        ],
      },
      {
        title: '2. Les 5 Pièges les Plus Fréquents à Éviter',
        content: [
          'Vouloir tout régler dans l’urgence une fois la nuit tombée.',
          'Oublier la buée sur l’optique ou la tension des câbles autour de la monture.',
          'Négliger les Flats ou forcer la saturation sur un fond de ciel bruité.',
        ],
      },
    ],
  },
  en: {
    id: 'free-sample-guide-en',
    name: 'Free Sample: Hassle-Free Beginner Quickstart Guide (PDF)',
    title: 'Astroberb Free Sample: Getting Started in Astrophotography',
    sections: [
      {
        title: '1. The 3-Stage Routine',
        content: [
          'Before the night: match focal length to targets, check spacing/backfocus, and organize cables.',
          'During the night: solid polar alignment, sharp focus, and consistent exposures with dithering.',
          'After the night: clean calibration, gradient removal, and gentle stretching without clipping background.',
        ],
      },
      {
        title: '2. Five Common Pitfalls to Avoid',
        content: [
          'Trying to figure out settings in the dark under time pressure.',
          'Overlooking dew prevention or cable snagging during slews.',
          'Skipping Flats or over-stretching noisy sky backgrounds.',
        ],
      },
    ],
  },
};

export default function App() {
  const [lang, setLang] = useState<'fr' | 'en'>(() => {
    try {
      const saved = localStorage.getItem('astroberb_lang');
      return saved === 'en' ? 'en' : 'fr';
    } catch {
      return 'fr';
    }
  });

  const [nightVision, setNightVision] = useState<boolean>(false);
  const [fieldMode, setFieldMode] = useState<boolean>(false);
  const [vipCode, setVipCode] = useState('');
  const [activeAccessCode, setActiveAccessCode] = useState<string | null>(() => {
    try {
      return localStorage.getItem('astroberb_access_code');
    } catch {
      return null;
    }
  });
  const [isVerifyingCode, setIsVerifyingCode] = useState<boolean>(false);
  const [studentName, setStudentName] = useState<string>('');
  const [unlockedModules, setUnlockedModules] = useState<number[]>([]);
  const [completedModules, setCompletedModules] = useState<number[]>([]);
  const [quizScores, setQuizScores] = useState<Record<number, { score: number; total: number }>>({});
  const [vipStatus, setVipStatus] = useState<'success' | 'error' | 'unavailable' | null>(null);
  const [activeTab, setActiveTab] = useState<'home' | 'vip' | 'pack' | 'success' | 'module-detail' | 'glossary'>('home');
  const [glossarySearch, setGlossarySearch] = useState<string>('');
  const [selectedModuleId, setSelectedModuleId] = useState<number | null>(null);
  const [isPreviewMode, setIsPreviewMode] = useState<boolean>(false);
  const [justPurchasedModule, setJustPurchasedModule] = useState<boolean>(false);
  const [legalModal, setLegalModal] = useState<'terms' | 'privacy' | null>(null);
  const [currentSlideIndex, setCurrentSlideIndex] = useState<number>(0);
  const [openFaqIndex, setOpenFaqIndex] = useState<number | null>(null);
  const [copiedCode, setCopiedCode] = useState<string | null>(null);
  const [popupBlockedMsg, setPopupBlockedMsg] = useState<string | null>(null);

  const [gpsLatInput, setGpsLatInput] = useState<string>('47.6800');
  const [gpsLonInput, setGpsLonInput] = useState<string>('-68.8800');
  const [gpsPlaceInput, setGpsPlaceInput] = useState<string>('Témiscouata-sur-le-Lac');
  const [weatherData, setWeatherData] = useState<AstroWeatherData | null>(null);
  const [weatherLoading, setWeatherLoading] = useState<boolean>(false);
  const [weatherError, setWeatherError] = useState<string | null>(null);

  const [calcFocal, setCalcFocal] = useState<number>(500);
  const [calcPixel, setCalcPixel] = useState<number>(3.76);
  const [calcPayloadKg, setCalcPayloadKg] = useState<number>(9.5);
  const [calcTubeRadiusCm, setCalcTubeRadiusCm] = useState<number>(14);
  const [calcBortle, setCalcBortle] = useState<number>(5);
  const [calcFilterBand, setCalcFilterBand] = useState<'broadband' | 'dualband' | 'sho'>('dualband');
  const [calcFokusFD, setCalcFokusFD] = useState<number>(4.8);
  const [calcMicronStep, setCalcMicronStep] = useState<number>(2.5);
  const [compareSlider, setCompareSlider] = useState<number>(65);
  const [npfFocal, setNpfFocal] = useState<number>(24);
  const [npfAperture, setNpfAperture] = useState<number>(2.0);
  const [npfPixel, setNpfPixel] = useState<number>(3.76);

  const [selectedAnswers, setSelectedAnswers] = useState<Record<number, number>>({});
  const [quizSubmitted, setQuizSubmitted] = useState<boolean>(false);

  useEffect(() => {
    const staticNode = document.getElementById('astroberb-static-content');
    if (staticNode) {
      staticNode.remove();
    }
  }, []);

  const fetchAstroWeather = useCallback(
    async (latVal: number, lonVal: number, labelPlace: string) => {
      const safeLat = clampNumber(latVal, -90, 90, 47.68);
      const safeLon = clampNumber(lonVal, -180, 180, -68.88);
      setWeatherLoading(true);
      setWeatherError(null);

      try {
        const url = `https://api.open-meteo.com/v1/forecast?latitude=${safeLat.toFixed(
          4
        )}&longitude=${safeLon.toFixed(
          4
        )}&hourly=cloud_cover,cloud_cover_low,cloud_cover_mid,cloud_cover_high,temperature_2m,relative_humidity_2m,dew_point_2m,wind_speed_10m&timezone=auto&forecast_days=2`;

        const res = await fetch(url);
        if (!res.ok) {
          throw new Error('Weather API error');
        }
        const json = await res.json();
        const hourly = json?.hourly;
        const times: string[] = Array.isArray(hourly?.time) ? hourly.time : [];

        const now = new Date();
        const nowHourPrefix = now.toISOString().slice(0, 13);
        let startIdx = times.findIndex((tStr) => tStr.slice(0, 13) >= nowHourPrefix);
        if (startIdx < 0) startIdx = 0;

        const nextHours: AstroHourForecast[] = [];
        for (let i = startIdx; i < Math.min(times.length, startIdx + 18); i++) {
          const timePart = times[i].slice(11, 16);
          const cloudLow = Math.round(Number(hourly.cloud_cover_low?.[i] ?? 0));
          const cloudMid = Math.round(Number(hourly.cloud_cover_mid?.[i] ?? 0));
          const cloudHigh = Math.round(Number(hourly.cloud_cover_high?.[i] ?? 0));
          const humidity = Math.round(Number(hourly.relative_humidity_2m?.[i] ?? 0));
          const windKmh = Math.round(Number(hourly.wind_speed_10m?.[i] ?? 0));
          nextHours.push({
            time: timePart,
            cloudCover: Math.round(Number(hourly.cloud_cover?.[i] ?? 0)),
            cloudLow,
            cloudMid,
            cloudHigh,
            tempC: Number(Number(hourly.temperature_2m?.[i] ?? 0).toFixed(1)),
            humidity,
            dewPointC: Number(Number(hourly.dew_point_2m?.[i] ?? 0).toFixed(1)),
            windKmh,
            seeingArcsec: estimateSeeingArcsec(windKmh, cloudHigh, cloudMid, humidity),
          });
        }

        const nightHours = nextHours.filter((h) => {
          const hourNum = parseInt(h.time.slice(0, 2), 10);
          return !Number.isNaN(hourNum) && (hourNum >= 19 || hourNum <= 5);
        });
        const displayHours = (nightHours.length >= 4 ? nightHours : nextHours).slice(0, 6);

        const first = displayHours[0] ??
          nextHours[0] ?? {
            time: '--:--',
            cloudCover: 0,
            cloudLow: 0,
            cloudMid: 0,
            cloudHigh: 0,
            tempC: 0,
            humidity: 50,
            dewPointC: -5,
            windKmh: 0,
            seeingArcsec: 2.2,
          };

        const clarityScore = Math.max(0, Math.min(100, 100 - first.cloudCover));
        let clarityFr = 'Ciel dégagé';
        let clarityEn = 'Clear sky';
        if (first.cloudCover > 70) {
          clarityFr = 'Ciel couvert';
          clarityEn = 'Overcast';
        } else if (first.cloudCover > 30) {
          clarityFr = 'Éclaircies / passages nuageux';
          clarityEn = 'Partly cloudy';
        }

        const seeingVal = first.seeingArcsec;
        let seeingVerdictFr = `Seeing estimé moyen (${seeingVal}'') : bon pour grand champ & poses courtes.`;
        let seeingVerdictEn = `Estimated average seeing (${seeingVal}'') : good for widefield & short subs.`;
        if (seeingVal < 1.8) {
          seeingVerdictFr = `Seeing estimé fin (${seeingVal}'') : idéal pour détails stellaires & galaxies.`;
          seeingVerdictEn = `Estimated fine seeing (${seeingVal}'') : great for star sharpness & galaxies.`;
        } else if (seeingVal > 3.0) {
          seeingVerdictFr = `Seeing estimé agité (${seeingVal}'') : privilégiez échantillonnage > 1.5''/px.`;
          seeingVerdictEn = `Estimated turbulent seeing (${seeingVal}'') : favor pixel scale > 1.5''/px.`;
        }

        const dewSpread = first.tempC - first.dewPointC;
        const dewAlertFr =
          dewSpread <= 2.5
            ? `Risque de buée élevé (écart T° / rosée : ${dewSpread.toFixed(1)} °C) — ruban chauffant recommandé.`
            : `Risque de buée modéré à faible (écart T° / rosée : ${dewSpread.toFixed(1)} °C).`;
        const dewAlertEn =
          dewSpread <= 2.5
            ? `High dew risk (temp/dew spread: ${dewSpread.toFixed(1)} °C) — dew heater advised.`
            : `Low to moderate dew risk (temp/dew spread: ${dewSpread.toFixed(1)} °C).`;

        const maxNightWind = displayHours.reduce(
          (maxVal, h) => Math.max(maxVal, h.windKmh),
          first.windKmh
        );
        const windAlertFr =
          maxNightWind >= 25
            ? `Vent soutenu jusqu'à ${maxNightWind} km/h : abri coupe-vent, lestage central et focale courte recommandés.`
            : `Vent calme à modéré (max ${maxNightWind} km/h) : conditions stables pour le suivi.`;
        const windAlertEn =
          maxNightWind >= 25
            ? `Gusty/breezy winds up to ${maxNightWind} km/h: use a wind break, center ballast, and shorter focal lengths.`
            : `Calm to moderate wind (up to ${maxNightWind} km/h): steady conditions for guiding.`;

        const locale: 'fr-FR' | 'en-US' = lang === 'fr' ? 'fr-FR' : 'en-US';
        const sunEvents = computeSunEvents(safeLat, safeLon, now, locale);
        const moonInfo = computeMoonInfo(now);

        setWeatherData({
          placeName: labelPlace.trim() || `${safeLat.toFixed(2)}, ${safeLon.toFixed(2)}`,
          lat: safeLat,
          lon: safeLon,
          sunsetStr: sunEvents.sunsetStr,
          astroDuskStr: sunEvents.astroDuskStr,
          astroDawnStr: sunEvents.astroDawnStr,
          sunriseStr: sunEvents.sunriseStr,
          moonIlluminationPct: moonInfo.illuminationPct,
          moonPhaseLabelFr: moonInfo.labelFr,
          moonPhaseLabelEn: moonInfo.labelEn,
          currentClarityScore: clarityScore,
          currentClarityLabelFr: clarityFr,
          currentClarityLabelEn: clarityEn,
          currentSeeingArcsec: seeingVal,
          seeingVerdictFr,
          seeingVerdictEn,
          dewAlertFr,
          dewAlertEn,
          windAlertFr,
          windAlertEn,
          hours: displayHours,
        });
      } catch {
        setWeatherError(
          lang === 'fr'
            ? 'Impossible de récupérer les prévisions météo pour ces coordonnées.'
            : 'Unable to fetch weather forecast for these coordinates.'
        );
      } finally {
        setWeatherLoading(false);
      }
    },
    [lang]
  );

  useEffect(() => {
    fetchAstroWeather(47.68, -68.88, 'Témiscouata-sur-le-Lac');
  }, [fetchAstroWeather]);

  const handleLocateDeviceGps = () => {
    setWeatherError(null);
    if (!navigator.geolocation) {
      setWeatherError(
        lang === 'fr'
          ? 'La géolocalisation GPS n’est pas disponible sur ce navigateur.'
          : 'Geolocation is not supported by this browser.'
      );
      return;
    }
    setWeatherLoading(true);
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        const latStr = pos.coords.latitude.toFixed(4);
        const lonStr = pos.coords.longitude.toFixed(4);
        const customLabel =
          lang === 'fr' ? `Position GPS (${latStr}, ${lonStr})` : `GPS Location (${latStr}, ${lonStr})`;
        setGpsLatInput(latStr);
        setGpsLonInput(lonStr);
        setGpsPlaceInput(customLabel);
        fetchAstroWeather(pos.coords.latitude, pos.coords.longitude, customLabel);
      },
      () => {
        setWeatherLoading(false);
        setWeatherError(
          lang === 'fr'
            ? 'Accès GPS refusé ou indisponible. Vous pouvez saisir vos coordonnées manuellement.'
            : 'GPS permission denied or unavailable. Enter coordinates manually.'
        );
      },
      { enableHighAccuracy: true, timeout: 10000 }
    );
  };

  const handleSearchPlaceByName = async (e: React.FormEvent) => {
    e.preventDefault();
    const query = gpsPlaceInput.trim();
    if (!query) {
      const latNum = parseFloat(gpsLatInput);
      const lonNum = parseFloat(gpsLonInput);
      fetchAstroWeather(latNum, lonNum, `${latNum.toFixed(2)}, ${lonNum.toFixed(2)}`);
      return;
    }

    setWeatherLoading(true);
    setWeatherError(null);
    try {
      const geoUrl = `https://geocoding-api.open-meteo.com/v1/search?name=${encodeURIComponent(
        query
      )}&count=1&language=${lang}&format=json`;
      const res = await fetch(geoUrl);
      if (!res.ok) throw new Error('Geocoding failed');
      const data = await res.json();
      const firstResult = Array.isArray(data?.results) ? data.results[0] : null;
      if (firstResult && typeof firstResult.latitude === 'number' && typeof firstResult.longitude === 'number') {
        const latStr = Number(firstResult.latitude).toFixed(4);
        const lonStr = Number(firstResult.longitude).toFixed(4);
        const resolvedName = firstResult.admin1
          ? `${firstResult.name} (${firstResult.admin1})`
          : firstResult.name;
        setGpsLatInput(latStr);
        setGpsLonInput(lonStr);
        setGpsPlaceInput(resolvedName);
        await fetchAstroWeather(firstResult.latitude, firstResult.longitude, resolvedName);
      } else {
        const latNum = parseFloat(gpsLatInput);
        const lonNum = parseFloat(gpsLonInput);
        await fetchAstroWeather(latNum, lonNum, query);
      }
    } catch {
      setWeatherLoading(false);
      setWeatherError(
        lang === 'fr'
          ? 'Recherche de lieu indisponible. Vérifiez les coordonnées GPS.'
          : 'Location lookup unavailable. Check GPS coordinates.'
      );
    }
  };

  const handleJumpToWeatherFromFieldMode = () => {
    setFieldMode(false);
    setActiveTab('home');
    setTimeout(() => {
      const el = document.getElementById('meteo-astro-gps');
      if (el) {
        el.scrollIntoView({ behavior: 'smooth' });
      }
    }, 80);
  };

  const handleToggleLang = (nextLang: 'fr' | 'en') => {
    setLang(nextLang);
    setCurrentSlideIndex(0);
    setSelectedAnswers({});
    setQuizSubmitted(false);
  };

  useEffect(() => {
    try {
      localStorage.setItem('astroberb_lang', lang);
    } catch {
      // Ignorer
    }
  }, [lang]);

  useEffect(() => {
    if (!legalModal) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setLegalModal(null);
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [legalModal]);

  useEffect(() => {
    let currentUnlocked: number[] = [];
    let currentCompleted: number[] = [];
    try {
      const saved = localStorage.getItem('astroberb_unlocked');
      if (saved) {
        const parsed = JSON.parse(saved);
        if (Array.isArray(parsed)) {
          currentUnlocked = parsed
            .map(Number)
            .filter((n) => Number.isInteger(n) && n >= 1 && n <= 7);
        }
      }
      const savedComp = localStorage.getItem('astroberb_completed');
      if (savedComp) {
        const parsedComp = JSON.parse(savedComp);
        if (Array.isArray(parsedComp)) {
          currentCompleted = parsedComp
            .map(Number)
            .filter((n) => Number.isInteger(n) && n >= 1 && n <= 7);
        }
      }
      const savedScores = localStorage.getItem('astroberb_quiz_scores');
      if (savedScores) {
        const parsedScores = JSON.parse(savedScores);
        if (parsedScores && typeof parsedScores === 'object') {
          setQuizScores(parsedScores);
        }
      }
      const savedName = localStorage.getItem('astroberb_student_name');
      if (savedName) setStudentName(savedName);
    } catch (e) {
      console.error('Erreur de lecture locale', e);
    }

    const params = new URLSearchParams(window.location.search);
    if (params.has('unlock') || params.has('success')) {
      window.history.replaceState({}, document.title, window.location.pathname);
    }

    setUnlockedModules(Array.from(new Set(currentUnlocked)));
    setCompletedModules(Array.from(new Set(currentCompleted)));
  }, []);

  const saveUnlockedModules = (newModules: number[]) => {
    const cleanArray = Array.from(
      new Set(
        newModules
          .map(Number)
          .filter((n) => Number.isInteger(n) && n >= 1 && n <= 7)
      )
    );
    setUnlockedModules(cleanArray);
    try {
      localStorage.setItem('astroberb_unlocked', JSON.stringify(cleanArray));
    } catch {
      // Ignorer
    }
  };

  const toggleCompleteModule = (id: number) => {
    const updated = completedModules.includes(id)
      ? completedModules.filter((m) => m !== id)
      : [...completedModules, id];
    setCompletedModules(updated);
    try {
      localStorage.setItem('astroberb_completed', JSON.stringify(updated));
    } catch {
      // Ignorer
    }
  };

  const handleSaveStudentName = (val: string) => {
    setStudentName(val);
    try {
      localStorage.setItem('astroberb_student_name', val);
    } catch {
      // Ignorer
    }
  };

  const handleCopyCode = (code: string) => {
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard
        .writeText(code)
        .then(() => {
          setCopiedCode(code);
          setTimeout(() => setCopiedCode(null), 2500);
        })
        .catch(() => {
          // Ignorer
        });
    }
  };

  const AstroberbLogo = ({ className = 'w-10 h-10' }: { className?: string }) => (
    <div
      className={`relative rounded-2xl overflow-hidden shadow-xl border-2 border-cyan-200 bg-black transition-transform duration-300 group-hover:scale-105 shrink-0 flex items-center justify-center ${className}`}
    >
      <img
        src={LOGO_URL}
        alt=""
        aria-hidden="true"
        className={`w-full h-full object-contain ${
          nightVision ? 'sepia hue-rotate-[-50deg] saturate-200 brightness-50' : ''
        }`}
      />
    </div>
  );

  const openPrintableWindow = (htmlContent: string, windowFeatures: string) => {
    setPopupBlockedMsg(null);
    const win = window.open('', '_blank', windowFeatures);
    if (!win) {
      setPopupBlockedMsg(
        lang === 'fr'
          ? "Votre navigateur a bloqué l'ouverture de la fenêtre. Autorisez les pop-ups pour imprimer ou enregistrer en PDF."
          : 'Your browser blocked the pop-up window. Please allow pop-ups to print or save as PDF.'
      );
      return;
    }
    win.document.open();
    win.document.write(htmlContent);
    win.document.close();
  };

  const generateCertificate = () => {
    const rawName =
      studentName.trim() ||
      (lang === 'fr' ? "Élève d'Élite Astroberb" : 'Astroberb Elite Student');
    const safeName = escapeHtml(rawName);
    const safeEmail = escapeHtml(SUPPORT_EMAIL);
    const formattedDate = escapeHtml(
      new Date().toLocaleDateString(lang === 'fr' ? 'fr-FR' : 'en-US')
    );

    const htmlContent = [
      '<!DOCTYPE html>',
      `<html lang="${lang}">`,
      '<head>',
      '<meta charset="UTF-8">',
      '<title>Certificat de Maîtrise - Astroberb Academy</title>',
      '<style>',
      '@page { size: A4 landscape; margin: 12mm; }',
      "body { font-family: 'Segoe UI', Roboto, sans-serif; background: #030712; color: #f8fafc; padding: 30px; text-align: center; border: 8px solid #06b6d4; box-sizing: border-box; }",
      '.container { border: 2px solid #6366f1; padding: 40px; background: #0f172a; border-radius: 12px; }',
      'h1 { font-size: 36px; color: #38bdf8; margin-bottom: 5px; text-transform: uppercase; letter-spacing: 2px; }',
      '.sub { font-size: 14px; color: #94a3b8; text-transform: uppercase; letter-spacing: 4px; margin-bottom: 25px; }',
      '.name { font-size: 34px; font-weight: 900; color: #ffffff; border-bottom: 2px solid #06b6d4; display: inline-block; padding: 0 20px 8px 20px; margin: 20px 0; }',
      'p { font-size: 16px; color: #cbd5e1; max-width: 720px; margin: 0 auto 30px auto; line-height: 1.6; }',
      '.footer { display: flex; justify-content: space-between; align-items: center; margin-top: 35px; border-top: 1px solid #334155; padding-top: 20px; font-size: 12px; color: #94a3b8; }',
      '.signature { font-family: cursive, sans-serif; font-size: 24px; color: #38bdf8; }',
      '.no-print { background: #06b6d4; color: #0f172a; padding: 12px 24px; border-radius: 8px; margin-bottom: 20px; border: none; font-weight: 900; cursor: pointer; font-size: 14px; }',
      '@media print { .no-print { display: none; } }',
      '</style>',
      '</head>',
      '<body>',
      `<button class="no-print" onclick="window.print()">🖨️ ${
        lang === 'fr'
          ? 'Imprimer ou Enregistrer le Certificat en PDF'
          : 'Print or Save Certificate as PDF'
      }</button>`,
      '<div class="container">',
      '<div style="font-size: 42px; margin-bottom: 10px;">🪐</div>',
      '<h1>Astroberb Academy</h1>',
      `<div class="sub">${
        lang === 'fr'
          ? 'Certificat Officiel de Maîtrise en Astrophotographie'
          : 'Official Certificate of Mastery in Astrophotography'
      }</div>`,
      `<p>${
        lang === 'fr'
          ? "Ce diplôme certifie que l'astrophotographe ci-dessous a complété avec succès le cursus technique de notre collectif, incluant le calcul optique d'échantillonnage, la maîtrise des montures harmoniques, l'automatisation astrométrique nocturne et le traitement astrophysique."
          : 'This diploma certifies that the astrophotographer named below has successfully mastered our collective curriculum, including optical sampling physics, strainwave harmonic mount tracking, automated astrometric sequencing, and astrophysical image processing.'
      }</p>`,
      `<div class="name">${safeName}</div>`,
      '<div class="footer">',
      `<div>${lang === 'fr' ? 'Délivré le' : 'Issued on'} : ${formattedDate}</div>`,
      `<div>Modules validés : ${completedModules.length} / 7 • Support : ${safeEmail}</div>`,
      `<div><span class="signature">L'Équipe Astroberb</span><br/>${
        lang === 'fr'
          ? 'Le Collectif d’Astronomes Amateurs'
          : 'The Amateur Astronomers Collective'
      }</div>`,
      '</div>',
      '</div>',
      '</body>',
      '</html>',
    ].join('\n');

    openPrintableWindow(htmlContent, 'width=1050,height=750');
  };

  const generateAndDownloadPDF = (doc: DownloadDoc, moduleTitle: string) => {
    const safeDocName = escapeHtml(doc.name);
    const safeTitle = escapeHtml(doc.title);
    const safeModuleTitle = escapeHtml(moduleTitle);
    const safeEmail = escapeHtml(SUPPORT_EMAIL);

    const sectionsHtml = doc.sections
      .map(
        (sec) =>
          `<div class="section"><h2>${escapeHtml(sec.title)}</h2><ul>${sec.content
            .map((item) => `<li>${escapeHtml(item)}</li>`)
            .join('')}</ul></div>`
      )
      .join('');

    const htmlContent = [
      '<!DOCTYPE html>',
      `<html lang="${lang}">`,
      '<head>',
      '<meta charset="UTF-8">',
      `<title>${safeDocName} - Astroberb Academy</title>`,
      '<style>',
      '@page { size: A4; margin: 16mm; }',
      "body { font-family: 'Segoe UI', Roboto, sans-serif; color: #0f172a; line-height: 1.55; padding: 15px; background: white; }",
      '.header { border-bottom: 3px solid #6366f1; padding-bottom: 12mm; margin-bottom: 20px; display: flex; justify-content: space-between; align-items: center; }',
      '.brand { font-size: 22px; font-weight: 900; color: #312e81; }',
      '.sub { font-size: 11px; color: #64748b; text-transform: uppercase; font-weight: bold; }',
      'h1 { font-size: 22px; color: #0f172a; margin-bottom: 8px; margin-top: 0; }',
      '.mod-tag { display: inline-block; background: #e0e7ff; color: #3730a3; padding: 4px 10px; border-radius: 6px; font-size: 11px; font-weight: bold; margin-bottom: 14px; }',
      '.section { background: #f8fafc; border: 1px solid #e2e8f0; border-left: 4px solid #06b6d4; border-radius: 8px; padding: 12px 16px; margin-bottom: 14px; page-break-inside: avoid; }',
      '.section h2 { font-size: 15px; color: #1e293b; margin-top: 0; margin-bottom: 8px; }',
      'ul { margin: 0; padding-left: 18px; }',
      'li { margin-bottom: 6px; font-size: 13px; color: #334155; }',
      '.footer { margin-top: 30px; border-top: 1px solid #cbd5e1; padding-top: 10px; font-size: 11px; color: #64748b; text-align: center; }',
      '.no-print { background: #0f172a; color: white; padding: 12px 20px; border-radius: 8px; margin-bottom: 20px; display: flex; justify-content: space-between; align-items: center; }',
      '.btn-print { background: #06b6d4; color: #0f172a; border: none; padding: 8px 16px; border-radius: 6px; font-weight: bold; cursor: pointer; }',
      '@media print { .no-print { display: none; } }',
      '</style>',
      '</head>',
      '<body>',
      '<div class="no-print">',
      `<span>📄 <strong>${
        lang === 'fr' ? 'Document technique prêt' : 'Technical sheet ready'
      }</strong> — ${
        lang === 'fr'
          ? 'Cliquez pour enregistrer en PDF ou imprimer.'
          : 'Click to save as PDF or print.'
      }</span>`,
      `<button class="btn-print" onclick="window.print()">🖨️ ${
        lang === 'fr' ? 'Enregistrer en PDF' : 'Save as PDF'
      }</button>`,
      '</div>',
      '<div class="header">',
      '<div>',
      '<div class="brand">🪐 ASTROBERB ACADEMY</div>',
      `<div class="sub">${
        lang === 'fr'
          ? 'Documentation Technique & Abaques Terrain'
          : 'Official Field Technical Documentation'
      }</div>`,
      '</div>',
      '<div style="text-align: right; font-size: 12px; color: #475569;">Édition 2026</div>',
      '</div>',
      `<div class="mod-tag">${safeModuleTitle}</div>`,
      `<h1>${safeTitle}</h1>`,
      sectionsHtml,
      `<div class="footer">© ${new Date().getFullYear()} Astroberb Academy — Support : ${safeEmail}</div>`,
      '<script>setTimeout(function() { window.print(); }, 400);</script>',
      '</body>',
      '</html>',
    ].join('\n');

    openPrintableWindow(htmlContent, 'width=900,height=800');
  };

  const t = {
    fr: {
      skipToMain: 'Aller au contenu principal',
      title: 'Astroberb Academy',
      subtitle:
        "Astroberb Academy — Le Collectif d'Astronomes Amateurs en Astronomie & Astrophotographie",
      heroDesc:
        "Bienvenue sur Astroberb Academy ! Nous sommes un groupe de passionnés d'astronomie réunis pour partager nos astuces de terrain : informations générales et spécifiques, formules optiques, montures équatoriales et harmoniques (Juwei-17, UMi-17S, AM5), automatisation N.I.N.A./ASIAIR et traitement PixInsight & Siril.",
      founderBadge: '👤 Le Fondateur d’Astroberb Academy',
      founderTitle: 'Mon parcours sous les étoiles',
      founderStory:
        "Me voici à mes débuts avec mes premiers télescopes : c'est avec le Celestron 130 mm que ma grande aventure astronomique a commencé sur le terrain, et voici mon deuxième achat, un Meade 150 mm. Maintenant, je possède un Askar SQA85 sur monture Proxisky UMi-17S, une caméra 2600MC de ZWO avec EAF ZWO, le tout géré avec un ASIAIR ZWO. Je souhaite que notre site web puisse vous être d'une grande utilité, autant avant, pendant et après vos séances en astronomie, et qu'avec lui vous puissiez progresser, peu importe votre niveau, dans cette merveilleuse passion qu'est l'astronomie. Merci et bon ciel !",
      founderPhoto1Caption: 'Avec mon Meade 150 mm sur le terrain',
      founderPhoto2Caption: 'Mon Celestron AstroMaster 130 mm de mes débuts',
      simplePathTitle: '✨ Votre Parcours Sans Prise de Tête en 3 Étapes',
      simpleStep1Title: '1. Choisir & régler sans se tromper',
      simpleStep1Desc:
        'Comprenez votre matériel, vérifiez le tirage/backfocus et évitez les erreurs fréquentes dès le départ.',
      simpleStep2Title: '2. Laisser la nuit tourner sereinement',
      simpleStep2Desc:
        'Mise en station, mise au point, guidage et séquences claires pour profiter de vos soirées.',
      simpleStep3Title: '3. Révéler vos photos proprement',
      simpleStep3Desc:
        'Un fil conducteur clair du prétraitement jusqu’à l’étirement, sans brûler les étoiles ni noircir le ciel.',
      freeSampleBtn: '📄 Télécharger la Fiche PDF Gratuite de Démarrage',
      reassuranceTitle: 'Comment se passe votre accès après l’achat ?',
      reassurance1: '1. Paiement sécurisé via Stripe ou PayPal',
      reassurance2: '2. Accès immédiat + code multi-appareils',
      reassurance3: '3. Accès à vie + 21 fiches PDF imprimables',
      benefitsTitle: 'Ce que vous saurez faire après les cours',
      benefit1Title: 'Maîtriser son matériel',
      benefit1Desc:
        'Fini les prises de tête avec le backfocus, le tilt ou le choix des filtres. Vous assemblez un train optique rigide et parfaitement réglé.',
      benefit2Title: 'Automatiser ses nuits',
      benefit2Desc:
        "Programmez des sessions de A à Z (Plate solving, autofocus EAF, meridian flip, guidage PHD2) pour dormir l'esprit tranquille.",
      benefit3Title: 'Sublimer ses images',
      benefit3Desc:
        'Obtenez des galaxies et des nébuleuses dignes des plus grands observatoires grâce à GraXpert, SPCC et l’étirement GHS.',
      videoSectionBadge: '🎬 Présentation de notre Collectif',
      videoSectionTitle: 'Bienvenue dans notre Observatoire Virtuel !',
      videoSectionSub:
        'Installez-vous confortablement avec un café chaud : nous vous montrons comment nous préparons nos nuits d’observation de A à Z.',
      modulesVideoBadge: '🚀 Visite Guidée des Modules',
      modulesVideoTitle: 'Ce que nous partageons avec vous dans nos Masterclasses',
      modulesVideoSub:
        'Découvrez en images comment nos outils et nos modules vous simplifient la vie sous les étoiles.',
      originStoryTitle: '🔭 L’idée originale de notre collectif',
      originStoryText:
        "L'idée originale du site formateur Astroberb est de rassembler tous nos trucs, astuces et connaissances en un seul endroit, accessibles en tout temps, surtout durant les séances d'astronomie. De rendre plus agréable l'approfondissement de vos connaissances en astronomie et astrophoto, et tout ça, dans la simplicité !",
      phase1Badge: '1. AVANT LA NUIT',
      phase1Desc: 'Calcul d’échantillonnage, backfocus 55 mm & équilibrage harmonique.',
      phase2Badge: '2. PENDANT LA NUIT',
      phase2Desc: 'Mise en station polaire, séquenceur N.I.N.A./ASIAIR, EAF & guidage PHD2.',
      phase3Badge: '3. APRÈS LA NUIT',
      phase3Desc: 'Calibration DOF, GraXpert AI, SPCC & étirement GHS (Siril / PixInsight).',
      trustBadge: '⭐ Noté 4.9/5 par notre communauté de passionnés',
      catalog: 'Catalogue des Cours',
      vipSection: 'Accès Membre / Code',
      glossaryNav: 'Lexique Astro',
      exitFieldMode: '✕ Quitter le Mode Nomade',
      fieldWeatherBtn: '🛰️ Météo & GPS',
      unlockBtn: 'Activer mon code',
      verifyingBtn: 'Vérification en cours...',
      buyStripe: 'Carte bancaire',
      buyPayPal: 'PayPal',
      buyPackFull: '🔥 Obtenir le Pack Intégral (49.99$ CAD)',
      packBtnShort: '⚡ Pack Intégral (49.99$)',
      freePreviewBtn: '👁️ Essayer la Démo Gratuite (Simulateur + Chapitre 1)',
      previewBannerTitle: '👁️ MODE APERÇU GRATUIT — Module 1',
      previewBannerDesc:
        'Testez notre simulateur d’échantillonnage et le Chapitre 1 ! Profitez du Pack Intégral pour tout débloquer.',
      accessGranted: 'Code validé avec succès ! Cliquez sur vos formations débloquées :',
      invalidCode:
        "Code d'accès invalide. Vérifiez votre courriel ou contactez le support.",
      serviceUnavailable:
        "Le service de vérification des codes est temporairement indisponible. Réessayez dans un instant ou contactez le support.",
      accessCourse: '🚀 ACCÉDER À LA MASTERCLASS',
      lockedBadge: '🔒 Module verrouillé',
      backToCatalog: '← Retour au catalogue des formations',
      paymentConfirmedModule:
        '🎉 Accès débloqué ! Votre code actif sur cet appareil : ',
      copyBtn: '📋 Copier le code',
      copiedBtn: '✅ Code copié !',
      progressLabel: 'Progression de votre cursus :',
      interactiveModule: 'Studio Pédagogique & Masterclass',
      studioHeader: 'Diaporama Interactif & Astuces de notre Collectif',
      fullCourseTitle: 'Cours Théorique Approfondi & Retours de Terrain',
      tutorialSteps: 'Protocole Opérationnel & Checklist Personnelle',
      resourcesPdf: 'Fiches Techniques PDF (3 Fiches A4 Imprimables par Module)',
      pdfBadge: 'PDF Officiel A4 Imprimable',
      generatePdfBtn: 'Générer & Télécharger le PDF',
      successBadge: 'Paiement Validé avec Succès',
      successTitle: 'Bienvenue dans la famille Astroberb Academy !',
      successDesc:
        'Votre accès intégral est débloqué. Profitez dès maintenant de nos 7 modules, 6 simulateurs, 21 fiches PDF et du certificat.',
      backupCodeNotice:
        "Votre code d'accès actif est enregistré sur cet appareil :",
      packTitle: '⚡ OFFRE DU COLLECTIF : Le Pack Intégral 7-en-1',
      packDesc:
        "Rejoignez notre communauté en obtenant un accès immédiat, illimité et à vie à l'ensemble de nos 7 masterclasses, nos 6 simulateurs et nos 21 fiches PDF A4 imprimables.",
      payCardStripe: '💳 Payer par Carte Sécurisée (Stripe)',
      payWithPaypal: '🅿️ Payer instantanément avec PayPal',
      vipDesc:
        'Entrez votre code personnel reçu après votre achat pour débloquer instantanément vos formations sur cet appareil :',
      multiDeviceNote:
        'Votre code d’accès débloque vos cours sur n’importe quel appareil ; la progression et les notes de quiz sont enregistrées localement dans le navigateur de chaque appareil.',
      vipPlaceholder: 'Entrez votre code d’accès personnel',
      viewUnlocked: 'Voir mes modules déverrouillés ➔',
      taxNotice:
        '🔒 Paiement 100% sécurisé via Stripe & PayPal — Accès immédiat et illimité à vie.',
      footerRights: 'Tous droits réservés.',
      termsLink: 'Conditions Générales de Vente (CGV)',
      privacyLink: 'Politique de Confidentialité',
      shareFacebook: 'Partager sur Facebook',
      contactSupport: 'Contacter le support Astroberb',
      closeBtn: 'Fermer',
      prevSlide: '◀ Chapitre précédent',
      nextSlide: 'Chapitre suivant ▶',
      proTipLabel: "💡 L'astuce de notre équipe :",
      quickAccessTitle: '⚡ Accès direct à vos formations déverrouillées :',
      weatherSectionTitle: '🛰️ Météo Astro, Seeing Estimé, Nuit Astronomique & Cibles (GPS)',
      weatherSectionSub:
        'Entrez un lieu ou utilisez votre position GPS pour consulter la fenêtre de nuit noire (-18°), le seeing estimé, l’ennuagement par couche, le vent, la buée et les astres adaptés à votre position et à l’heure.',
      weatherUseGpsBtn: '📍 Ma position GPS',
      weatherPlaceLabel: 'Lieu ou ville :',
      weatherLatLabel: 'Latitude :',
      weatherLonLabel: 'Longitude :',
      weatherUpdateBtn: 'Actualiser le ciel',
      weatherSunsetLabel: 'Coucher du Soleil',
      weatherAstroDuskLabel: 'Nuit astro (-18°)',
      weatherAstroDawnLabel: 'Aube astro (-18°)',
      weatherSunriseLabel: 'Lever du Soleil',
      weatherMoonLabel: 'Lune',
      weatherClarityLabel: 'Clarté & Seeing est.',
      weatherHourlyTitle: 'Créneaux nocturnes (Nuages total / bas / hauts, Seeing est., T°, buée & vent)',
      weatherTargetsTitle: 'Astres du ciel profond adaptés à votre position et à la nuit',
      calcTitle: "🧮 Simulateur Optique : Calculateur d'Échantillonnage & Seeing",
      calcFocalLabel: 'Focale effective du télescope (mm) :',
      calcPixelLabel: 'Taille des pixels de la caméra (µm) :',
      calcResult: 'Votre Échantillonnage : ',
      calcVerdictGreat:
        "✨ Optimal (0.8'' à 2.0''/px) ! Vos pixels sont parfaitement accordés au seeing moyen (2'' à 3'') pour maximiser la finesse sans perdre en signal.",
      calcVerdictOver:
        "⚠️ Sur-échantillonnage (< 0.8''/px) : Vous grossissez la turbulence atmosphérique. Nécessite un ciel exceptionnel ou le Binning 2x2.",
      calcVerdictUnder:
        "⚠️ Sous-échantillonnage (> 2.0''/px) : Grand champ idéal pour les vastes nébuleuses (privilégiez le Drizzle au traitement).",
      calcTorqueTitle:
        '⚖️ Simulateur Mécanique : Couple Harmonique & Contrepoids (Juwei-17 / UMi-17S / AM5)',
      calcPayloadLabel: 'Poids total équipé du tube optique (kg) :',
      calcRadiusLabel: "Déport du centre de gravité par rapport à l'axe AD (cm) :",
      calcTorqueResult: 'Couple exercé sur le réducteur harmonique : ',
      calcTorqueHigh:
        '⚠️ Couple élevé : Ajoutez un contrepoids de 3 à 5 kg sur la barre pour soulager le réducteur et stabiliser le trépied.',
      calcTorqueOk:
        '✨ Charge nominale parfaite : Aucun contrepoids requis sur Juwei-17 / UMi-17S / AM5 (lestez uniquement le trépied).',
      calcFocusTitle: '🔬 Simulateur EAF : Zone Critique de Mise au Point (CFZ)',
      calcFocusFDLabel: "Rapport d'ouverture du tube (f/D) :",
      calcFocusStepLabel: 'Déplacement EAF par pas (µm/pas) :',
      calcFocusResult: 'Tolérance de mise au point (CFZ) : ',
      calcFocusAdvice: 'Pas recommandés (Step Size) pour la courbe en V : ',
      calcExpTitle:
        '⏱️ Simulateur CMOS : Temps de Pose Unitaire Optimal (Swamp Factor)',
      calcBortleLabel: 'Qualité de votre ciel (Échelle de Bortle 1 à 9) :',
      calcFilterLabel: 'Type de filtre utilisé :',
      filterBroadband: 'UV/IR Cut — Large Bande (Galaxies / Amas)',
      filterDualband: 'Dual-Band 7nm (Ha/OIII Couleur)',
      filterSho: 'Bande Étroite 3nm (SHO Monochrome)',
      calcExpResult: 'Temps de pose unitaire recommandé (à f/5, Gain 100) : ',
      calcExpAdvice:
        '✨ Ce temps de pose submerge le bruit de lecture (Gain 100) sans saturer le cœur des étoiles.',
      calcCompareTitle:
        '🎨 Comparateur Interactif : Brute Linéaire vs Traitement Final (GraXpert + SPCC + GHS)',
      calcNpfTitle:
        '📸 Simulateur Grand Champ : Calculateur de la Règle NPF (Trépied Statique)',
      calcNpfFocalLabel: "Focale de l'objectif photo (mm) :",
      calcNpfApertureLabel: 'Ouverture du diaphragme (f/) :',
      calcNpfResult: "Temps de pose max sans filé d'étoiles : ",
      quizTitle: '📝 Quiz de Validation des Connaissances',
      quizBestScore: 'Meilleur score enregistré : ',
      quizSubmit: 'Valider mes réponses',
      quizScore: 'Votre Score : ',
      quizRetry: 'Réinitialiser le quiz',
      correctAnswer: '✅ Bien joué !',
      wrongAnswer: '❌ Pas tout à fait.',
      markComplete: '✓ Marquer ce module comme terminé',
      markIncomplete: '✓ Module terminé (Cliquer pour annuler)',
      certTitle: '🏆 Télécharger mon Certificat Officiel',
      certNamePlaceholder: 'Entrez votre Prénom et Nom pour le diplôme',
      faqTitle: '❓ Foire Aux Questions (FAQ)',
      faq1Q: 'Ce cursus convient-il si nous débutons complètement ?',
      faq1A:
        'Absolument ! Nous avons conçu chaque module en partant des bases les plus simples avant de monter pas à pas vers les techniques avancées que nous utilisons lors de nos soirées astro.',
      faq2Q: 'Sous quel format et combien de temps ai-je accès aux cours ?',
      faq2A:
        "L'accès est immédiat, illimité et à vie directement depuis votre navigateur sur PC, Mac, tablette ou mobile. Vous pouvez également consulter et imprimer vos 21 fiches techniques PDF A4 sur le terrain dès que vous en avez besoin !",
      faq3Q: "Puis-je utiliser le site sur le terrain la nuit sans m'éblouir ?",
      faq3A:
        "Oui ! Cliquez sur le bouton Mode Nuit en haut de l'écran : toute l'interface bascule en spectre rouge pour préserver votre vision nocturne (rhodopsine).",
      testimonialsTitle: '⭐ Retours concrets de nos membres sur le terrain',
      t1: "« Avant, je passais une heure à chercher pourquoi mes étoiles s’étiraient dans les coins et pourquoi le suivi décrochait. Avec les guides du collectif, mes nuits sont enfin calées et régulières. »",
      t1Author: 'Marc D., Membre du collectif (Québec)',
      t2: "« Le calculateur d’échantillonnage et les fiches PDF m’ont évité des réglages au hasard sur le terrain. Tout est expliqué clairement, étape par étape. »",
      t2Author: 'Stéphane L., Astrophotographe amateur',
    },
    en: {
      skipToMain: 'Skip to main content',
      title: 'Astroberb Academy',
      subtitle:
        'Astroberb Academy — The Amateur Astronomers Collective in Astronomy & Astrophotography',
      heroDesc:
        'Welcome to Astroberb Academy! We are a group of astronomy enthusiasts sharing our field tips: general and specific information, optical formulas, equatorial and harmonic mounts (Juwei-17, UMi-17S, AM5), N.I.N.A./ASIAIR automation, and PixInsight & Siril processing.',
      founderBadge: '👤 Astroberb Academy Founder',
      founderTitle: 'My journey under the stars',
      founderStory:
        'Here I am in my early days with my first telescopes: my field astronomy adventure began with a Celestron 130 mm, and here is my second scope, a Meade 150 mm. Today I image with an Askar SQA85 on a Proxisky UMi-17S mount, a ZWO 2600MC camera with a ZWO EAF, all run through a ZWO ASIAIR. I hope this website helps you before, during, and after your astronomy sessions, and lets you progress at your own pace in this wonderful passion. Thank you and clear skies!',
      founderPhoto1Caption: 'With my Meade 150 mm in the field',
      founderPhoto2Caption: 'My early Celestron AstroMaster 130 mm setup',
      simplePathTitle: '✨ Your Hassle-Free Path in 3 Clear Steps',
      simpleStep1Title: '1. Choose & dial in without guesswork',
      simpleStep1Desc:
        'Understand your optics, check backfocus spacing, and avoid common setup mistakes early.',
      simpleStep2Title: '2. Let the night run smoothly',
      simpleStep2Desc:
        'Polar alignment, focus, guiding, and structured sequences so sessions stay steady.',
      simpleStep3Title: '3. Bring out clean astro images',
      simpleStep3Desc:
        'A clear flow from calibration to stretching without blowing out stars or clipping sky background.',
      freeSampleBtn: '📄 Download Free Beginner Quickstart PDF',
      reassuranceTitle: 'How instant access works after checkout',
      reassurance1: '1. Secure checkout via Stripe or PayPal',
      reassurance2: '2. Immediate access + multi-device code',
      reassurance3: '3. Lifetime access + 21 printable PDF sheets',
      benefitsTitle: 'What you will be able to do after the courses',
      benefit1Title: 'Master your gear',
      benefit1Desc:
        'No more headaches with backfocus, tilt, or filter selection. Assemble a rigid and perfectly tuned optical train.',
      benefit2Title: 'Automate your nights',
      benefit2Desc:
        'Program sessions from A to Z (plate solving, EAF autofocus, meridian flip, PHD2 guiding) to sleep with peace of mind.',
      benefit3Title: 'Enhance your images',
      benefit3Desc:
        'Capture galaxies and nebulae worthy of top observatories using GraXpert, SPCC, and GHS stretching.',
      videoSectionBadge: '🎬 Meet Our Collective',
      videoSectionTitle: 'Welcome to Our Virtual Observatory!',
      videoSectionSub:
        'Grab a hot coffee: we take you behind the scenes of how we prepare our deep-sky observation nights from A to Z.',
      modulesVideoBadge: '🚀 Modules Preview',
      modulesVideoTitle: 'What We Share With You in Our Masterclasses',
      modulesVideoSub:
        'Watch our exclusive video showcasing our interactive tools and simulators.',
      originStoryTitle: '🔭 The Original Idea Behind Our Collective',
      originStoryText:
        'The original idea behind Astroberb is to gather all our tips, tricks, and knowledge in one single place, accessible at all times, especially during astronomy sessions. To make deepening your knowledge in astronomy and astrophotography more enjoyable, and all of that, in complete simplicity!',
      phase1Badge: '1. BEFORE THE NIGHT',
      phase1Desc:
        'Pixel scale calculation, 55mm backfocus & harmonic mount balancing.',
      phase2Badge: '2. DURING THE NIGHT',
      phase2Desc:
        'Polar alignment, N.I.N.A./ASIAIR sequencing, EAF autofocus & PHD2 guiding.',
      phase3Badge: '3. AFTER THE NIGHT',
      phase3Desc:
        'Calibration frames, GraXpert AI, SPCC & GHS stretching (Siril / PixInsight).',
      trustBadge: '⭐ Rated 4.9/5 by our community of enthusiasts',
      catalog: 'Course Catalog',
      vipSection: 'Member Access / Code',
      glossaryNav: 'Astro Glossary',
      exitFieldMode: '✕ Exit Field Mode',
      fieldWeatherBtn: '🛰️ Weather & GPS',
      unlockBtn: 'Activate Code',
      verifyingBtn: 'Verifying...',
      buyStripe: 'Credit Card',
      buyPayPal: 'PayPal',
      buyPackFull: '🔥 Get Full Bundle ($49.99 CAD)',
      packBtnShort: '⚡ Full Bundle ($49.99)',
      freePreviewBtn: '👁️ Try Free Demo (Simulator + Chapter 1)',
      previewBannerTitle: '👁️ FREE PREVIEW MODE — Module 1',
      previewBannerDesc:
        'Test our pixel scale simulator and Chapter 1! Get the Full Bundle to unlock full access.',
      accessGranted: 'Code validated! Click any unlocked course below:',
      invalidCode: 'Invalid access code. Please check your email or contact support.',
      serviceUnavailable:
        'Code verification service is temporarily unavailable. Please try again shortly or contact support.',
      accessCourse: '🚀 START MASTERCLASS',
      lockedBadge: '🔒 Locked Module',
      backToCatalog: '← Back to course catalog',
      paymentConfirmedModule:
        '🎉 Access unlocked! Your active code on this device: ',
      copyBtn: '📋 Copy code',
      copiedBtn: '✅ Copied!',
      progressLabel: 'Your curriculum progress:',
      interactiveModule: 'Pedagogical Studio & Masterclass',
      studioHeader: 'Interactive Slides & Collective Pro Tips',
      fullCourseTitle: 'In-Depth Theoretical Course & Field Notes',
      tutorialSteps: 'Operational Protocol & Personal Checklist',
      resourcesPdf: 'PDF Technical Sheets (3 Printable A4 Sheets per Module)',
      pdfBadge: 'Official Printable A4 PDF',
      generatePdfBtn: 'Generate & Download PDF',
      successBadge: 'Payment Successful',
      successTitle: 'Welcome to the Astroberb Academy Family!',
      successDesc:
        'Your full bundle is unlocked. Enjoy immediate access to all 7 modules, 6 simulators, 21 PDF sheets, and your certificate.',
      backupCodeNotice: 'Your active access code is stored on this device:',
      packTitle: '⚡ COLLECTIVE SPECIAL: 7-in-1 Full Bundle',
      packDesc:
        'Join our community with lifetime access to all 7 complete masterclasses, 6 interactive calculators, and 21 printable A4 PDF field guides.',
      payCardStripe: '💳 Secure Credit Card (Stripe)',
      payWithPaypal: '🅿️ Pay instantly with PayPal',
      vipDesc:
        'Enter your personal access code received after purchase to instantly unlock your courses on this device:',
      multiDeviceNote:
        'Your access code unlocks courses across devices; progress and quiz scores are stored locally in each browser.',
      vipPlaceholder: 'Enter your personal access code',
      viewUnlocked: 'View my unlocked modules ➔',
      taxNotice:
        '🔒 100% Secure Checkout via Stripe & PayPal — Instant lifetime access.',
      footerRights: 'All rights reserved.',
      termsLink: 'Terms of Sale (TOS)',
      privacyLink: 'Privacy Policy',
      shareFacebook: 'Share on Facebook',
      contactSupport: 'Contact Astroberb support',
      closeBtn: 'Close',
      prevSlide: '◀ Previous Chapter',
      nextSlide: 'Next Chapter ▶',
      proTipLabel: '💡 Team Pro Tip:',
      quickAccessTitle: '⚡ Direct access to your unlocked courses:',
      weatherSectionTitle: '🛰️ Astro Weather, Est. Seeing, Astronomical Night & Targets (GPS)',
      weatherSectionSub:
        'Enter a location or use your GPS coordinates to check astronomical night (-18°), estimated seeing, cloud layers, wind, dew risk, and targets tailored to your location and time.',
      weatherUseGpsBtn: '📍 My GPS Location',
      weatherPlaceLabel: 'Place or city:',
      weatherLatLabel: 'Latitude:',
      weatherLonLabel: 'Longitude:',
      weatherUpdateBtn: 'Update sky data',
      weatherSunsetLabel: 'Sunset',
      weatherAstroDuskLabel: 'Astro Dusk (-18°)',
      weatherAstroDawnLabel: 'Astro Dawn (-18°)',
      weatherSunriseLabel: 'Sunrise',
      weatherMoonLabel: 'Moon',
      weatherClarityLabel: 'Clarity & Est. Seeing',
      weatherHourlyTitle: 'Nighttime slots (Total / low / high clouds, Est. Seeing, Temp, dew & wind)',
      weatherTargetsTitle: 'Deep-sky targets suited to your location & night',
      calcTitle: '🧮 Optical Simulator: Pixel Scale & Seeing Calculator',
      calcFocalLabel: 'Effective Telescope Focal Length (mm):',
      calcPixelLabel: 'Camera Pixel Size (µm):',
      calcResult: 'Your Pixel Scale: ',
      calcVerdictGreat:
        "✨ Optimal (0.8'' to 2.0''/px)! Your sensor is well matched to typical atmospheric seeing for sharp details.",
      calcVerdictOver:
        "⚠️ Oversampled (< 0.8''/px): Magnifying atmospheric turbulence without extra resolution.",
      calcVerdictUnder:
        "⚠️ Undersampled (> 2.0''/px): Great widefield framing for large nebulae.",
      calcTorqueTitle:
        '⚖️ Mechanical Simulator: Harmonic Mount Torque & Counterweight (Juwei-17 / UMi-17S / AM5)',
      calcPayloadLabel: 'Total Rigged Payload Weight (kg):',
      calcRadiusLabel: 'Center of Gravity Offset from RA Axis (cm):',
      calcTorqueResult: 'Torque Load on Strainwave Gear: ',
      calcTorqueHigh:
        '⚠️ High torque load: Add a 3kg to 5kg counterweight to stabilize your tripod and assist the strainwave gear.',
      calcTorqueOk:
        '✨ Optimal torque load: No counterweight needed on Juwei-17 / UMi-17S / AM5 (ballast tripod center only).',
      calcFocusTitle: '🔬 EAF Simulator: Critical Focus Zone (CFZ)',
      calcFocusFDLabel: 'Telescope Focal Ratio (f/D):',
      calcFocusStepLabel: 'Focuser Travel per Step (µm/step):',
      calcFocusResult: 'Critical Focus Zone Tolerance (CFZ): ',
      calcFocusAdvice: 'Recommended EAF step size for V-Curve autofocus: ',
      calcExpTitle:
        '⏱️ CMOS Simulator: Optimal Sub-Exposure Calculator (Swamp Factor)',
      calcBortleLabel: 'Sky Darkness (Bortle Scale 1 to 9):',
      calcFilterLabel: 'Filter Type:',
      filterBroadband: 'UV/IR Cut — Broadband (Galaxies / Clusters)',
      filterDualband: 'Dual-Band 7nm (Ha/OIII Color)',
      filterSho: 'Narrowband 3nm (SHO Mono)',
      calcExpResult: 'Recommended Sub-Exposure (at f/5, Gain 100): ',
      calcExpAdvice:
        '✨ This sub-exposure swamps sensor read noise (Gain 100) without clipping bright star cores.',
      calcCompareTitle:
        '🎨 Interactive Before / After: Raw Linear Stack vs. Final Processed (GraXpert + SPCC + GHS)',
      calcNpfTitle:
        '📸 Widefield Simulator: NPF Rule Untracked Exposure Calculator',
      calcNpfFocalLabel: 'Camera Lens Focal Length (mm):',
      calcNpfApertureLabel: 'Lens Aperture (f/):',
      calcNpfResult: 'Max Untracked Exposure: ',
      quizTitle: '📝 Knowledge Validation Quiz',
      quizBestScore: 'Saved best score: ',
      quizSubmit: 'Submit Answers',
      quizScore: 'Your Score: ',
      quizRetry: 'Reset Quiz',
      correctAnswer: '✅ Correct!',
      wrongAnswer: '❌ Incorrect.',
      markComplete: '✓ Mark module as completed',
      markIncomplete: '✓ Completed (Click to undo)',
      certTitle: '🏆 Download My Official Certificate',
      certNamePlaceholder: 'Enter your Full Name for the diploma',
      faqTitle: '❓ Frequently Asked Questions (FAQ)',
      faq1Q: 'Is this curriculum suitable for complete beginners?',
      faq1A:
        'Yes! We designed each module starting from simple fundamentals before stepping up to advanced techniques.',
      faq2Q: 'What format are the courses in and how long do I have access?',
      faq2A:
        'Access is immediate, unlimited, and lifetime directly from your browser on PC, Mac, tablet, or mobile. You can also view and print all 21 A4 PDF technical sheets in the field whenever you need them!',
      faq3Q: 'Can I use this platform in the field at night?',
      faq3A:
        'Yes! Toggle the Night Mode button in the top bar to switch the entire interface to deep red wavelengths.',
      testimonialsTitle: '⭐ Real-world feedback from members',
      t1: "« I used to lose an hour troubleshooting corner stars and guiding hiccups. Following the collective's step-by-step guides made my nights much smoother. »",
      t1Author: 'Marc D., Community Member (Quebec)',
      t2: "« The pixel scale simulator and PDF sheets saved me from guessing in the dark. Everything is broken down clearly. »",
      t2Author: 'Stéphane L., Amateur Astrophotographer',
    },
  };

  const currentT = t[lang];
  const activeLat = weatherData
    ? weatherData.lat
    : clampNumber(parseFloat(gpsLatInput), -90, 90, 47.68);
  const activeLon = weatherData
    ? weatherData.lon
    : clampNumber(parseFloat(gpsLonInput), -180, 180, -68.88);
  const recommendedTargets = evaluateVisibleTargets(
    SEASONAL_ASTRO_TARGETS,
    activeLat,
    activeLon,
    new Date()
  );

  const paymentLinks = {
    module1: {
      stripe: 'https://buy.stripe.com/28EdR20VD2DocaX3Xy7EQ0i',
      paypal: 'https://www.paypal.com/ncp/payment/LMB2SKR5RZWKC',
    },
    module2: {
      stripe: 'https://buy.stripe.com/aFa7sE5bT6TEcaXgKk7EQ0j',
      paypal: 'https://www.paypal.com/ncp/payment/8Z9ZB45RMLB3U',
    },
    module3: {
      stripe: 'https://buy.stripe.com/fZu3coeMt0vga2P79K7EQ0k',
      paypal: 'https://www.paypal.com/ncp/payment/AFDTR97B9X2FA',
    },
    module4: {
      stripe: 'https://buy.stripe.com/9B6aEQawd0vgdf1alW7EQ0l',
      paypal: 'https://www.paypal.com/ncp/payment/EGRE68P5BA67U',
    },
    module5: {
      stripe: 'https://buy.stripe.com/eVqbIU0VDb9Ufn9cu47EQ0m',
      paypal: 'https://www.paypal.com/ncp/payment/25J3HYPPFY574',
    },
    module6: {
      stripe: 'https://buy.stripe.com/9B69AM7k11zk5Mzdy87EQ0n',
      paypal: 'https://www.paypal.com/ncp/payment/W8TSC7CLEJKXJ',
    },
    bonus: {
      stripe: 'https://buy.stripe.com/5kQ8wIeMt7XIa2Pcu47EQ0o',
      paypal: 'https://www.paypal.com/ncp/payment/9EZATTGH4W2GE',
    },
    packIntegral: {
      stripe: 'https://buy.stripe.com/9B67sE6fX1zk5MzfGg7EQ0p',
      paypal: 'https://www.paypal.com/ncp/payment/ZWL6BDVYDR5XG',
    },
  };

  const modules = [
    {
      id: 1,
      titleFr: 'Module 1 : Choisir son Télescope & ses Optiques',
      titleEn: 'Module 1: Choosing Your Telescope & Optics',
      priceDisplay: '9,99 $',
      price: 9.99,
      descFr:
        'Lunettes apochromatiques (Triplet ED), Newton, Ritchey-Chrétien : formules optiques, échantillonnage, backfocus 55 mm, correction du tilt et 3 fiches PDF.',
      descEn:
        'Apochromatic refractors (ED Triplet), Newtonian, Ritchey-Chrétien: optical designs, pixel scale, 55mm backfocus, sensor tilt, and 3 PDF sheets.',
      image:
        'https://images.unsplash.com/photo-1506703719100-a0f3a48c0f86?auto=format&fit=crop&w=900&q=80',
      links: paymentLinks.module1,
      calculatorType: 'sampling' as CalculatorType,
      content: {
        fr: {
          intro:
            "Le choix du tube optique détermine 80 % de notre réussite sur le terrain et le type d'objets célestes accessibles. Que vous débutiez avec une lunette apochromatique ou que vous optimisiez un télescope à miroir rapide, ce module vous donne toutes les clés mathématiques, physiques et mécaniques pour bâtir un train optique fiable.",
          slides: [
            {
              title: "Chapitre 1 : Focale vs Rapport d'ouverture (f/D)",
              subtitle: 'Comprendre le cadrage et la vitesse photographique d’un instrument',
              bullets: [
                'Débutant : La longueur focale (ex: 400 mm vs 1200 mm) agit comme le zoom : elle détermine uniquement la taille de la nébuleuse ou galaxie sur votre capteur.',
                "Le rapport d'ouverture (f/D = Focale ÷ Diamètre) agit comme l'ouverture d'un objectif photo : il dicte la vitesse à laquelle les photons s'accumulent sur chaque pixel.",
                'Règle du carré : Passer de f/8 à f/4 concentre 4 fois plus de lumière ! Une pose de 1 heure à f/4 équivaut à 4 heures de pose à f/8.',
              ],
              proTip:
                'Pour débuter sans frustration, choisissez une lunette apochromatique de 300 à 500 mm de focale ouverte entre f/4.5 et f/5.5 grâce à son réducteur-aplanisseur dédié.',
            },
            {
              title: 'Chapitre 2 : Comparatif des Formules Optiques',
              subtitle: 'Lunette APO (Triplet/Petzval), Newton, Schmidt-Cassegrain & RC',
              bullets: [
                'Lunette Apochromatique (Triplet ED / Petzval) : Sans collimation, contraste maximal, idéale pour les grands champs de nébuleuses. Le Petzval intègre déjà le correcteur sans calcul de backfocus !',
                'Télescope de Newton (f/4 ou f/5) : Le meilleur rapport diamètre/prix et très rapide photographiquement, mais exige un correcteur de coma, une collimation laser/Cheshire rigoureuse et une prise au vent maîtrisée.',
                'Schmidt-Cassegrain (EdgeHD) & Ritchey-Chrétien (RC) : Longues focales (1000 à 2000 mm) taillées pour les petites galaxies (comme NGC 7331 ou M51) et nébuleuses planétaires.',
              ],
              proTip:
                'Si vous imagez en nomade, un quadruplet Petzval (type Askar FRA / RedCat) ou un triplet de 70-80 mm vous fait gagner 30 minutes d’installation chaque nuit.',
            },
            {
              title: 'Chapitre 3 : Backfocus 55 mm, Courbure de Champ & Tilt',
              subtitle: "L'alignement mécanique au dixième de millimètre",
              bullets: [
                "Le Backfocus est le tirage mécanique exact entre l'épaulement arrière du réducteur/correcteur et la surface du capteur CMOS (standard universel : 55,0 mm).",
                'Diagnostic visuel dans les coins : Si les étoiles des 4 coins filent vers le centre (en rayons de vélo), le capteur est TROP PROCHE du correcteur (ajoutez 0.5 à 1 mm de bague).',
                "Si les étoiles des coins tournent autour du centre (en arc de cercle), le capteur est TROP LOIN du correcteur (retirez une rondelle de calage). Si un seul coin est flou, il s'agit de Tilt (inclinaison mécanique).",
              ],
              proTip:
                "Si vous insérez un filtre de 2 mm d'épaisseur dans votre train optique, ajoutez +0,67 mm (1/3 de l'épaisseur du verre) à votre distance de backfocus cible (soit 55,7 mm).",
            },
            {
              title: 'Chapitre 4 : Aide-Mémoire Train Optique & Buée',
              subtitle: 'Éviter les flexions mécaniques et la condensation sur la lentille frontale',
              bullets: [
                'Privilégiez des raccords vissés (M42, M48, M54) plutôt que des coulant 1.25" ou 2" serrés par vis latérales qui créent du tilt.',
                'Un pare-buée suffisamment long retarde le refroidissement radiatif de la lentille frontale, mais ne remplace pas un ruban chauffant régulé.',
                'Sur un Newton rapide, vérifiez la rigidité du porte-oculaire et l’alignement du miroir secondaire avant chaque sortie.',
              ],
              proTip:
                'Gardez toujours un jeu de bagues d’espacement fines (0.2 mm, 0.5 mm, 1.0 mm) dans votre mallette d’accessoires.',
            },
          ] as Slide[],
          courseSections: [
            {
              heading:
                "1. La Physique de l'Échantillonnage et le Critère de Nyquist-Shannon",
              body: "L'échantillonnage (exprimé en secondes d'arc par pixel, ''/px) mesure la portion de ciel capturée par un seul photosite de votre caméra. L'atmosphère terrestre brouille les détails fins : c'est le Seeing (généralement entre 2,0'' et 3,0'' sous nos latitudes). Pour capturer 100 % des détails permis par le ciel sans étaler inutilement la lumière, votre échantillonnage doit se situer autour du tiers ou de la moitié du Seeing moyen, soit entre 0,8''/px et 2,0''/px.",
              highlight:
                "Formule fondamentale : Échantillonnage (''/px) = (206,265 × Taille_Pixel_µm) ÷ Focale_mm",
            },
            {
              heading:
                '2. Rigidité du Train Optique & Élimination des Flexions',
              body: "Un train optique vissé (filetages M42, M48 ou M54) élimine le jeu des bagues à compression et protège la perpendicularité du capteur. Évitez les empilements de bagues allongées fines sur de longues focales : préférez une bague unique usinée avec précision et vérifiez l'alignement à l'aide d'une analyse d'aberration (HFR dans les 4 coins).",
              highlight:
                'Astuce terrain : Marquez vos bagues vissées au crayon-feutre fin pour repérer tout dévissage après le transport.',
            },
            {
              heading:
                '3. Procédure Pas à Pas : Caler le Backfocus & Diagnostiquer le Tilt',
              body: "Commencez par assembler votre train optique selon la spécification constructeur du réducteur ou correcteur (souvent 55,0 mm depuis la bague M48/M54). En début de nuit, pointez un champ riche en étoiles, faites une mise au point précise au centre, puis lancez une pose de 10 à 15 secondes. Comparez le HFR et l'élongation des étoiles dans les 4 coins : si les 4 coins présentent une déformation radiale identique, ajustez l'épaisseur des bagues ; si un seul coin est nettement moins net que les autres, ajustez la platine de tilt.",
              highlight:
                'Règle pratique : Commencez toujours par régler le backfocus global avant de toucher aux vis de tilt.',
            },
          ] as LessonSection[],
          steps: [
            "1. Calculer son échantillonnage dans le simulateur ci-dessus pour viser la plage optimale de 0,8'' à 2,0'' par pixel.",
            '2. Assembler le train optique 100 % vissé (M48/M54) et mesurer les 55,0 mm de backfocus au pied à coulisse (en ajoutant +0,67 mm pour un filtre de 2 mm).',
            '3. Inspecter la forme et le HFR des étoiles dans les 4 coins sur une pose test de 10 à 15 secondes.',
            '4. Vérifier le pare-buée, le ruban chauffant et le serrage des colliers avant de lancer la séquence.',
          ],
          quiz: [
            {
              question:
                "Quel paramètre détermine la vitesse photographique pure d'un télescope ?",
              options: [
                'La longueur focale en millimètres uniquement',
                "Le rapport d'ouverture f/D (Focale divisée par le Diamètre)",
                'La longueur du pare-buée',
              ],
              correct: 1,
              explanation:
                'Le rapport f/D dicte la concentration de photons par unité de surface sur le capteur.',
            },
            {
              question:
                'Comment corriger des étoiles qui s’étirent en rayons vers le centre dans les 4 coins ?',
              options: [
                'Augmenter légèrement la distance de backfocus (ajouter des cales)',
                'Réduire le gain de la caméra à 0',
                'Tourner le pare-buée de 90 degrés',
              ],
              correct: 0,
              explanation:
                'Des étoiles pointant radialement vers le centre indiquent que le capteur est trop proche du correcteur.',
            },
            {
              question:
                'Quel ajustement approximatif faut-il prévoir avec un filtre en verre de 2 mm d’épaisseur ?',
              options: [
                'Ajouter environ +0,67 mm (1/3 de l’épaisseur) au backfocus mécanique',
                'Retirer 10 mm de bagues allongées',
                'Aucun ajustement n’est possible',
              ],
              correct: 0,
              explanation:
                'La réfraction dans le verre recule le plan focal d’environ un tiers de l’épaisseur du filtre.',
            },
          ] as QuizQuestion[],
          downloads: [
            {
              id: 'mod1-pdf1',
              name: "Abaque d'Échantillonnage Optique & Diagnostic Backfocus 55 mm (PDF)",
              title:
                'Guide de Référence : Échantillonnage, Formules Optiques & Backfocus 55 mm',
              sections: [
                {
                  title: '1. Formule Mathématique & Cibles de Seeing',
                  content: [
                    "Formule officielle : Échantillonnage (''/px) = (206,265 × Taille du pixel en µm) ÷ Focale effective en mm.",
                    "Ciel standard (Seeing 2.5'' - 3.0'') : Visez entre 1.0''/px et 2.0''/px pour un équilibre idéal.",
                    'Correction verre de filtre : Ajoutez environ 1/3 de l’épaisseur du filtre au tirage mécanique.',
                  ],
                },
                {
                  title: '2. Aide-Mémoire Diagnostic des Coins',
                  content: [
                    '4 coins étirés vers le centre : Capteur trop près -> ajouter des bagues fines (0.5 à 1 mm).',
                    '4 coins étirés tangentiellement : Capteur trop loin -> retirer des cales.',
                    '1 seul coin flou / HFR élevé : Tilt mécanique à corriger sur la platine dédiée.',
                  ],
                },
              ],
            },
            {
              id: 'mod1-pdf2',
              name: 'Aide-Mémoire : Choix du Tube Optique & Préparation Terrain (PDF)',
              title: 'Aide-Mémoire : Formules Optiques, Rigidité & Préparation de Session',
              sections: [
                {
                  title: '1. Choisir Selon les Cibles',
                  content: [
                    '300 - 500 mm (f/4.5 - f/5.5) : Grandes nébuleuses d’émission, complexes moléculaires et grands champs.',
                    '700 - 1200+ mm : Galaxies compactes, amas globulaires et nébuleuses planétaires.',
                  ],
                },
                {
                  title: '2. Procédure de Contrôle Avant la Nuit',
                  content: [
                    'Vérifier que tous les raccords critiques sont vissés (M42/M48/M54).',
                    'Tester la fixation des colliers sur la queue d’aronde et la rigidité du porte-oculaire.',
                    'Positionner le ruban chauffant à proximité de la lentille frontale ou de la lame de fermeture.',
                  ],
                },
              ],
            },
            {
              id: 'mod1-pdf3',
              name: 'Fiche Pratique : Collimation, Buée & Transport Optique (PDF)',
              title: 'Fiche Pratique : Préserver la Netteté des Optiques en Sortie',
              sections: [
                {
                  title: '1. Lutte Contre la Buée & le Transport',
                  content: [
                    'Installer le pare-buée dès le montage et réguler le ruban chauffant sans surchauffe.',
                    'Ranger les tubes et accessoires fragiles dans des mousses ajustées à l’abri de l’humidité.',
                  ],
                },
              ],
            },
          ] as DownloadDoc[],
        },
        en: {
          intro:
            'Your optical tube assembly dictates 80% of your field experience and target framing. Whether starting with an apochromatic refractor or tuning a fast reflector, this module covers essential optical math and mechanical precision.',
          slides: [
            {
              title: 'Chapter 1: Focal Length vs. Focal Ratio (f/D)',
              subtitle: 'Understanding field of view and photographic speed',
              bullets: [
                'Beginner: Focal length (e.g., 400mm vs. 1200mm) determines magnification and field of view on your sensor.',
                'Focal ratio (f/D = Focal Length ÷ Aperture) dictates photographic speed—how fast photons accumulate on each pixel.',
                'Inverse square law: Moving from f/8 to f/4 concentrates 4x more light, cutting required exposure time by a factor of 4!',
              ],
              proTip:
                'For stress-free deep-sky imaging, start with a 300mm to 500mm apochromatic refractor operating between f/4.5 and f/5.5.',
            },
            {
              title: 'Chapter 2: Optical Designs Compared',
              subtitle: 'APO Refractor, Newtonian, SCT & RC',
              bullets: [
                'Apochromatic Refractors (ED Triplet / Petzval): High contrast, no collimation needed, great for wide nebulae.',
                'Newtonian Reflectors (f/4 or f/5): Fast optics and great aperture per dollar, requiring coma correction and collimation.',
                'SCT & Ritchey-Chrétien: Long focal lengths suited to small galaxies and planetary nebulae.',
              ],
              proTip:
                'For grab-and-go imaging, a Petzval quadruplet or 70-80mm triplet saves setup time every night.',
            },
            {
              title: 'Chapter 3: 55mm Backfocus, Field Curvature & Tilt',
              subtitle: 'Mechanical alignment to a fraction of a millimeter',
              bullets: [
                'Backfocus is the exact distance from the rear shoulder of your flattener/reducer to the CMOS sensor plane (55.0mm standard).',
                'Corner stars pointing radially inward indicate sensor is too close; tangential stretching indicates too far.',
                'Single-corner blur indicates mechanical sensor tilt.',
              ],
              proTip:
                'Add roughly one-third of filter glass thickness (e.g. +0.67mm for a 2mm filter) to your backfocus spacing.',
            },
            {
              title: 'Chapter 4: Rigidity & Dew Control Cheat Sheet',
              subtitle: 'Preventing mechanical flexure and nighttime condensation',
              bullets: [
                'Prefer threaded connections (M42, M48, M54) over compression collars that can introduce tilt.',
                'A well-sized dew shield slows radiative cooling on the objective, paired with a regulated dew strap.',
                'Check focuser tension and optical alignment before imaging sessions.',
              ],
              proTip:
                'Keep thin spacer rings (0.2mm, 0.5mm, 1.0mm) in your field kit for rapid spacing adjustments.',
            },
          ] as Slide[],
          courseSections: [
            {
              heading: '1. Pixel Scale Physics & Atmospheric Seeing',
              body: "Pixel scale (arcseconds per pixel, ''/px) measures the angular resolution of each camera pixel. Earth's atmosphere blurs fine detail (Seeing, typically 2.0'' to 3.0'').",
              highlight:
                "Core Formula: Pixel Scale (''/px) = (206.265 × Pixel_Size_µm) ÷ Focal_Length_mm",
            },
            {
              heading: '2. Optical Train Rigidity & Flexure Prevention',
              body: 'Threaded M42/M48/M54 connections eliminate compression-ring slop and preserve sensor orthogonality. Inspect four-corner HFR values on short test frames before starting long sequences.',
              highlight:
                'Field tip: Mark threaded collars with a fine marker so you can spot loosening after travel.',
            },
            {
              heading: '3. Step-by-Step Procedure: Backfocus & Tilt Tuning',
              body: 'Start at the reducer/flattener specified spacing (commonly 55.0mm). At dusk, focus at center on a star-rich field and capture a 10–15s test frame. Compare star shape and HFR in all four corners: adjust spacers for symmetrical corner issues, and adjust tilt only when one corner stands out.',
              highlight:
                'Practical rule: Dial in backfocus spacing first before adjusting tilt screws.',
            },
          ] as LessonSection[],
          steps: [
            "1. Calculate your pixel scale in the simulator above to target 0.8'' to 2.0'' per pixel.",
            '2. Assemble a fully threaded M48/M54 optical train and verify 55.0mm backfocus (+0.67mm for a 2mm filter).',
            '3. Inspect star shapes and HFR in all four corners on a 10–15 second test frame.',
            '4. Confirm dew shield, dew strap, and dovetail clamping before starting automation.',
          ],
          quiz: [
            {
              question: "What parameter determines a telescope's pure photographic speed?",
              options: [
                'Focal length in millimeters alone',
                'Focal ratio (f/D)',
                'Dew shield length',
              ],
              correct: 1,
              explanation:
                'Focal ratio (f/D) controls photon concentration per unit area on the sensor.',
            },
            {
              question:
                'How do you fix corner stars stretching radially inward toward the center?',
              options: [
                'Slightly increase backfocus spacing with thin spacers',
                'Set camera gain to 0',
                'Rotate the dew shield by 90 degrees',
              ],
              correct: 0,
              explanation:
                'Radially inward star elongation indicates the sensor is slightly too close to the flattener/reducer.',
            },
            {
              question:
                'Roughly how much backfocus adjustment is needed for a 2mm glass filter?',
              options: [
                'Add about +0.67mm (1/3 of glass thickness) to mechanical spacing',
                'Remove 10mm of extension tubes',
                'No adjustment is ever needed',
              ],
              correct: 0,
              explanation:
                'Light refraction through glass shifts the focal plane by roughly one-third of filter thickness.',
            },
          ] as QuizQuestion[],
          downloads: [
            {
              id: 'mod1-pdf1-en',
              name: 'Optical Pixel Scale & 55mm Backfocus Diagnostic Chart (PDF)',
              title: 'Optical Pixel Scale Reference & 55mm Backfocus Guide',
              sections: [
                {
                  title: '1. Mathematical Formula & Seeing Targets',
                  content: [
                    "Formula: Pixel Scale (''/px) = (206.265 × Pixel Size in µm) ÷ Effective Focal Length in mm.",
                    'Filter glass offset: Add ~1/3 of filter thickness to mechanical backfocus spacing.',
                  ],
                },
                {
                  title: '2. Four-Corner Diagnostic Cheat Sheet',
                  content: [
                    'Radial inward elongation in corners: Sensor too close -> add thin spacers (0.5–1.0mm).',
                    'Tangential elongation in corners: Sensor too far -> remove spacers.',
                    'Single-corner blur: Check mechanical sensor tilt.',
                  ],
                },
              ],
            },
            {
              id: 'mod1-pdf2-en',
              name: 'Cheat Sheet: Telescope Selection & Pre-Night Rig Check (PDF)',
              title: 'Field Cheat Sheet: Optical Formulas, Rigidity & Setup Procedure',
              sections: [
                {
                  title: '1. Matching Focal Length to Targets',
                  content: [
                    '300–500mm (f/4.5–f/5.5): Wide emission nebulae, dust clouds, and large starfields.',
                    '700–1200+mm: Compact galaxies, globular clusters, and planetary nebulae.',
                  ],
                },
                {
                  title: '2. Pre-Night Mechanical Checklist',
                  content: [
                    'Verify all key optical adapters are securely threaded.',
                    'Check dovetail bar seating, focuser lock/tension, and dew heater placement.',
                  ],
                },
              ],
            },
            {
              id: 'mod1-pdf3-en',
              name: 'Practical Sheet: Dew Prevention & Safe Field Transport (PDF)',
              title: 'Practical Sheet: Keeping Optics Sharp & Protected',
              sections: [
                {
                  title: '1. Dew & Transport Habits',
                  content: [
                    'Fit dew shields early and use regulated dew heaters gently.',
                    'Store optics and small adapters in padded, moisture-safe cases.',
                  ],
                },
              ],
            },
          ] as DownloadDoc[],
        },
      },
    },
    {
      id: 2,
      titleFr: 'Module 2 : Montures Harmoniques & Mise en Station',
      titleEn: 'Module 2: Harmonic Mounts & Polar Alignment',
      priceDisplay: '9,99 $',
      price: 9.99,
      descFr:
        "Maîtriser les montures à réducteurs harmoniques (Juwei-17, Proxisky UMi-17S, ZWO AM5), l'alignement polaire et 3 fiches PDF.",
      descEn:
        'Master strainwave harmonic mounts (Juwei-17, Proxisky UMi-17S, ZWO AM5), polar alignment, and 3 PDF sheets.',
      image:
        'https://images.unsplash.com/photo-1516339901601-2e1b62dc0c45?auto=format&fit=crop&w=900&q=80',
      links: paymentLinks.module2,
      calculatorType: 'torque' as CalculatorType,
      content: {
        fr: {
          intro:
            "La monture équatoriale est le cœur battant de votre setup nomade ou fixe. L'avènement des réducteurs harmoniques (Strainwave Gear comme les Juwei-17, Proxisky UMi-17S ou ZWO AM5) a redéfini les standards de portabilité, de stabilité et de charge utile.",
          slides: [
            {
              title: 'Chapitre 1 : Vis sans fin vs Réducteur Harmonique (Strainwave)',
              subtitle: 'Pourquoi la technologie harmonique a tout changé',
              bullets: [
                'Montures classiques (EQ6-R, HEQ5) : Utilisent une roue dentée et une vis sans fin. Très douces, mais lourdes et nécessitent de lourds contrepoids.',
                "Montures Harmoniques (Juwei-17, UMi-17S, AM5) : Une couronne flexible s'engrène dans une couronne rigide avec un couple phénoménal.",
                "Résultat : Une tête de monture de 4 à 5 kg porte 13 à 18 kg d'équipement SANS contrepoids et avec zéro jeu d'inversion en déclinaison !",
              ],
              proTip:
                'Au-delà de 12 kg de charge utile, ajoutez tout de même une petite barre et un contrepoids de 3 à 5 kg pour éviter le basculement du trépied !',
            },
            {
              title: 'Chapitre 2 : Mise en Station Polaire & Guidage PHD2 Rapide',
              subtitle: 'Viser sous 0.5 arc-minute d’erreur polaire et 0.5s de pose guide',
              bullets: [
                'Un alignement polaire précis (< 1 arc-min) limite la dérive de champ et évite les rotations d’étoiles sur les poses longues.',
                'Sur un réducteur harmonique, l’erreur périodique évolue plus vite : utilisez des poses de guidage courtes (0,5 s à 1,0 s) et une agressivité RA modérée (0.55 - 0.70).',
                'Lestez toujours le crochet central du trépied carbone pour abaisser le centre de gravité face au vent.',
              ],
              proTip:
                'Évitez de sur-corriger le seeing avec une agressivité RA à 1.0 : laissez PHD2 lisser les fluctuations atmosphériques.',
            },
            {
              title: 'Chapitre 3 : Câblage Anti-Accrochage & Sécurité Alimentation',
              subtitle: 'Protéger vos ports USB et éviter les déconnexions durant la nuit',
              bullets: [
                'Laissez toujours une boucle souple suffisante autour de l’axe AD et de la tête de monture pour absorber les mouvements de suivi et retournements.',
                'Fixez les câbles sur le tube optique ou la platine avec des attaches velcro souples afin qu’aucun câble ne tire sur la caméra ou l’EAF.',
                'Utilisez une source d’alimentation 12V stable et vérifiez les connecteurs avant de quitter le poste.',
              ],
              proTip:
                'Faites pivoter manuellement le setup en position est/ouest (alimentation coupée ou frein déverrouillé selon notice) pour vérifier qu’aucun câble ne se tend.',
            },
          ] as Slide[],
          courseSections: [
            {
              heading:
                '1. Comparatif Technique : Juwei-17, Proxisky UMi-17S et ZWO AM5',
              body: 'Les montures Juwei-17 et Proxisky UMi-17S utilisent des réducteurs harmoniques de taille 17 sur les deux axes, couplés à une courroie synchrone et un contrôleur OnStep. Elles intègrent un frein électromagnétique à manque de courant.',
              highlight:
                'Sécurité absolue : Toujours alimenter la monture en 12V - 5A stable et lester le trépied au centre.',
            },
            {
              heading:
                '2. Procédure Complète de Mise en Station & Calibration PHD2',
              body: "Installez le trépied de niveau, pointez approximativement vers le pôle céleste et accrochez un lest central. Lancez l'alignement polaire assisté (ex. Three-Point Polar Alignment dans N.I.N.A. ou mise en station ASIAIR) : corrigez d'abord l'azimut, puis l'altitude, et répétez une passe rapide pour descendre sous 0,5' à 1,0'. Pointez ensuite une zone proche de l'équateur céleste (déclinaison proche de 0°) et lancez la calibration PHD2 avec une pose de 0,5 s à 1,0 s.",
              highlight:
                'Repère qualité : Une calibration PHD2 propre affiche des axes RA et DEC presque perpendiculaires sans dérive excessive.',
            },
          ] as LessonSection[],
          steps: [
            '1. Orienter le trépied vers le Nord, le mettre de niveau et suspendre un poids de lestage au centre.',
            '2. Réaliser la mise en station polaire assistée (N.I.N.A. TPPA / ASIAIR) sous 1 arc-minute.',
            '3. Sécuriser le passage des câbles avec des boucles souples autour des axes.',
            '4. Lancer la calibration PHD2 près de l’équateur céleste (0.5s - 1.0s) et vérifier un guidage RMS stable.',
          ],
          quiz: [
            {
              question:
                'Quelle durée de pose dote un autoguidage PHD2 performant sur une monture harmonique ?',
              options: [
                'De 0,5 seconde à 1,0 seconde',
                'De 5 à 10 secondes',
                "Aucun autoguidage n'est nécessaire",
              ],
              correct: 0,
              explanation:
                "L'erreur périodique des réducteurs harmoniques exige une fréquence de correction élevée (0,5s à 1,0s).",
            },
            {
              question:
                'Pourquoi lester le centre d’un trépied léger avec une monture harmonique ?',
              options: [
                'Pour abaisser le centre de gravité et éviter le basculement',
                'Pour augmenter la focale du télescope',
                'Pour refroidir le capteur CMOS',
              ],
              correct: 0,
              explanation:
                'Sans contrepoids latéral, le centre de gravité est plus haut : un lest central stabilise l’ensemble.',
            },
            {
              question:
                'Quelle précaution est indispensable pour le câblage sur une monture équatoriale ?',
              options: [
                'Laisser des boucles souples et fixer les câbles pour éviter toute traction',
                'Tendre les câbles au maximum entre le trépied et la caméra',
                'Débrancher la caméra dès que le guidage démarre',
              ],
              correct: 0,
              explanation:
                'Des câbles trop courts ou mal fixés peuvent se tendre lors du suivi ou du retournement au méridien.',
            },
          ] as QuizQuestion[],
          downloads: [
            {
              id: 'mod2-pdf1',
              name: 'Checklist Terrain : Montures Harmoniques & Mise en Station (PDF)',
              title:
                'Protocole Opérationnel : Juwei-17 / UMi-17S / AM5 & Alignement Polaire',
              sections: [
                {
                  title: '1. Sécurité Mécanique & Guidage',
                  content: [
                    'Lestage obligatoire du trépied carbone au centre.',
                    'Poses de guidage PHD2 recommandées : 0,5 s à 1,0 s avec agressivité RA modérée.',
                    'Calibration PHD2 effectuée près de l’équateur céleste.',
                  ],
                },
                {
                  title: '2. Aide-Mémoire Câblage & Fin de Nuit',
                  content: [
                    'Prévoir des boucles libres autour de l’axe AD et du porte-oculaire.',
                    'Vérifier la tension d’alimentation 12V et ranger la monture en position parc en fin de nuit.',
                  ],
                },
              ],
            },
            {
              id: 'mod2-pdf2',
              name: 'Guide Diagnostic : Corriger un Guidage PHD2 Irrégulier (PDF)',
              title: 'Guide Pratique : Lire les Courbes RA/DEC & Résoudre les Décrochages',
              sections: [
                {
                  title: '1. Causes Fréquentes à Vérifier',
                  content: [
                    'Câble qui tire ou s’accroche lors du suivi.',
                    'Mise en station polaire imprécise (> 2–3 arc-min) créant une dérive continue en DEC.',
                    'Étoile guide saturée ou trop faible sur un fond brumeux.',
                  ],
                },
              ],
            },
            {
              id: 'mod2-pdf3',
              name: 'Fiche Méthode : Calibration PHD2 & Stabilité Par Vent Léger (PDF)',
              title: 'Fiche Méthode : Obtenir un Guidage Régulier Toute la Nuit',
              sections: [
                {
                  title: '1. Réglages d’Équilibre & Guidage',
                  content: [
                    'Vérifier l’ancrage du trépied au sol et la tension du lest central.',
                    'Éviter de sur-corriger lorsque le seeing est turbulent.',
                  ],
                },
              ],
            },
          ] as DownloadDoc[],
        },
        en: {
          intro:
            'Your equatorial mount is the beating heart of your rig. Strainwave harmonic mounts have revolutionized portable imaging.',
          slides: [
            {
              title: 'Chapter 1: Worm Gears vs. Strainwave Harmonic Drives',
              subtitle: 'High torque, zero backlash, no counterweights',
              bullets: [
                'Classic worm-gear mounts carry heavy loads but require bulky counterweights and careful balance.',
                'Harmonic strainwave drives deliver high torque in a compact body with virtually zero backlash.',
                'Lightweight rigs can image without counterweights while keeping setup fast and portable.',
              ],
              proTip:
                'For heavy payloads above 12 kg, add a 3–5 kg counterweight to stabilize the tripod.',
            },
            {
              title: 'Chapter 2: Polar Alignment & Fast PHD2 Guiding',
              subtitle: 'Sub-arcminute alignment and snappy guide exposures',
              bullets: [
                'Keep polar alignment error under 1 arcminute to prevent field drift during long integrations.',
                'Use 0.5s to 1.0s guide exposures on harmonic mounts to track periodic error slopes cleanly.',
                'Hang a central weight on your tripod hook to lower the center of gravity.',
              ],
              proTip:
                'Avoid chasing seeing with overly high RA aggression; let PHD2 smooth out air turbulence.',
            },
            {
              title: 'Chapter 3: Cable Management & Power Safety',
              subtitle: 'Preventing snags and dropouts during unattended hours',
              bullets: [
                'Leave generous slack loops around the RA axis and focuser so cables never pull tight.',
                'Secure cables along the OTA with soft ties to avoid flexure on the camera or guide scope.',
                'Verify stable 12V power connections before starting multi-hour sequences.',
              ],
              proTip:
                'Simulate slews and meridian flip clearance before dark so cables cannot snag.',
            },
          ] as Slide[],
          courseSections: [
            {
              heading: '1. Hardware Deep Dive',
              body: 'Strainwave reducers provide exceptional portability and high payload-to-weight ratios for field astronomers.',
              highlight: 'Safety Rule: Always ballast your tripod and supply clean 12V power.',
            },
            {
              heading: '2. Step-by-Step Polar Alignment & PHD2 Calibration',
              body: 'Level the tripod, point roughly North, and hang a center ballast weight. Run polar alignment (such as N.I.N.A. TPPA or ASIAIR polar align), adjusting azimuth then altitude until error is well below 1 arcminute. Slew near celestial equator (declination near 0°) and calibrate PHD2 using 0.5s–1.0s exposures.',
              highlight:
                'Quality benchmark: Clean RA and DEC calibration vectors with minimal drift indicate a healthy baseline.',
            },
          ] as LessonSection[],
          steps: [
            '1. Point tripod North, level it, and hang a center ballast weight.',
            '2. Complete polar alignment under 1 arcminute before focusing.',
            '3. Route cables with slack loops and secure them cleanly to the rig.',
            '4. Calibrate PHD2 near celestial equator (0.5s–1.0s) and verify steady RMS guiding.',
          ],
          quiz: [
            {
              question:
                'What guide exposure duration is recommended for strainwave harmonic mounts?',
              options: [
                '0.5 to 1.0 second',
                '5 to 10 seconds',
                'Guiding is not needed',
              ],
              correct: 0,
              explanation:
                'Fast periodic error slopes on harmonic drives require frequent 0.5s - 1.0s guide pulses.',
            },
            {
              question:
                'Why hang ballast weight from the center of a tripod with a harmonic mount?',
              options: [
                'To lower center of gravity and prevent tip-over',
                'To shorten focal length',
                'To cool the camera sensor',
              ],
              correct: 0,
              explanation:
                'Center ballast lowers the center of mass and adds stability against wind.',
            },
            {
              question: 'Why should cables have slack loops on an imaging rig?',
              options: [
                'To prevent pulling or snagging during tracking and meridian flips',
                'To cool the USB hub',
                'To increase telescope aperture',
              ],
              correct: 0,
              explanation:
                'Slack loops prevent cable tension from shifting framing or disconnecting ports mid-night.',
            },
          ] as QuizQuestion[],
          downloads: [
            {
              id: 'mod2-pdf1-en',
              name: 'Field Checklist: Harmonic Mounts & Polar Alignment (PDF)',
              title: 'Operational Protocol',
              sections: [
                {
                  title: '1. Mechanical & Power Safety',
                  content: [
                    'Mandatory tripod ballast for wind stability.',
                    'Recommended PHD2 guide exposure: 0.5s to 1.0s.',
                    'Calibrate near celestial equator before imaging targets.',
                  ],
                },
                {
                  title: '2. Cable & Session Wrap-Up Cheat Sheet',
                  content: [
                    'Keep slack loops clear of moving gears and dovetail clamps.',
                    'Park the mount cleanly at the end of the night.',
                  ],
                },
              ],
            },
            {
              id: 'mod2-pdf2-en',
              name: 'Troubleshooting Guide: Fixing Rough PHD2 Guiding (PDF)',
              title: 'Field Guide: Reading RA/DEC Graphs & Resolving Guiding Spikes',
              sections: [
                {
                  title: '1. Top Things to Check First',
                  content: [
                    'Snagged or taut cables pulling on the mount or guide camera.',
                    'Polar misalignment causing steady DEC drift.',
                    'Saturated or low-SNR guide star.',
                  ],
                },
              ],
            },
            {
              id: 'mod2-pdf3-en',
              name: 'Method Sheet: PHD2 Calibration & Nighttime Stability (PDF)',
              title: 'Method Sheet: Consistent Guiding All Night Long',
              sections: [
                {
                  title: '1. Stability Habits',
                  content: [
                    'Verify tripod footing and center ballast tension before starting.',
                    'Avoid chasing fast seeing spikes with excessive aggression.',
                  ],
                },
              ],
            },
          ] as DownloadDoc[],
        },
      },
    },
    {
      id: 3,
      titleFr: 'Module 3 : Acquisition Automatisée (ASIAIR & N.I.N.A.)',
      titleEn: 'Module 3: Automated Acquisition (ASIAIR & N.I.N.A.)',
      priceDisplay: '9,99 $',
      price: 9.99,
      descFr:
        'Automatisez 100 % de votre nuit : astrométrie ASTAP, Plate Solving, séquenceur avancé, Dithering, flip méridien et 3 fiches PDF.',
      descEn:
        'Automate 100% of your night: ASTAP astrometry, Plate Solving, advanced sequencer, Dithering, Meridian Flip, and 3 PDF sheets.',
      image:
        'https://images.unsplash.com/photo-1451187580459-43490279c0fa?auto=format&fit=crop&w=900&q=80',
      links: paymentLinks.module3,
      calculatorType: 'none' as CalculatorType,
      content: {
        fr: {
          intro:
            "Pourquoi passer la nuit dehors par -10°C alors qu'un mini-PC sous N.I.N.A. ou un boîtier ASIAIR peut tout orchestrer au pixel près ?",
          slides: [
            {
              title: 'Chapitre 1 : Plate Solving Astrométrique (ASTAP)',
              subtitle: 'Centrer une nébuleuse invisible en moins de 3 secondes',
              bullets: [
                'Le solveur mesure les triangles stellaires et trouve les coordonnées exactes à 0.1 arc-sec près.',
                'Permet de recadrer automatiquement votre cible chaque nuit sur plusieurs sessions.',
              ],
              proTip:
                'Renseignez toujours la focale exacte et la taille des pixels dans votre profil logiciel.',
            },
            {
              title: 'Chapitre 2 : Dithering & Retournement au Méridien Sécurisé',
              subtitle: 'Éliminer le walking noise et franchir le méridien sans accroc',
              bullets: [
                'Le dithering décale légèrement la monture entre deux poses (ex: 3 à 5 px sur la caméra imageuse) pour lisser le bruit de trame.',
                'Configurez une marge de sécurité avant et après le méridien ainsi qu’un recentrage + refocalisation automatique après le flip.',
              ],
              proTip:
                'Ajoutez un temps de stabilisation de 5 à 10 secondes après chaque dithering avant de relancer la pose.',
            },
            {
              title: 'Chapitre 3 : Séquenceur Nuit Complète & Fin de Session',
              subtitle: 'Du crépuscule à l’aube avec gestion des impondérables',
              bullets: [
                'Structurez votre séquence en blocs : refroidissement, mise au point, centrage astrométrique, boucle d’acquisition, puis parcage.',
                'Prévoyez une surveillance du guidage et de la mise au point pour rejeter automatiquement les poses dégradées par un passage nuageux.',
              ],
              proTip:
                'Vérifiez l’heure astronomique de l’aube afin d’arrêter les poses avant que le ciel ne blanchisse.',
            },
          ] as Slide[],
          courseSections: [
            {
              heading: '1. ZWO ASIAIR vs Mini-PC N.I.N.A.',
              body: 'ASIAIR offre une simplicité clé en main dans l’écosystème ZWO, tandis que N.I.N.A. sur Mini-PC offre une liberté multi-marques totale et un séquenceur avancé.',
              highlight: 'ASIAIR = Simplicité | N.I.N.A. = Liberté totale',
            },
            {
              heading: '2. Procédure de Séquence Nocturne Fiable',
              body: "Démarrez par le refroidissement progressif du capteur vers la température cible (ex. -10°C), puis effectuez la mise au point initiale. Pointez la cible, exécutez le Plate Solving avec recentrage jusqu'à une tolérance serrée (ex. < 1 à 2 arc-minutes), démarrez l'autoguidage puis lancez la boucle de poses avec dithering périodique. En fin de séquence, réchauffez doucement la caméra et parquez la monture.",
              highlight:
                'Bon réflexe : Toujours vérifier le cadrage sur une première pose brute avant de se coucher.',
            },
          ] as LessonSection[],
          steps: [
            '1. Installer ASTAP et le catalogue d’étoiles adapté (D50 / G17).',
            '2. Configurer le dithering (3 à 5 px) et les déclencheurs de refocalisation (HFR ou dérive de température).',
            '3. Tester le retournement au méridien et vérifier le recentrage automatique après le flip.',
            '4. Programmer le parcage de fin de nuit et le réchauffage du capteur.',
          ],
          quiz: [
            {
              question:
                'Quelle est la cause numéro 1 d’un échec du Plate Solving ?',
              options: [
                'Une focale ou taille de pixel mal renseignée',
                'Un filtre manquant',
                'Une batterie chargée',
              ],
              correct: 0,
              explanation:
                'Le solveur a besoin de paramètres de champ exacts.',
            },
            {
              question: 'À quoi sert principalement le Dithering ?',
              options: [
                'À éliminer le bruit de trame (walking noise) lors de l’empilement',
                'À augmenter le diamètre du télescope',
                'À remplacer la mise en station polaire',
              ],
              correct: 0,
              explanation:
                'Décaler légèrement le cadrage entre les poses évite l’alignement du bruit fixe.',
            },
            {
              question:
                'Quelle étape est recommandée juste après un retournement au méridien ?',
              options: [
                'Recentrer par Plate Solving et relancer l’autoguidage / mise au point si nécessaire',
                'Couper l’alimentation de la caméra',
                'Supprimer les images précédentes',
              ],
              correct: 0,
              explanation:
                'Le retournement modifie l’orientation mécanique : un recentrage garantit le même cadrage.',
            },
          ] as QuizQuestion[],
          downloads: [
            {
              id: 'mod3-pdf1',
              name: 'Architecture de Séquence N.I.N.A. & ASIAIR (PDF)',
              title: 'Blueprint Complet : Séquence Nocturne Automatisée',
              sections: [
                {
                  title: '1. Démarrage & Séquence',
                  content: [
                    'Refroidissement caméra, Plate Solve, autofocus et dithering.',
                    'Retournement au méridien avec recentrage automatique.',
                  ],
                },
                {
                  title: '2. Fin de Nuit Sécurisée',
                  content: [
                    'Arrêt des poses avant l’aube astronomique.',
                    'Réchauffement progressif du capteur et parcage de la monture.',
                  ],
                },
              ],
            },
            {
              id: 'mod3-pdf2',
              name: 'Aide-Mémoire Dithering, Plate Solve & Flip Méridien (PDF)',
              title: 'Aide-Mémoire Terrain : Automatisation Sans Accroc',
              sections: [
                {
                  title: '1. Réglages Clés',
                  content: [
                    'Dithering de 3 à 5 pixels sur l’imageur avec temps de pose de stabilisation.',
                    'Vérifier la cohérence focale / taille de pixel dans le profil du logiciel.',
                  ],
                },
              ],
            },
            {
              id: 'mod3-pdf3',
              name: 'Fiche Multi-Nuits : Garder le Même Cadrage & Trier les Poses (PDF)',
              title: 'Fiche Méthode : Continuité Multi-Sessions & Qualité des Brutes',
              sections: [
                {
                  title: '1. Suivi de Projet sur Plusieurs Nuits',
                  content: [
                    'Conserver les coordonnées exactes et l’angle de caméra noté.',
                    'Écarter les poses affectées par le vent ou des passages nuageux denses.',
                  ],
                },
              ],
            },
          ] as DownloadDoc[],
        },
        en: {
          intro:
            'Automate your dusk-to-dawn imaging sessions using N.I.N.A. or ASIAIR.',
          slides: [
            {
              title: 'Chapter 1: Astrometric Plate Solving',
              subtitle: 'Centering targets automatically',
              bullets: [
                'ASTAP matches star patterns in seconds to pinpoint exact sky coordinates.',
                'Enables repeatable framing across multi-night projects.',
              ],
              proTip: 'Always verify your focal length and pixel size in your profile.',
            },
            {
              title: 'Chapter 2: Dithering & Safe Meridian Flips',
              subtitle: 'Eliminating walking noise and automating meridian crossings',
              bullets: [
                'Dithering shifts framing slightly between subs to suppress fixed-pattern walking noise.',
                'Set clear meridian flip margins plus automatic recentering and refocus after flipping.',
              ],
              proTip:
                'Allow a short settle delay after dithering so guiding stabilizes before exposure starts.',
            },
            {
              title: 'Chapter 3: Full-Night Sequencing & Dawn Shutdown',
              subtitle: 'Structured automation from dusk to dawn',
              bullets: [
                'Organize sequences cleanly: cool camera, focus, plate-solve center, exposure loop, park.',
                'Monitor guiding and focus trends so poor frames caused by clouds can be caught early.',
              ],
              proTip:
                'End imaging exposures before morning twilight washes out faint target contrast.',
            },
          ] as Slide[],
          courseSections: [
            {
              heading: '1. ASIAIR vs N.I.N.A.',
              body: 'ASIAIR provides streamlined mobile control, whereas N.I.N.A. on a mini-PC delivers broad multi-vendor hardware support and deep sequencing.',
              highlight: 'Turnkey vs Open flexibility.',
            },
            {
              heading: '2. Reliable Nightly Sequence Workflow',
              body: 'Cool the sensor gradually to target temperature (e.g. -10°C), run initial focus, plate-solve and center on the target, start guiding, and begin the exposure loop with periodic dithering. At the end of the sequence, warm the sensor and park the mount.',
              highlight:
                'Good habit: Inspect an early sub-frame for framing and star roundness before turning in.',
            },
          ] as LessonSection[],
          steps: [
            '1. Install ASTAP and star database.',
            '2. Enable dithering and autofocus triggers (HFR or temperature delta).',
            '3. Verify meridian flip behavior and post-flip recentering.',
            '4. Configure end-of-night mount parking and sensor warming.',
          ],
          quiz: [
            {
              question: 'What is the #1 cause of Plate Solving failure?',
              options: [
                'Incorrect focal length or pixel size',
                'Missing filter',
                'Full battery',
              ],
              correct: 0,
              explanation: 'Accurate field of view parameters are essential.',
            },
            {
              question: 'What problem does dithering primarily solve?',
              options: [
                'Fixed-pattern walking noise in stacked images',
                'Low battery voltage',
                'Optical chromatic aberration',
              ],
              correct: 0,
              explanation:
                'Shifting the frame slightly between exposures prevents fixed sensor noise from aligning.',
            },
            {
              question: 'What is best practice right after a meridian flip?',
              options: [
                'Plate-solve recenter and resume guiding/focus checks',
                'Power off the camera immediately',
                'Delete calibration frames',
              ],
              correct: 0,
              explanation:
                'Recentering after a meridian flip keeps framing consistent across the entire night.',
            },
          ] as QuizQuestion[],
          downloads: [
            {
              id: 'mod3-pdf1-en',
              name: 'N.I.N.A. & ASIAIR Sequence Blueprint (PDF)',
              title: 'Sequence Architecture',
              sections: [
                {
                  title: '1. Startup & Sequence',
                  content: [
                    'Cool camera, plate solve, focus, and dither.',
                    'Meridian flip with automatic target recentering.',
                  ],
                },
                {
                  title: '2. Safe Shutdown',
                  content: [
                    'Stop exposures before astronomical dawn.',
                    'Warm camera sensor and park mount cleanly.',
                  ],
                },
              ],
            },
            {
              id: 'mod3-pdf2-en',
              name: 'Cheat Sheet: Dithering, Plate Solve & Meridian Flip (PDF)',
              title: 'Field Cheat Sheet: Smooth Nightly Automation',
              sections: [
                {
                  title: '1. Key Settings',
                  content: [
                    'Use 3–5 pixel imager dithering with a brief settle delay.',
                    'Confirm focal length and pixel pitch match your optical setup.',
                  ],
                },
              ],
            },
            {
              id: 'mod3-pdf3-en',
              name: 'Multi-Night Sheet: Repeatable Framing & Sub Culling (PDF)',
              title: 'Method Sheet: Multi-Session Continuity & Frame Quality',
              sections: [
                {
                  title: '1. Multi-Night Projects',
                  content: [
                    'Record exact target coordinates and camera orientation.',
                    'Cull subs impacted by wind gusts or heavy clouds.',
                  ],
                },
              ],
            },
          ] as DownloadDoc[],
        },
      },
    },
    {
      id: 4,
      titleFr: 'Module 4 : Caméras Refroidies & Filtres Bande Étroite',
      titleEn: 'Module 4: Cooled Cameras & Narrowband Filters',
      priceDisplay: '9,99 $',
      price: 9.99,
      descFr:
        'Capteurs CMOS (IMX533, IMX571), Gain HCG, Darks/Flats/Bias, imagerie SHO ou Dual-Band en ville et 3 fiches PDF.',
      descEn:
        'CMOS sensors (IMX533, IMX571), HCG Gain, Darks/Flats/Bias, SHO or Dual-Band city imaging, and 3 PDF sheets.',
      image:
        'https://images.unsplash.com/photo-1462331940025-496dfbfc7564?auto=format&fit=crop&w=900&q=80',
      links: paymentLinks.module4,
      calculatorType: 'exposure' as CalculatorType,
      content: {
        fr: {
          intro:
            'Photographier des nébuleuses depuis un jardin en pleine ville (Bortle 7-8) est possible grâce aux capteurs CMOS refroidis et aux filtres à bande étroite.',
          slides: [
            {
              title: 'Chapitre 1 : Capteurs CMOS Refroidis & Gain HCG',
              subtitle: 'Comprendre les courbes des capteurs Sony',
              bullets: [
                'Le refroidissement à -10°C réduit drastiquement le bruit thermique.',
                'Au seuil HCG (ex: Gain 100 sur IMX571), le bruit de lecture chute fortement tout en conservant une belle dynamique.',
              ],
              proTip:
                'Gardez une puissance Peltier stable entre 40% et 70% selon la saison.',
            },
            {
              title: 'Chapitre 2 : Flats, Darks, Bias & Filtres Dual-Band / SHO',
              subtitle: 'Calibrer proprement et isoler les raies d’émission',
              bullets: [
                'Les Flats corrigent le vignettage et les poussières du train optique : exposez-les autour de 30–50 % de la pleine échelle.',
                'Les filtres Dual-Band (Ha + OIII) ou SHO (SII, Ha, OIII) bloquent l’essentiel de la pollution lumineuse urbaine.',
              ],
              proTip:
                'Ne modifiez jamais la mise au point ni l’orientation de la caméra entre vos poses et vos Flats.',
            },
            {
              title: 'Chapitre 3 : Choisir Entre Couleur (OSC), Dual-Band & SHO',
              subtitle: 'Adapter votre stratégie selon la cible et la qualité du ciel',
              bullets: [
                'Large bande / OSC : Idéal pour les galaxies, nébuleuses par réflexion et amas stellaires sous un ciel plutôt sombre.',
                'Dual-Band (Ha / OIII) : Redonne du relief aux nébuleuses en émission même sous un ciel urbain ou avec un peu de Lune.',
                'SHO (Soufre, Hydrogène, Oxygène) : Permet de composer des palettes riches en nuances sur les nébuleuses d’émission.',
              ],
              proTip:
                'Accumulez davantage de pose totale sur les signaux faibles (comme l’OIII ou le SII) pour éviter le bruit dans les extensions.',
            },
          ] as Slide[],
          courseSections: [
            {
              heading: '1. Capteurs IMX533 / IMX571',
              body: 'Ces capteurs modernes disposent d’un rendement quantique élevé, d’une absence d’amp-glow notable et d’un bruit de lecture minime.',
              highlight: 'Gain = 100 | Offset = 50 | Temp = -10°C',
            },
            {
              heading:
                '2. Procédure de Calibration (Darks, Flats, Bias / Dark-Flats)',
              body: "Une calibration rigoureuse prépare l'image avant tout étirement. Utilisez un Offset constant (ex. 50) pour éviter de tronquer les pixels sombres à zéro. Réalisez vos Flats à la même température et avec la même mise au point que votre session, en visant un niveau moyen autour de 30–50 % de la saturation sans saturer les canaux.",
              highlight:
                'Règle d’or : Conservez la même température et le même Gain/Offset pour vos Darks et vos Flats.',
            },
          ] as LessonSection[],
          steps: [
            '1. Configurer la caméra sur le mode HCG (ex: Gain 100) et un Offset constant.',
            '2. Ajuster le temps de pose unitaire selon le niveau de pollution lumineuse (Bortle) et le filtre.',
            '3. Capturer des Flats propres à la même configuration optique et vérifier leur histogramme.',
            '4. Réaliser des Darks et Bias/Dark-Flats pour nettoyer le signal lors du prétraitement.',
          ],
          quiz: [
            {
              question:
                'Que se passe-t-il au gain 100 (HCG) sur un capteur IMX571 ?',
              options: [
                'Le bruit de lecture chute drastiquement',
                'La taille des pixels double',
                'La caméra chauffe',
              ],
              correct: 0,
              explanation:
                'Le mode HCG active un amplificateur interne réduisant le bruit.',
            },
            {
              question: 'Quel défaut optique corrigent principalement les Flats ?',
              options: [
                'Le vignettage et les ombres de poussières',
                'L’erreur périodique de la monture',
                'La turbulence atmosphérique',
              ],
              correct: 0,
              explanation:
                'Les Flats mesurent l’illumination relative et les poussières sur le chemin optique.',
            },
            {
              question: 'Pourquoi faut-il conserver un Offset positif ?',
              options: [
                'Pour éviter d’écrêter à zéro les valeurs basses des pixels',
                'Pour accélérer le transfert USB',
                'Pour supprimer la buée sur le capteur',
              ],
              correct: 0,
              explanation:
                'Un Offset trop bas peut couper des informations dans les zones sombres de l’image.',
            },
          ] as QuizQuestion[],
          downloads: [
            {
              id: 'mod4-pdf1',
              name: 'Abaque Gain CMOS, Temps de Pose & Calibration (PDF)',
              title: 'Référence Capteurs CMOS & Calibration',
              sections: [
                {
                  title: '1. Réglages & Calibration',
                  content: [
                    'Gain 100 (HCG), Offset 50, capteur refroidi à -10°C.',
                    'Capturer Flats, Dark-Flats/Bias et Darks à la même température.',
                    'Cibler environ 30–50 % de dynamique sur les Flats.',
                  ],
                },
                {
                  title: '2. Choix du Filtre Selon le Ciel',
                  content: [
                    'Galaxies & réflexion : privilégier la bande large sous un ciel préservé.',
                    'Nébuleuses en émission en ville : Dual-Band ou SHO.',
                  ],
                },
              ],
            },
            {
              id: 'mod4-pdf2',
              name: 'Aide-Mémoire : Réaliser des Flats Parfaits sur le Terrain (PDF)',
              title: 'Procédure Terrain : Flats Sans Artefacts',
              sections: [
                {
                  title: '1. Étapes de Capture',
                  content: [
                    'Utiliser un panneau lumineux uniforme ou un écran blanc régulier.',
                    'Garder la mise au point inchangée et éviter toute saturation des pixels.',
                  ],
                },
              ],
            },
            {
              id: 'mod4-pdf3',
              name: 'Fiche Stratégie : Temps de Pose Total & Palette SHO/HOO (PDF)',
              title: 'Fiche Stratégie : Maximiser le Rapport Signal/Bruit',
              sections: [
                {
                  title: '1. Répartition du Temps d’Intégration',
                  content: [
                    'Privilégier la durée totale de pose plutôt que de multiplier les réglages expérimentaux.',
                    'Surveiller la propreté des couches OIII et SII avant assemblage.',
                  ],
                },
              ],
            },
          ] as DownloadDoc[],
        },
        en: {
          intro:
            'Capture breathtaking nebulae from light-polluted city backyards using TEC-cooled CMOS cameras.',
          slides: [
            {
              title: 'Chapter 1: Cooled CMOS & HCG Gain',
              subtitle: 'Mastering Sony sensor physics',
              bullets: [
                'TEC cooling at -10°C drastically cuts thermal dark current.',
                'Crossing the HCG threshold (e.g. Gain 100) lowers read noise while preserving dynamic range.',
              ],
              proTip: 'Keep TEC power stable with headroom for summer nights.',
            },
            {
              title: 'Chapter 2: Calibration Frames & Narrowband Filters',
              subtitle: 'Clean calibration and emission-line isolation',
              bullets: [
                'Flats correct vignetting and dust motes; keep their peak roughly in the 30–50% ADU range.',
                'Dual-band and SHO filters reject broadband skyglow to reveal emission nebulae.',
              ],
              proTip: 'Keep focus and camera rotation unchanged when shooting Flats.',
            },
            {
              title: 'Chapter 3: Broadband vs. Dual-Band & SHO Strategy',
              subtitle: 'Matching filters to targets and sky conditions',
              bullets: [
                'Broadband / OSC suits galaxies, reflection nebulae, and star clusters under darker skies.',
                'Dual-band (Ha / OIII) helps emission nebulae stand out even in light-polluted skies.',
                'SHO narrowband lets you blend SII, Ha, and OIII channels for rich emission detail.',
              ],
              proTip:
                'Gather extra integration time on weaker channels like OIII or SII for cleaner contrast.',
            },
          ] as Slide[],
          courseSections: [
            {
              heading: '1. Modern Low-Noise CMOS Sensors',
              body: 'Modern BSI CMOS sensors combine high quantum efficiency with very low read noise.',
              highlight: 'Gain = 100 | Offset = 50 | Temp = -10°C',
            },
            {
              heading: '2. Step-by-Step Calibration Frame Workflow',
              body: 'Proper calibration sets up clean data before stretching. Keep a consistent Offset so dark pixels are not clipped to zero. Shoot Flats at the same focus and temperature as your lights, targeting roughly 30–50% of full well without clipping.',
              highlight:
                'Golden rule: Match Gain, Offset, and sensor temperature for your calibration library.',
            },
          ] as LessonSection[],
          steps: [
            '1. Set camera to HCG gain and a consistent offset.',
            '2. Tune sub-exposure duration to sky Bortle class and filter bandwidth.',
            '3. Capture clean Flats matching focus and check histogram exposure.',
            '4. Shoot Darks and Bias/Dark-Flats for clean calibration.',
          ],
          quiz: [
            {
              question: 'What happens electronically at Gain 100 (HCG mode)?',
              options: [
                'Read noise drops sharply',
                'Pixel size doubles',
                'Cooling shuts off',
              ],
              correct: 0,
              explanation: 'High Conversion Gain reduces read noise significantly.',
            },
            {
              question: 'What do Flat frames primarily correct?',
              options: [
                'Vignetting and dust shadows',
                'Mount periodic error',
                'Atmospheric seeing',
              ],
              correct: 0,
              explanation:
                'Flats map uneven illumination and dust shadows across the optical path.',
            },
            {
              question: 'Why keep a positive Offset value?',
              options: [
                'To avoid clipping low-signal pixels down to zero',
                'To speed up USB transfers',
                'To warm the camera sensor',
              ],
              correct: 0,
              explanation:
                'Too low an offset can clip faint shadow data to zero.',
            },
          ] as QuizQuestion[],
          downloads: [
            {
              id: 'mod4-pdf1-en',
              name: 'CMOS Gain, Sub-Exposure & Calibration Reference (PDF)',
              title: 'Sensor & Calibration Reference Guide',
              sections: [
                {
                  title: '1. Settings & Calibration',
                  content: [
                    'Gain 100 (HCG), Offset 50, cooled to -10°C.',
                    'Match Flats and dark calibration frames to your imaging setup.',
                    'Target roughly 30–50% histogram exposure on Flats.',
                  ],
                },
                {
                  title: '2. Filter Selection Summary',
                  content: [
                    'Galaxies & reflection targets: Broadband under darker skies.',
                    'Emission nebulae in city skies: Dual-band or SHO.',
                  ],
                },
              ],
            },
            {
              id: 'mod4-pdf2-en',
              name: 'Cheat Sheet: Capturing Artifact-Free Flats (PDF)',
              title: 'Field Procedure: Clean Flats Without Clipping',
              sections: [
                {
                  title: '1. Capture Steps',
                  content: [
                    'Use an even light panel or bright sky/screen illumination.',
                    'Do not change focus between lights and Flats.',
                  ],
                },
              ],
            },
            {
              id: 'mod4-pdf3-en',
              name: 'Strategy Sheet: Integration Time & SHO/HOO Balance (PDF)',
              title: 'Strategy Sheet: Building High-SNR Narrowband Stacks',
              sections: [
                {
                  title: '1. Integration Planning',
                  content: [
                    'Prioritize total integration time over constant setting tweaks.',
                    'Inspect OIII and SII signal cleanliness before channel blending.',
                  ],
                },
              ],
            },
          ] as DownloadDoc[],
        },
      },
    },
    {
      id: 5,
      titleFr: 'Module 5 : Autofocus EAF & Autoguidage PHD2',
      titleEn: 'Module 5: EAF Autofocus & PHD2 Guiding',
      priceDisplay: '9,99 $',
      price: 9.99,
      descFr:
        'Obtenir des étoiles ponctuelles : courbe en V (HFR), calcul de la CFZ, compensation du backlash, PHD2 et 3 fiches PDF.',
      descEn:
        'Achieve pinpoint stars: V-curve autofocus (HFR), CFZ calculation, backlash compensation, PHD2, and 3 PDF sheets.',
      image:
        'https://images.unsplash.com/photo-1444703686981-a3abbc4d4fe3?auto=format&fit=crop&w=900&q=80',
      links: paymentLinks.module5,
      calculatorType: 'focus' as CalculatorType,
      content: {
        fr: {
          intro:
            "Maîtrisez l'Autofocus motorisé (EAF) et le calibrage de PHD2 Guiding pour des étoiles d'une finesse absolue.",
          slides: [
            {
              title: 'Chapitre 1 : La Courbe en V (Autofocus EAF & HFR)',
              subtitle: 'Une mise au point au micron près',
              bullets: [
                'Le moteur ajuste le foyer en mesurant le HFR moyen des étoiles sur tout le champ.',
                'La dilatation thermique en cours de nuit décale le point de focus : relancez un autofocus périodiquement.',
              ],
              proTip:
                'Réglez un pas de focalisation adapté à votre rapport f/D et compensez le jeu mécanique.',
            },
            {
              title: 'Chapitre 2 : Lecture des Graphiques PHD2',
              subtitle: 'Distinguer l’erreur de guidage, le seeing et le backlash',
              bullets: [
                'Observez séparément les courbes RA et DEC : un décrochage brusque en DEC signale souvent du jeu mécanique ou un mauvais équilibrage.',
                'Évitez de courir après un seeing agité en augmentant l’exposant ou la prédiction selon votre monture.',
              ],
              proTip:
                'Vérifiez toujours la qualité de votre étoile guide (SNR et absence de saturation) avant de lancer la session.',
            },
            {
              title: 'Chapitre 3 : Mesurer et Compenser le Backlash EAF',
              subtitle: 'Éviter l’hystérésis lorsque le moteur inverse son sens',
              bullets: [
                'Lorsqu’un moteur pas-à-pas change de direction, le jeu mécanique peut empêcher un petit déplacement de se traduire au foyer.',
                'La méthode Overshoot (dépassement puis retour dans le même sens) garantit que le point final est toujours atteint dans le même sens mécanique.',
              ],
              proTip:
                'Observez la forme de votre courbe en V : une branche asymétrique ou plate au fond révèle souvent un backlash mal compensé.',
            },
          ] as Slide[],
          courseSections: [
            {
              heading: '1. La Zone Critique de Mise au Point (CFZ)',
              body: 'La CFZ représente la tolérance de mise au point. Sur un instrument ouvert à f/4, elle est extrêmement fine.',
              highlight: 'À f/4 : CFZ = 43 µm | À f/7 : CFZ = 131 µm',
            },
            {
              heading:
                '2. Procédure de Réglage de la Courbe en V & Autoguidage',
              body: "Commencez par régler la mise au point grossière manuellement sur une étoile ou la Lune, puis notez la position approximative. Définissez un Step Size permettant d'obtenir une courbe en V bien dessinée avec un HFR multiplié par environ 2 à 3 aux extrémités par rapport au minimum. Activez la compensation du backlash, puis lancez l'assistant de guidage PHD2 pour vérifier les paramètres de base.",
              highlight:
                'Indice d’une bonne courbe en V : Deux branches régulières qui convergent vers un minimum net.',
            },
          ] as LessonSection[],
          steps: [
            '1. Calculer la CFZ dans le simulateur et régler le pas (Step Size) de l’EAF.',
            '2. Configurer la compensation du backlash (overshoot) et vérifier la courbe en V.',
            '3. Lancer l’assistant de guidage PHD2 pour calibrer les paramètres de base.',
            '4. Activer la refocalisation automatique (changement de filtre, variation de température ou HFR).',
          ],
          quiz: [
            {
              question:
                'Comment évolue la tolérance de mise au point (CFZ) avec un télescope à f/4 au lieu de f/8 ?',
              options: [
                'Elle devient 4 fois plus étroite et exigeante',
                'Elle devient 10 fois plus large',
                'Aucun impact',
              ],
              correct: 0,
              explanation:
                'La CFZ est proportionnelle au carré du rapport f/D.',
            },
            {
              question: 'Que mesure le HFR (Half Flux Radius) d’une étoile ?',
              options: [
                'Le rayon contenant 50 % de l’énergie lumineuse de l’étoile',
                'La température de surface de l’étoile',
                'La distance en années-lumière',
              ],
              correct: 0,
              explanation:
                'Plus le HFR est faible (à seeing constant), plus la mise au point est précise.',
            },
            {
              question:
                'Quel intérêt présente la méthode Overshoot pour la mise au point ?',
              options: [
                'Approcher la position finale toujours dans le même sens mécanique',
                'Doubler le diamètre du miroir',
                'Supprimer la pollution lumineuse',
              ],
              correct: 0,
              explanation:
                'L’approche dans un sens unique réduit l’effet du jeu mécanique (backlash).',
            },
          ] as QuizQuestion[],
          downloads: [
            {
              id: 'mod5-pdf1',
              name: 'Abaque Réglages EAF & Diagnostic PHD2 Guiding (PDF)',
              title: 'Guide de Terrain : EAF & PHD2',
              sections: [
                {
                  title: '1. V-Curve & Suivi',
                  content: [
                    'Utiliser la méthode Overshoot pour absorber le backlash.',
                    'Surveiller la stabilité RMS en RA et DEC dans PHD2.',
                  ],
                },
                {
                  title: '2. Déclencheurs de Refocalisation',
                  content: [
                    'Relancer l’autofocus lors d’un changement de filtre ou d’une baisse de température sensible.',
                  ],
                },
              ],
            },
            {
              id: 'mod5-pdf2',
              name: 'Aide-Mémoire : Valider une Courbe en V & Étoile Guide (PDF)',
              title: 'Aide-Mémoire Terrain : Netteté Stellaire & Stabilité du Suivi',
              sections: [
                {
                  title: '1. Contrôle Rapide',
                  content: [
                    'Vérifier l’absence de saturation sur l’étoile guide.',
                    'Contrôler que les points de la courbe en V forment une pente régulière.',
                  ],
                },
              ],
            },
            {
              id: 'mod5-pdf3',
              name: 'Fiche Dérive Thermique : Suivre le HFR au Fil de la Nuit (PDF)',
              title: 'Fiche Dérive Thermique : Maintenir le Foyer Quand il Refroidit',
              sections: [
                {
                  title: '1. Prévenir la Perte de Netteté',
                  content: [
                    'Surveiller l’évolution du HFR lorsque la température chute rapidement.',
                    'Éviter d’attendre que les étoiles gonflent visiblement avant de relancer un autofocus.',
                  ],
                },
              ],
            },
          ] as DownloadDoc[],
        },
        en: {
          intro:
            'Master motorized EAF V-curves and surgical PHD2 guiding for pinpoint stars.',
          slides: [
            {
              title: 'Chapter 1: V-Curve Autofocus',
              subtitle: 'Micron-level automated focus',
              bullets: [
                'The focuser steps through positions while tracking star HFR across the frame.',
                'Temperature drops during the night shift focus position and require periodic refocusing.',
              ],
              proTip: 'Set step size carefully and use backlash compensation.',
            },
            {
              title: 'Chapter 2: Reading PHD2 Guiding Graphs',
              subtitle: 'Separating seeing from mechanical issues',
              bullets: [
                'Inspect RA and DEC behavior independently to spot backlash or drift.',
                'Do not over-react to fast atmospheric seeing fluctuations.',
              ],
              proTip: 'Pick a non-saturated guide star with healthy SNR.',
            },
            {
              title: 'Chapter 3: Measuring & Compensating EAF Backlash',
              subtitle: 'Preventing mechanical hysteresis on direction reversals',
              bullets: [
                'When a stepper motor reverses direction, mechanical play can delay focus movement.',
                'Overshoot compensation moves past the target and settles in a consistent direction.',
              ],
              proTip:
                'Watch for lopsided or flattened V-curves as a clue to uncompensated backlash.',
            },
          ] as Slide[],
          courseSections: [
            {
              heading: '1. Critical Focus Zone (CFZ)',
              body: 'CFZ is the narrow focal depth where optics remain diffraction-limited.',
              highlight: 'At f/4: CFZ = 43 µm | At f/7: CFZ = 131 µm',
            },
            {
              heading: '2. Step-by-Step V-Curve & Guiding Setup',
              body: 'Start near rough manual focus, then pick a step size that produces a clear V-curve where outer HFR rises roughly 2–3x above the minimum. Enable backlash compensation, run PHD2 guiding assistant, and schedule autofocus triggers for filter changes or temperature shifts.',
              highlight:
                'Benchmark: Clean, symmetrical V-curve legs meeting at a sharp minimum.',
            },
          ] as LessonSection[],
          steps: [
            '1. Calculate CFZ in the simulator and set EAF step size.',
            '2. Configure backlash compensation and inspect the V-curve.',
            '3. Run PHD2 guiding assistant to baseline parameters.',
            '4. Schedule autofocus triggers for temperature, HFR growth, or filter changes.',
          ],
          quiz: [
            {
              question:
                'How does CFZ change when switching from f/8 to a fast f/4 telescope?',
              options: [
                'Focus tolerance becomes 4 times narrower',
                'Focus zone becomes wider',
                'No effect',
              ],
              correct: 0,
              explanation: 'CFZ scales with the square of the focal ratio.',
            },
            {
              question: 'What does star HFR (Half Flux Radius) represent?',
              options: [
                'Radius enclosing 50% of the star’s flux',
                'Surface temperature in Kelvin',
                'Distance in parsecs',
              ],
              correct: 0,
              explanation:
                'Lower HFR (under steady seeing) indicates sharper focus.',
            },
            {
              question: 'Why use overshoot backlash compensation?',
              options: [
                'To approach final focus consistently in one direction',
                'To increase telescope focal length',
                'To eliminate skyglow',
              ],
              correct: 0,
              explanation:
                'Approaching from a single direction reduces mechanical backlash error.',
            },
          ] as QuizQuestion[],
          downloads: [
            {
              id: 'mod5-pdf1-en',
              name: 'EAF V-Curve & PHD2 Harmonic Mount Settings (PDF)',
              title: 'Field Guide',
              sections: [
                {
                  title: '1. Settings',
                  content: [
                    'Use overshoot backlash compensation.',
                    'Monitor RA and DEC RMS trends in PHD2.',
                  ],
                },
                {
                  title: '2. Refocus Triggers',
                  content: [
                    'Refocus when changing filters or when temperature/HFR shifts noticeably.',
                  ],
                },
              ],
            },
            {
              id: 'mod5-pdf2-en',
              name: 'Cheat Sheet: Validating V-Curves & Guide Stars (PDF)',
              title: 'Field Cheat Sheet: Sharp Focus & Steady Guiding',
              sections: [
                {
                  title: '1. Quick Checks',
                  content: [
                    'Avoid saturated guide stars.',
                    'Verify smooth V-curve progression before starting long subs.',
                  ],
                },
              ],
            },
            {
              id: 'mod5-pdf3-en',
              name: 'Thermal Drift Sheet: Tracking HFR Across the Night (PDF)',
              title: 'Thermal Drift Sheet: Holding Focus as Temperatures Drop',
              sections: [
                {
                  title: '1. Protecting Star Sharpness',
                  content: [
                    'Watch HFR trends during rapid temperature drops.',
                    'Trigger refocus runs before stars visibly soften.',
                  ],
                },
              ],
            },
          ] as DownloadDoc[],
        },
      },
    },
    {
      id: 6,
      titleFr: 'Module 6 : Traitement Avancé (Siril, PixInsight & PS)',
      titleEn: 'Module 6: Advanced Processing (Siril, PixInsight & PS)',
      priceDisplay: '9,99 $',
      price: 9.99,
      descFr:
        "De l'empilement brut au chef-d'œuvre : GraXpert AI, SPCC, Starless, GHS, comparateur interactif et 3 fiches PDF.",
      descEn:
        'From raw stack to masterpiece: GraXpert AI, SPCC, Starless, GHS, interactive slider, and 3 PDF sheets.',
      image:
        'https://images.unsplash.com/photo-1543722530-d2c3201371e7?auto=format&fit=crop&w=900&q=80',
      links: paymentLinks.module6,
      calculatorType: 'compare' as CalculatorType,
      content: {
        fr: {
          intro:
            "L'acquisition ne représente que 50 % d'une astrophoto : maîtrisez le workflow moderne Siril & PixInsight pour sublimer vos images.",
          slides: [
            {
              title: 'Chapitre 1 : Prétraitement & Stade Linéaire Pur',
              subtitle: 'GraXpert AI, SPCC et calibration colorimétrique',
              bullets: [
                'Traitez toujours vos images au stade linéaire avant d’étirer l’histogramme.',
                'La calibration photométrique (SPCC) aligne les couleurs sur les étoiles de référence pour un rendu naturel.',
              ],
              proTip:
                'Recadrez toujours les bords d’empilement avant d’extraire les gradients.',
            },
            {
              title: 'Chapitre 2 : Séparation d’Étoiles & Étirement GHS',
              subtitle: 'Révéler les nébuleuses sans brûler les étoiles',
              bullets: [
                'Séparer le fond nébulaire (starless) des étoiles permet d’étirer le signal faible sans faire gonfler les étoiles.',
                'L’étirement hyperbolique généralisé (GHS) permet de cibler précisément le point d’inflexion et les hautes lumières.',
              ],
              proTip:
                'Gardez un fond de ciel légèrement sombre mais jamais écrêté à zéro (évitez le noir absolu).',
            },
            {
              title: 'Chapitre 3 : Finitions, Saturation & Équilibre Global',
              subtitle: 'Éviter les sur-traitements et préserver le naturel de l’image',
              bullets: [
                'Appliquez la saturation progressivement sur les zones riches en signal plutôt que sur un fond de ciel bruité.',
                'Faites des pauses de quelques minutes (ou comparez avec l’image brute) pour éviter de pousser les curseurs à l’excès.',
              ],
              proTip:
                'Enregistrez des versions intermédiaires à chaque grande étape (linéaire calibré, starless étiré, final).',
            },
          ] as Slide[],
          courseSections: [
            {
              heading: '1. Étude de Cas : Traitement d’une Galaxie Spirale',
              body: 'Les galaxies demandent un étirement minutieux avec GHS et une protection des hautes lumières pour préserver la structure des bras spiraux et du cœur.',
              highlight: 'Formule PixelMath : ~((~starless) * (~stars))',
            },
            {
              heading:
                '2. Procédure Pas à Pas : Du Fichier Empilé au Rendu Final',
              body: "Après l'empilement calibré (Darks/Flats/Bias), recadrez légèrement les bords liés au dithering puis retirez les gradients de pollution lumineuse. Étalonnez les couleurs, séparez les étoiles si besoin, puis effectuez un étirement progressif en douceur. Réintégrez les étoiles avec retenue et ajustez le contraste local.",
              highlight:
                'Conseil qualité : Un fond de ciel légèrement nuancé paraît toujours plus naturel qu’un fond noir artificiel.',
            },
          ] as LessonSection[],
          steps: [
            '1. Empiler avec les images de calibration, recadrer et extraire les gradients en linéaire.',
            '2. Calibrer les couleurs (SPCC), extraire les étoiles et étirer avec GHS.',
            '3. Réassembler les étoiles et affiner la saturation / contraste sans écrêtage.',
            '4. Sauvegarder les étapes clés et exporter en haute qualité.',
          ],
          quiz: [
            {
              question:
                'Pourquoi faut-il recadrer les bords d’empilement avant GraXpert ?',
              options: [
                'Pour éviter que les bordures sombres faussent le modèle de gradient',
                'Pour agrandir les étoiles',
                'Obligatoire pour les fichiers FITS',
              ],
              correct: 0,
              explanation:
                'Les bordures de dithering ont un signal faible qui perturbe le calcul.',
            },
            {
              question:
                'Quel est l’avantage principal de traiter la nébuleuse et les étoiles séparément ?',
              options: [
                'Étirer le signal faible sans faire gonfler excessivement les étoiles',
                'Supprimer la nécessité des Flats',
                'Réduire la taille du fichier sur le disque',
              ],
              correct: 0,
              explanation:
                'Traiter séparément permet d’adapter le contraste de chaque couche.',
            },
            {
              question:
                'Quel défaut faut-il éviter sur le fond de ciel lors du traitement ?',
              options: [
                'L’écrêter au noir absolu en perdant le signal subtil',
                'Utiliser un écran calibré',
                'Sauvegarder plusieurs étapes',
              ],
              correct: 0,
              explanation:
                'Un fond écrêté à zéro efface les extensions faibles et donne un aspect artificiel.',
            },
          ] as QuizQuestion[],
          downloads: [
            {
              id: 'mod6-pdf1',
              name: 'Mémento Workflow Complet Siril & PixInsight (PDF)',
              title: 'Checklist de Traitement Astrophysique',
              sections: [
                {
                  title: '1. Linéaire & Non-Linéaire',
                  content: [
                    'Crop -> GraXpert -> SPCC -> Starless -> GHS -> Assemblage.',
                    'Préserver un léger bruit résiduel naturel sur le fond de ciel.',
                  ],
                },
                {
                  title: '2. Bonnes Pratiques de Sauvegarde',
                  content: [
                    'Conserver les fichiers empilés bruts et les étapes intermédiaires.',
                  ],
                },
              ],
            },
            {
              id: 'mod6-pdf2',
              name: 'Aide-Mémoire : Éviter les Erreurs Classiques en Traitement (PDF)',
              title: 'Aide-Mémoire : Équilibre des Couleurs, Étoiles & Contraste',
              sections: [
                {
                  title: '1. Points de Vigilance',
                  content: [
                    'Ne pas saturer un fond de ciel bruité.',
                    'Éviter de brûler le cœur des galaxies ou nébuleuses lumineuses.',
                  ],
                },
              ],
            },
            {
              id: 'mod6-pdf3',
              name: 'Fiche Rendu Final : Export Web, Impression & Partage (PDF)',
              title: 'Fiche Rendu Final : Préparer Ses Images Sans Perte de Qualité',
              sections: [
                {
                  title: '1. Contrôle Avant Export',
                  content: [
                    'Vérifier les détails dans les zones sombres et les hautes lumières à 100 %.',
                    'Archiver la version pleine résolution et préparer l’export adapté au partage.',
                  ],
                },
              ],
            },
          ] as DownloadDoc[],
        },
        en: {
          intro:
            'Master the modern Siril & PixInsight workflow from raw stack to breathtaking masterpiece.',
          slides: [
            {
              title: 'Chapter 1: Linear Stage Processing',
              subtitle: 'GraXpert AI, SPCC, and calibration',
              bullets: [
                'Process data while in the linear state before stretching.',
                'Spectrophotometric color calibration grounds star and nebula colors accurately.',
              ],
              proTip: 'Always crop dithered borders first.',
            },
            {
              title: 'Chapter 2: Star Separation & GHS Stretching',
              subtitle: 'Bringing out faint structures with controlled highlights',
              bullets: [
                'Separating stars from starless signal lets you stretch faint nebulosity without bloating stars.',
                'Generalized Hyperbolic Stretch (GHS) offers fine control over midtones and highlights.',
              ],
              proTip: 'Avoid clipping background pixels to pure black.',
            },
            {
              title: 'Chapter 3: Finishing Touches & Natural Balance',
              subtitle: 'Avoiding over-processing and preserving detail',
              bullets: [
                'Apply color saturation selectively where signal is strong rather than boosting noisy sky background.',
                'Take brief breaks and compare against intermediate states to avoid heavy-handed stretching.',
              ],
              proTip:
                'Save milestone files at each major step so you can backtrack effortlessly.',
            },
          ] as Slide[],
          courseSections: [
            {
              heading: '1. Processing Spiral Galaxies',
              body: 'Manage extreme dynamic range using GHS and highlight protection to retain core and spiral arm detail.',
              highlight: 'PixelMath Screen Blend: ~((~starless) * (~stars))',
            },
            {
              heading: '2. Step-by-Step Workflow From Stack to Final Image',
              body: 'Start from your calibrated stack, crop dithered edges, and remove sky gradients while still linear. Calibrate colors, separate stars if helpful, and apply gradual stretches before reblending stars gently.',
              highlight:
                'Quality benchmark: Natural background texture with intact star cores and faint outer detail.',
            },
          ] as LessonSection[],
          steps: [
            '1. Stack calibrated frames, crop edges, and remove gradients in linear space.',
            '2. Color-calibrate, separate stars, and stretch with GHS.',
            '3. Reblend stars and refine saturation/contrast without clipping.',
            '4. Save milestone files and export your final image.',
          ],
          quiz: [
            {
              question:
                'Why crop stacking borders before gradient extraction?',
              options: [
                'Low-signal dithered borders distort background models',
                'To make stars larger',
                'Required for FITS',
              ],
              correct: 0,
              explanation: 'Edge overlap artifacts distort background models.',
            },
            {
              question:
                'Why process starless data and stars separately during stretching?',
              options: [
                'To boost faint nebulosity without bloating stars',
                'To skip flat calibration',
                'To lower image resolution',
              ],
              correct: 0,
              explanation:
                'Separate processing gives independent control over nebula contrast and star size.',
            },
            {
              question: 'What is a common stretching mistake to avoid?',
              options: [
                'Clipping the sky background to pure black and losing faint detail',
                'Saving intermediate files',
                'Checking star roundness',
              ],
              correct: 0,
              explanation:
                'Clipping the background to black wipes out subtle outer signal and looks unnatural.',
            },
          ] as QuizQuestion[],
          downloads: [
            {
              id: 'mod6-pdf1-en',
              name: 'Complete Siril & PixInsight Workflow (PDF)',
              title: 'Processing Checklist',
              sections: [
                {
                  title: '1. Linear & Non-Linear',
                  content: [
                    'Crop -> GraXpert -> SPCC -> Starless -> GHS -> Blend.',
                    'Keep natural background grain rather than clipping to black.',
                  ],
                },
                {
                  title: '2. Milestone Saving',
                  content: [
                    'Keep raw stacks and key intermediate versions organized.',
                  ],
                },
              ],
            },
            {
              id: 'mod6-pdf2-en',
              name: 'Cheat Sheet: Avoiding Common Processing Pitfalls (PDF)',
              title: 'Field Cheat Sheet: Color, Stars & Contrast Balance',
              sections: [
                {
                  title: '1. Key Checkpoints',
                  content: [
                    'Avoid over-saturating noisy background areas.',
                    'Protect bright galaxy cores and star centers during stretching.',
                  ],
                },
              ],
            },
            {
              id: 'mod6-pdf3-en',
              name: 'Finishing Sheet: Exporting for Web, Print & Archive (PDF)',
              title: 'Finishing Sheet: Delivering Clean Final Images',
              sections: [
                {
                  title: '1. Final Checks',
                  content: [
                    'Inspect shadow and highlight detail at full resolution before finishing.',
                    'Keep a master archive alongside versions sized for sharing.',
                  ],
                },
              ],
            },
          ] as DownloadDoc[],
        },
      },
    },
    {
      id: 7,
      titleFr: 'Module Bonus : Setup Nomade & Grand Champ',
      titleEn: 'Bonus Module: Travel Setup & Widefield Milky Way',
      priceDisplay: '9,99 $',
      price: 9.99,
      descFr:
        'Voyager léger sous les ciels Bortle 1 : traqueurs nomades, règle NPF, arches de la Voie Lactée et 3 fiches PDF.',
      descEn:
        'Travel light under Bortle 1 skies: portable star trackers, NPF rule, Milky Way arches, and 3 PDF sheets.',
      image:
        'https://images.unsplash.com/photo-1522030299830-16b8d3d049fe?auto=format&fit=crop&w=900&q=80',
      links: paymentLinks.bonus,
      calculatorType: 'npf' as CalculatorType,
      content: {
        fr: {
          intro:
            'Voyagez léger et capturez la Voie Lactée sous les plus beaux ciels étoilés du monde.',
          slides: [
            {
              title: 'Chapitre 1 : Objectifs Rapides & Règle NPF',
              subtitle: 'Maîtriser le grand champ sans filé',
              bullets: [
                'Fermez votre objectif d’un cran pour éliminer la coma dans les coins.',
                'La règle NPF calcule le temps de pose maximal sur trépied fixe selon votre focale, ouverture et taille de pixel.',
              ],
              proTip:
                'Verrouillez votre bague de mise au point avec du ruban adhésif après votre focus sur étoile brillante.',
            },
            {
              title: 'Chapitre 2 : Préparer un Voyage Astro en Avion',
              subtitle: 'Sécurité des batteries & protection du matériel',
              bullets: [
                'Gardez les optiques, caméras et batteries lithium en bagage cabine.',
                'Vérifiez la capacité en Watt-heures (Wh) de chaque batterie selon la réglementation aérienne.',
              ],
              proTip:
                'Emportez un adaptateur secteur/allume-cigare et une lampe frontale à lumière rouge.',
            },
            {
              title: 'Chapitre 3 : Planifier un Panorama ou une Arche de Voie Lactée',
              subtitle: 'Anticiper l’orientation du ciel et la lumière résiduelle',
              bullets: [
                'Repérez l’azimut de la cible et l’heure où elle est la plus haute et dégagée de la brume d’horizon.',
                'En panorama multi-poses, prévoyez un chevauchement d’environ 25 à 30 % entre chaque cadre pour faciliter l’assemblage.',
              ],
              proTip:
                'Faites une pose test avec l’avant-plan et le ciel à la même exposition ou selon votre méthode de composition.',
            },
          ] as Slide[],
          courseSections: [
            {
              heading: '1. La Règle NPF pour trépieds statiques',
              body: 'La formule NPF calcule le temps de pose limite en tenant compte de l’ouverture, de la focale et de la taille des pixels.',
              highlight: 'Formule NPF : t = (35 × N + 30 × P) ÷ F',
            },
            {
              heading:
                '2. Procédure de Mise au Point Nocturne sur Objectif Photo',
              body: "Basculez l'objectif en mise au point manuelle (MF) et désactivez la stabilisation optique si elle n'est pas nécessaire sur trépied. Visez une étoile brillante ou une planète en Live View à fort grossissement, ajustez lentement jusqu'à obtenir le point le plus fin possible, puis sécurisez la bague avec un morceau d'adhésif.",
              highlight:
                'Astuce terrain : L’autofocus de nuit hésite souvent ; la mise au point manuelle avec loupe Live View est plus fiable.',
            },
          ] as LessonSection[],
          steps: [
            '1. Calculer le temps NPF dans le simulateur et régler l’intervalomètre.',
            '2. Faire la mise au point manuelle en Live View sur une étoile brillante et bloquer la bague.',
            '3. Préparer le bagage cabine avec protection anti-chocs pour l’optique.',
            '4. Vérifier la météo locale et le dégagement de l’horizon avant le départ.',
          ],
          quiz: [
            {
              question:
                'Quelle est la limite de Watt-heures (Wh) par batterie en cabine d’avion (norme IATA) ?',
              options: [
                '100 Wh maximum par batterie',
                '1000 Wh en soute',
                'Interdit en avion',
              ],
              correct: 0,
              explanation:
                'Les batteries au lithium de moins de 100 Wh sont autorisées en cabine.',
            },
            {
              question:
                'Pourquoi fermer légèrement l’ouverture d’un objectif grand champ lumineux ?',
              options: [
                'Pour améliorer la netteté et réduire la coma dans les coins',
                'Pour réduire le nombre de pixels du capteur',
                'Pour accélérer la rotation de la Terre',
              ],
              correct: 0,
              explanation:
                'Fermer d’un cran atténue les aberrations marginales des objectifs rapides.',
            },
            {
              question:
                'Quelle méthode est la plus fiable pour la mise au point de nuit sur un objectif photo ?',
              options: [
                'La mise au point manuelle avec Live View zoomé sur une étoile brillante',
                'L’autofocus continu dans le noir complet',
                'Régler la bague sur le repère infini sans vérifier',
              ],
              correct: 0,
              explanation:
                'Les butées « infini » des objectifs varient souvent : le contrôle visuel zoomé sur étoile est indispensable.',
            },
          ] as QuizQuestion[],
          downloads: [
            {
              id: 'mod7-pdf1',
              name: 'Checklist Bagage Cabine IATA & Règle NPF (PDF)',
              title: 'Checklist Officielle : Voyage & Grand Champ',
              sections: [
                {
                  title: '1. Transport & Terrain',
                  content: [
                    'Toutes les batteries Li-ion en cabine (< 100 Wh).',
                    'Vérifier la mise au point de nuit et bloquer la bague.',
                  ],
                },
                {
                  title: '2. Préparation Grand Champ',
                  content: [
                    'Calculer la pose max avec la règle NPF et vérifier la netteté dans les coins.',
                  ],
                },
              ],
            },
            {
              id: 'mod7-pdf2',
              name: 'Aide-Mémoire : Réussir une Soirée Voie Lactée Nomade (PDF)',
              title: 'Aide-Mémoire : Cadrage, Netteté & Organisation Terrain',
              sections: [
                {
                  title: '1. Étapes Clés sur Place',
                  content: [
                    'Arriver de jour pour repérer l’avant-plan et la stabilité du sol.',
                    'Prévoir des batteries de rechange au chaud avant la nuit.',
                  ],
                },
              ],
            },
            {
              id: 'mod7-pdf3',
              name: 'Fiche Panorama : Chevauchement, Horizon & Composition (PDF)',
              title: 'Fiche Panorama : Réussir l’Assemblage d’une Arche Céleste',
              sections: [
                {
                  title: '1. Composition & Prise de Vue',
                  content: [
                    'Maintenir environ 25–30 % de recouvrement entre les vues successives.',
                    'Choisir un premier plan stable et lisible même par faible luminosité.',
                  ],
                },
              ],
            },
          ] as DownloadDoc[],
        },
        en: {
          intro:
            'Travel light and capture stunning Milky Way panoramas under pristine dark skies.',
          slides: [
            {
              title: 'Chapter 1: Fast Lenses & NPF Rule',
              subtitle: 'Sharp widefield imaging',
              bullets: [
                'Stop down fast lenses by one stop to eliminate corner coma.',
                'The NPF rule estimates untracked exposure time from aperture, pixel pitch, and focal length.',
              ],
              proTip: 'Tape down your focus ring securely after focusing on a bright star.',
            },
            {
              title: 'Chapter 2: Flying With Astro Gear',
              subtitle: 'Battery rules and carry-on packing',
              bullets: [
                'Keep optics, cameras, and lithium batteries in carry-on luggage.',
                'Check battery Watt-hour (Wh) limits before traveling.',
              ],
              proTip: 'Pack a red headlamp and spare cables in a dedicated pouch.',
            },
            {
              title: 'Chapter 3: Planning Milky Way & Panorama Shots',
              subtitle: 'Timing sky visibility and overlapping frames',
              bullets: [
                'Check target azimuth and altitude so you shoot when the core or arch is well clear of low horizon haze.',
                'For panoramas, overlap frames by roughly 25–30% for reliable stitching.',
              ],
              proTip:
                'Scout your foreground and ground stability during daylight when possible.',
            },
          ] as Slide[],
          courseSections: [
            {
              heading: '1. The NPF Rule Formula',
              body: 'Calculate untracked exposure limits precisely based on optics and sensor specs.',
              highlight: 'NPF Formula: t = (35 × N + 30 × P) ÷ F',
            },
            {
              heading: '2. Step-by-Step Nighttime Lens Focusing Procedure',
              body: 'Switch the lens to manual focus (MF) and turn off stabilization when mounted on a tripod. Zoom in on Live View using a bright star, fine-tune focus to the smallest star profile, and secure the focus ring with tape.',
              highlight:
                'Field tip: Infinity hard-stops on lenses are rarely exact—always confirm on Live View.',
            },
          ] as LessonSection[],
          steps: [
            '1. Calculate your NPF exposure limit and test on a 10-second frame.',
            '2. Manual-focus on a zoomed Live View star and tape the focus ring.',
            '3. Pack fragile optics and batteries in your carry-on bag.',
            '4. Check sky clearness and horizon obstructions before heading out.',
          ],
          quiz: [
            {
              question:
                'What is the maximum Watt-hour (Wh) rating per lithium battery allowed in carry-on bags (IATA)?',
              options: [
                '100 Wh maximum per battery',
                '1000 Wh in checked bags',
                'Prohibited',
              ],
              correct: 0,
              explanation:
                'IATA allows lithium batteries under 100Wh in cabin luggage.',
            },
            {
              question: 'Why stop down a fast widefield lens slightly?',
              options: [
                'To improve corner sharpness and reduce coma',
                'To lower sensor read noise',
                'To eliminate dew completely',
              ],
              correct: 0,
              explanation:
                'Stopping down slightly improves edge aberration performance.',
            },
            {
              question:
                'What is the most reliable way to focus a camera lens at night?',
              options: [
                'Manual focus using zoomed Live View on a bright star',
                'Relying on autofocus in the dark',
                'Turning to the infinity mark without checking',
              ],
              correct: 0,
              explanation:
                'Zoomed star Live View lets you find true focus regardless of lens barrel markings.',
            },
          ] as QuizQuestion[],
          downloads: [
            {
              id: 'mod7-pdf1-en',
              name: 'Carry-On IATA Astro Travel & NPF Rule Checklist (PDF)',
              title: 'Expedition Checklist',
              sections: [
                {
                  title: '1. Transport & Field',
                  content: [
                    'Keep all Li-ion batteries in cabin (< 100 Wh).',
                    'Tape focus ring after achieving sharp focus.',
                  ],
                },
                {
                  title: '2. Widefield Planning',
                  content: [
                    'Use the NPF rule as a starting point and check corner stars.',
                  ],
                },
              ],
            },
            {
              id: 'mod7-pdf2-en',
              name: 'Cheat Sheet: Planning a Milky Way Field Session (PDF)',
              title: 'Field Cheat Sheet: Framing, Focus & Portable Gear',
              sections: [
                {
                  title: '1. On-Location Routine',
                  content: [
                    'Scout terrain in daylight and keep spare batteries warm.',
                    'Overlap panorama frames by ~25–30%.',
                  ],
                },
              ],
            },
            {
              id: 'mod7-pdf3-en',
              name: 'Panorama Sheet: Overlap, Horizon & Framing (PDF)',
              title: 'Panorama Sheet: Clean Sky & Milky Way Stitching',
              sections: [
                {
                  title: '1. Framing & Overlap',
                  content: [
                    'Keep roughly 25–30% overlap between adjacent frames.',
                    'Anchor your shot with a solid foreground subject.',
                  ],
                },
              ],
            },
          ] as DownloadDoc[],
        },
      },
    },
  ];

  const handleOpenLink = (url: string) => {
    if (url && url !== '#') {
      window.open(url, '_blank', 'noopener,noreferrer');
    }
  };

  const handleValidateVip = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleanCode = vipCode.trim().toUpperCase();
    if (!cleanCode) {
      setVipStatus('error');
      return;
    }

    setIsVerifyingCode(true);
    setVipStatus(null);

    try {
      const response = await fetch(VERIFY_CODE_ENDPOINT, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ code: cleanCode }),
      });

      if (!response.ok) {
        if (response.status === 401 || response.status === 403 || response.status === 404) {
          setVipStatus('error');
        } else {
          setVipStatus('unavailable');
        }
        return;
      }

      const data = await response.json();
      if (data?.valid && Array.isArray(data.modules)) {
        const validModules = data.modules
          .map(Number)
          .filter((n: number) => Number.isInteger(n) && n >= 1 && n <= 7);

        if (validModules.length > 0) {
          saveUnlockedModules([...unlockedModules, ...validModules]);
          setActiveAccessCode(cleanCode);
          try {
            localStorage.setItem('astroberb_access_code', cleanCode);
          } catch {
            // Ignorer
          }
          setVipStatus('success');
          setVipCode('');
          return;
        }
      }

      setVipStatus('error');
    } catch {
      setVipStatus('unavailable');
    } finally {
      setIsVerifyingCode(false);
    }
  };

  const isModuleUnlocked = (id: number) =>
    unlockedModules.map(Number).includes(Number(id));

  const openModuleDetail = (id: number, preview = false) => {
    setSelectedModuleId(id);
    setIsPreviewMode(preview);
    setCurrentSlideIndex(0);
    setSelectedAnswers({});
    setQuizSubmitted(false);
    setJustPurchasedModule(false);
    setPopupBlockedMsg(null);
    setActiveTab('module-detail');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const currentModule = modules.find((m) => m.id === selectedModuleId);

  const safeFocal = clampNumber(calcFocal, 10, 5000, 500);
  const safePixel = clampNumber(calcPixel, 0.5, 20, 3.76);
  const pixelScaleResult = ((206.265 * safePixel) / safeFocal).toFixed(2);
  let calcVerdict = currentT.calcVerdictGreat;
  const scaleNum = parseFloat(pixelScaleResult);
  if (scaleNum < 0.8) calcVerdict = currentT.calcVerdictOver;
  else if (scaleNum > 2.0) calcVerdict = currentT.calcVerdictUnder;

  const safePayloadKg = clampNumber(calcPayloadKg, 0.5, 40, 9.5);
  const safeTubeRadiusCm = clampNumber(calcTubeRadiusCm, 1, 60, 14);
  const torqueNm = (safePayloadKg * 9.81 * (safeTubeRadiusCm / 100)).toFixed(1);
  const torqueNum = parseFloat(torqueNm);
  const needsCounterweight = torqueNum > 14.5 || safePayloadKg > 12;

  const safeBortle = clampNumber(calcBortle, 1, 9, 5);
  const baseDarkSkySec =
    calcFilterBand === 'broadband' ? 180 : calcFilterBand === 'dualband' ? 300 : 360;
  const bortleFactor = Math.pow(1.42, safeBortle - 3);
  const recommendedSubSec = Math.max(
    15,
    Math.min(600, Math.round(baseDarkSkySec / bortleFactor / 15) * 15)
  );

  const safeFD = clampNumber(calcFokusFD, 1.2, 25, 4.8);
  const safeMicronStep = clampNumber(calcMicronStep, 0.2, 50, 2.5);
  const cfzMicrons = Math.round(2.68 * safeFD * safeFD);
  const recommendedSteps = Math.max(
    5,
    Math.round((cfzMicrons * 1.6) / safeMicronStep)
  );

  const safeNpfFocal = clampNumber(npfFocal, 8, 400, 24);
  const safeNpfAperture = clampNumber(npfAperture, 1.0, 22, 2.0);
  const safeNpfPixel = clampNumber(npfPixel, 0.5, 15, 3.76);
  const npfSeconds = (
    (35 * safeNpfAperture + 30 * safeNpfPixel) /
    safeNpfFocal
  ).toFixed(1);

  const activeSlides = currentModule ? currentModule.content[lang].slides : [];
  const safeSlideIndex =
    activeSlides.length > 0
      ? Math.min(currentSlideIndex, activeSlides.length - 1)
      : 0;
  const activeSlide = activeSlides[safeSlideIndex];

  const activeQuizList = currentModule ? currentModule.content[lang].quiz : [];
  const correctQuizCount = activeQuizList.reduce((acc, q, idx) => {
    return selectedAnswers[idx] === q.correct ? acc + 1 : acc;
  }, 0);

  const handleSubmitQuiz = () => {
    setQuizSubmitted(true);
    if (!currentModule || activeQuizList.length === 0) return;
    const prevBest = quizScores[currentModule.id]?.score ?? 0;
    const bestScore = Math.max(prevBest, correctQuizCount);
    const updatedScores = {
      ...quizScores,
      [currentModule.id]: { score: bestScore, total: activeQuizList.length },
    };
    setQuizScores(updatedScores);
    try {
      localStorage.setItem('astroberb_quiz_scores', JSON.stringify(updatedScores));
    } catch {
      // Ignorer
    }
  };

  const progressPercentage = Math.round((completedModules.length / 7) * 100);

  const filteredGlossary = GLOSSARY_TERMS.filter((item) => {
    const term = lang === 'fr' ? item.termFr : item.termEn;
    const def = lang === 'fr' ? item.defFr : item.defEn;
    const query = glossarySearch.toLowerCase();
    return (
      term.toLowerCase().includes(query) || def.toLowerCase().includes(query)
    );
  });

  const mediaNightClass = nightVision
    ? 'sepia hue-rotate-[-50deg] saturate-200 brightness-50'
    : '';

  const controlBorderClass = nightVision
    ? 'border-2 border-rose-200 focus:border-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white'
    : 'border-2 border-slate-100 focus:border-cyan-200 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white';

  const buttonBoundaryClass = nightVision
    ? 'border-2 border-rose-200 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white'
    : 'border-2 border-slate-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white';

  return (
    <div
      className={`min-h-screen font-sans flex flex-col justify-between transition-colors duration-300 ${
        nightVision
          ? 'bg-[#120101] text-rose-100 selection:bg-rose-600 selection:text-white'
          : 'bg-[#030712] text-slate-100 selection:bg-cyan-500 selection:text-slate-950'
      }`}
    >
      <a
        href="#main-content"
        className="sr-only focus:not-sr-only focus:fixed focus:top-3 focus:left-3 focus:z-[100] focus:px-4 focus:py-2.5 focus:rounded-xl focus:bg-cyan-400 focus:text-slate-950 focus:font-black focus:text-xs focus:shadow-2xl border-2 border-white"
      >
        {currentT.skipToMain}
      </a>

      {!fieldMode && (
        <header
          className={`border-b sticky top-0 z-50 backdrop-blur-md ${
            nightVision
              ? 'border-rose-300 bg-[#120101]/95 text-rose-100'
              : 'border-slate-300 bg-[#030712]/95'
          }`}
        >
          <div className="max-w-7xl mx-auto px-4 py-3.5 md:h-20 flex flex-col md:flex-row md:items-center md:justify-between gap-3">
            <div className="flex items-center justify-between">
              <button
                type="button"
                className={`flex items-center space-x-3 cursor-pointer group text-left rounded-2xl px-2.5 py-1.5 ${buttonBoundaryClass}`}
                onClick={() => setActiveTab('home')}
              >
                <AstroberbLogo className="w-10 h-10" />
                <span
                  className={`font-extrabold text-lg tracking-tight ${
                    nightVision
                      ? 'text-rose-200'
                      : 'bg-gradient-to-r from-white via-indigo-200 to-cyan-300 bg-clip-text text-transparent'
                  }`}
                >
                  {currentT.title}
                </span>
              </button>

              <div className="flex md:hidden items-center space-x-2">
                <button
                  type="button"
                  onClick={() => handleToggleLang(lang === 'fr' ? 'en' : 'fr')}
                  aria-label={
                    lang === 'fr'
                      ? `${lang.toUpperCase()} — Switch to English`
                      : `${lang.toUpperCase()} — Passer en français`
                  }
                  className={`px-2.5 py-1.5 rounded-xl text-xs font-bold transition ${buttonBoundaryClass} ${
                    nightVision
                      ? 'bg-rose-950 text-rose-100'
                      : 'bg-slate-900 text-slate-100'
                  }`}
                >
                  <span aria-hidden="true">🌐</span> {lang.toUpperCase()}
                </button>
                <button
                  type="button"
                  onClick={() => setNightVision(!nightVision)}
                  aria-pressed={nightVision}
                  aria-label={lang === 'fr' ? 'Mode Nuit Rouge' : 'Red Night Mode'}
                  className={`px-2.5 py-1.5 rounded-xl text-xs font-bold transition ${buttonBoundaryClass} ${
                    nightVision
                      ? 'bg-rose-900 text-white'
                      : 'bg-slate-900 text-rose-200'
                  }`}
                  title={lang === 'fr' ? 'Mode Nuit Rouge' : 'Red Night Mode'}
                >
                  <span aria-hidden="true">🔴</span>
                </button>
                <button
                  type="button"
                  onClick={() => setActiveTab('pack')}
                  className={`px-3 py-1.5 rounded-xl font-bold text-xs shadow-lg text-white ${buttonBoundaryClass} ${
                    nightVision
                      ? 'bg-rose-800'
                      : 'bg-gradient-to-r from-amber-600 via-orange-600 to-indigo-700'
                  }`}
                >
                  {currentT.packBtnShort}
                </button>
              </div>
            </div>

            <nav
              aria-label={lang === 'fr' ? 'Navigation principale' : 'Primary navigation'}
              className="flex items-center justify-center space-x-6 text-sm border-t border-slate-400 pt-2.5 md:border-t-0 md:pt-0 font-medium"
            >
              <a
                href="#catalogue"
                onClick={(e) => {
                  e.preventDefault();
                  setActiveTab('home');
                }}
                className={
                  activeTab === 'home'
                    ? `${
                        nightVision ? 'text-rose-200' : 'text-cyan-300'
                      } font-bold border-b-2 border-current pb-1 md:pb-0 md:border-b-0 transition`
                    : 'hover:opacity-90 transition underline-offset-4 hover:underline'
                }
              >
                <span aria-hidden="true">✨</span> {currentT.catalog}
              </a>
              <a
                href="#lexique"
                onClick={(e) => {
                  e.preventDefault();
                  setActiveTab('glossary');
                }}
                className={
                  activeTab === 'glossary'
                    ? `${
                        nightVision ? 'text-rose-200' : 'text-cyan-300'
                      } font-bold border-b-2 border-current pb-1 md:pb-0 md:border-b-0 transition`
                    : 'hover:opacity-90 transition underline-offset-4 hover:underline'
                }
              >
                <span aria-hidden="true">📖</span> {currentT.glossaryNav}
              </a>
              <a
                href="#acces-membre"
                onClick={(e) => {
                  e.preventDefault();
                  setVipStatus(null);
                  setActiveTab('vip');
                }}
                className={
                  activeTab === 'vip'
                    ? `${
                        nightVision ? 'text-rose-200' : 'text-cyan-300'
                      } font-bold border-b-2 border-current pb-1 md:pb-0 md:border-b-0 transition`
                    : 'hover:opacity-90 transition underline-offset-4 hover:underline'
                }
              >
                <span aria-hidden="true">🔑</span> {currentT.vipSection}
              </a>
            </nav>

            <div className="hidden md:flex items-center space-x-2.5">
              <button
                type="button"
                onClick={() => setFieldMode(true)}
                className={`px-3 py-2 rounded-xl text-xs font-bold transition flex items-center gap-1.5 ${buttonBoundaryClass} ${
                  nightVision
                    ? 'bg-rose-950 text-rose-100 hover:bg-rose-900'
                    : 'bg-cyan-950 text-cyan-100 hover:bg-cyan-900'
                }`}
                title="Mode plein écran épuré pour le terrain"
              >
                <span aria-hidden="true">🌙</span> {lang === 'fr' ? 'Mode Nomade' : 'Field Mode'}
              </button>
              <button
                type="button"
                onClick={() => setNightVision(!nightVision)}
                aria-pressed={nightVision}
                className={`px-3 py-2 rounded-xl text-xs font-bold transition flex items-center gap-1.5 ${buttonBoundaryClass} ${
                  nightVision
                    ? 'bg-rose-900 text-white'
                    : 'bg-slate-900 text-rose-200 hover:bg-slate-800'
                }`}
                title="Préserver la vision nocturne"
              >
                <span aria-hidden="true">🔴</span> {lang === 'fr' ? 'Mode Nuit' : 'Night Mode'}
              </button>
              <button
                type="button"
                onClick={() => handleToggleLang(lang === 'fr' ? 'en' : 'fr')}
                aria-label={
                  lang === 'fr'
                    ? `${lang.toUpperCase()} — Switch to English`
                    : `${lang.toUpperCase()} — Passer en français`
                }
                className={`px-3 py-2 rounded-xl text-xs font-bold transition ${buttonBoundaryClass} ${
                  nightVision
                    ? 'bg-rose-950 text-rose-100'
                    : 'bg-slate-900 text-slate-100 hover:bg-slate-800'
                }`}
              >
                <span aria-hidden="true">🌐</span> {lang.toUpperCase()}
              </button>
              <a
                href="#pack-integral"
                onClick={(e) => {
                  e.preventDefault();
                  setActiveTab('pack');
                }}
                className={`px-3.5 py-2 rounded-xl font-bold text-xs shadow-lg hover:opacity-95 transition text-white ${buttonBoundaryClass} ${
                  nightVision
                    ? 'bg-rose-800'
                    : 'bg-gradient-to-r from-amber-600 via-orange-600 to-indigo-700'
                }`}
              >
                {currentT.packBtnShort}
              </a>
            </div>
          </div>

          {unlockedModules.length > 0 && (
            <div
              className={`border-t py-2.5 px-4 ${
                nightVision
                  ? 'bg-rose-950/90 border-rose-300 text-rose-100'
                  : 'bg-gradient-to-r from-emerald-950/95 via-slate-950 to-emerald-950/95 border-emerald-300 text-emerald-100'
              }`}
            >
              <div className="max-w-7xl mx-auto flex flex-wrap items-center justify-center gap-2.5">
                <span className="text-xs font-bold mr-2 flex items-center gap-1.5">
                  <span aria-hidden="true">⭐</span> {currentT.quickAccessTitle}
                </span>
                {modules.map((m) => {
                  if (!isModuleUnlocked(m.id)) return null;
                  const isSelected =
                    activeTab === 'module-detail' && selectedModuleId === m.id;
                  const isDone = completedModules.includes(m.id);
                  return (
                    <button
                      key={m.id}
                      type="button"
                      onClick={() => openModuleDetail(m.id, false)}
                      className={`px-3.5 py-1.5 rounded-xl text-xs font-bold transition shadow-md flex items-center gap-1.5 ${buttonBoundaryClass} ${
                        isSelected
                          ? nightVision
                            ? 'bg-rose-600 text-white scale-105'
                            : 'bg-cyan-400 text-slate-950 scale-105'
                          : isDone
                          ? 'bg-emerald-700 text-white'
                          : 'bg-slate-800 hover:bg-slate-700 text-white'
                      }`}
                    >
                      <span aria-hidden="true">{isDone ? '✓' : '🚀'}</span>{' '}
                      {m.id === 7 ? 'Bonus' : `Mod. ${m.id}`}
                    </button>
                  );
                })}
                <span className="text-[11px] font-mono px-2.5 py-1 rounded-lg bg-black/70 border-2 border-slate-200 ml-1">
                  {completedModules.length}/7 ({progressPercentage}%)
                </span>
                {completedModules.length > 0 && (
                  <button
                    type="button"
                    onClick={generateCertificate}
                    className={`px-3.5 py-1.5 rounded-xl text-xs font-black shadow transition flex items-center gap-1 ${buttonBoundaryClass} ${
                      nightVision
                        ? 'bg-rose-700 hover:bg-rose-600 text-white'
                        : 'bg-amber-400 hover:bg-amber-300 text-slate-950'
                    }`}
                  >
                    <span aria-hidden="true">🏆</span> {lang === 'fr' ? 'Certificat' : 'Certificate'}
                  </button>
                )}
              </div>
            </div>
          )}
        </header>
      )}

      {fieldMode && (
        <div
          className={`p-4 border-b flex items-center justify-between sticky top-0 z-50 shadow-2xl ${
            nightVision
              ? 'bg-rose-950 border-rose-300 text-white'
              : 'bg-slate-950 border-cyan-200 text-cyan-200'
          }`}
        >
          <div className="flex items-center gap-3">
            <span aria-hidden="true" className="text-xl">🔭</span>
            <div>
              <p className="text-xs md:text-sm font-black uppercase tracking-wider">
                {lang === 'fr'
                  ? 'Astroberb — Mode Nomade Terrain'
                  : 'Astroberb Field Mode'}
              </p>
              <p className="text-[10px] text-slate-200">
                {lang === 'fr'
                  ? 'Interface épurée pour vos nuits sous les étoiles'
                  : 'Streamlined interface for observation nights'}
              </p>
            </div>
          </div>
          <div className="flex items-center gap-2.5">
            <button
              type="button"
              onClick={handleJumpToWeatherFromFieldMode}
              className={`px-3 py-1.5 rounded-xl text-xs font-bold transition ${buttonBoundaryClass} ${
                nightVision
                  ? 'bg-rose-950 text-rose-100 hover:bg-rose-900'
                  : 'bg-slate-900 text-cyan-200 hover:bg-slate-800'
              }`}
            >
              {currentT.fieldWeatherBtn}
            </button>
            <button
              type="button"
              onClick={() => setNightVision(!nightVision)}
              aria-pressed={nightVision}
              className={`px-3 py-1.5 rounded-xl text-xs font-bold transition ${buttonBoundaryClass} ${
                nightVision
                  ? 'bg-rose-900 text-white'
                  : 'bg-slate-900 text-rose-200'
              }`}
            >
              <span aria-hidden="true">🔴</span> {nightVision ? 'Mode Nuit ON' : 'Mode Nuit'}
            </button>
            <button
              type="button"
              onClick={() => setFieldMode(false)}
              className={`px-4 py-1.5 rounded-xl font-black text-xs transition shadow ${buttonBoundaryClass} ${
                nightVision
                  ? 'bg-rose-700 hover:bg-rose-600 text-white'
                  : 'bg-cyan-400 hover:bg-cyan-300 text-slate-950'
              }`}
            >
              {currentT.exitFieldMode}
            </button>
          </div>
        </div>
      )}

      {popupBlockedMsg && (
        <div className="max-w-4xl mx-auto mt-4 px-4 w-full" role="alert">
          <div className="p-4 rounded-2xl bg-amber-950 border-2 border-amber-200 text-amber-100 text-xs md:text-sm flex items-center justify-between gap-4">
            <span>⚠️ {popupBlockedMsg}</span>
            <button
              type="button"
              onClick={() => setPopupBlockedMsg(null)}
              className={`font-bold underline shrink-0 px-3 py-1 rounded-xl ${buttonBoundaryClass}`}
            >
              {currentT.closeBtn}
            </button>
          </div>
        </div>
      )}

      <main
        id="main-content"
        tabIndex={-1}
        className="max-w-7xl mx-auto px-4 py-10 flex-grow w-full focus:outline-none"
      >
        {activeTab === 'glossary' && (
          <div id="lexique" className="max-w-4xl mx-auto space-y-8">
            <div className="text-center space-y-3">
              <span
                className={`px-3 py-1 rounded-full text-xs font-extrabold uppercase tracking-widest border-2 ${
                  nightVision
                    ? 'bg-rose-900/50 text-rose-200 border-rose-200'
                    : 'bg-cyan-500/20 text-cyan-200 border-cyan-200'
                }`}
              >
                <span aria-hidden="true">📚</span> Dictionnaire Technique
              </span>
              <h1 className="text-3xl md:text-4xl font-black">
                {lang === 'fr'
                  ? 'Le Lexique Astrophotographie'
                  : 'Astrophotography Glossary'}
              </h1>
              <p
                className={`text-sm md:text-base max-w-xl mx-auto ${
                  nightVision ? 'text-rose-200' : 'text-slate-200'
                }`}
              >
                {lang === 'fr'
                  ? 'Retrouvez toutes les définitions des termes techniques utilisés dans nos masterclasses.'
                  : 'Find definitions for all technical terms used in our masterclasses.'}
              </p>
              <div className="pt-2 max-w-md mx-auto">
                <label htmlFor="glossary-search" className="sr-only">
                  {lang === 'fr' ? 'Rechercher un terme' : 'Search a term'}
                </label>
                <input
                  id="glossary-search"
                  type="text"
                  value={glossarySearch}
                  onChange={(e) => setGlossarySearch(e.target.value)}
                  placeholder={
                    lang === 'fr'
                      ? 'Rechercher un terme (ex: Backfocus, Tilt...)'
                      : 'Search a term (e.g. Backfocus, Tilt...)'
                  }
                  className={`w-full px-4 py-3 rounded-2xl bg-black text-white text-sm ${controlBorderClass}`}
                />
              </div>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {filteredGlossary.map((item, idx) => (
                <div
                  key={idx}
                  className={`p-5 rounded-3xl border space-y-2 backdrop-blur-md ${
                    nightVision
                      ? 'bg-rose-950/30 border-rose-300'
                      : 'bg-slate-900/90 border-slate-400'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <h2
                      className={`font-black text-base md:text-lg ${
                        nightVision ? 'text-rose-200' : 'text-cyan-300'
                      }`}
                    >
                      {lang === 'fr' ? item.termFr : item.termEn}
                    </h2>
                    <button
                      type="button"
                      onClick={() =>
                        openModuleDetail(
                          item.moduleRef,
                          !isModuleUnlocked(item.moduleRef)
                        )
                      }
                      className={`text-[11px] font-bold px-2.5 py-1 rounded-lg text-white transition ${buttonBoundaryClass} ${
                        nightVision
                          ? 'bg-rose-800 hover:bg-rose-700'
                          : 'bg-indigo-600 hover:bg-indigo-500'
                      }`}
                    >
                      Module {item.moduleRef} ➔
                    </button>
                  </div>
                  <p
                    className={`text-xs md:text-sm leading-relaxed ${
                      nightVision ? 'text-rose-100' : 'text-slate-200'
                    }`}
                  >
                    {lang === 'fr' ? item.defFr : item.defEn}
                  </p>
                </div>
              ))}
              {filteredGlossary.length === 0 && (
                <div className="col-span-full text-center py-12 text-slate-200 text-sm">
                  {lang === 'fr'
                    ? 'Aucun terme trouvé pour cette recherche.'
                    : 'No term found for this query.'}
                </div>
              )}
            </div>
          </div>
        )}

        {activeTab === 'home' && (
          <div id="catalogue" className="space-y-16">
            <div
              className={`text-center py-14 px-4 md:px-12 rounded-3xl border space-y-6 shadow-2xl relative overflow-hidden backdrop-blur-sm ${
                nightVision
                  ? 'bg-rose-950/30 border-rose-300'
                  : 'bg-gradient-to-b from-indigo-950/50 via-slate-900/40 to-slate-950/20 border-indigo-300'
              }`}
            >
              <h1 className="text-4xl md:text-6xl font-black tracking-tight leading-tight max-w-4xl mx-auto">
                {currentT.subtitle}
              </h1>

              <p
                className={`max-w-3xl mx-auto text-base md:text-lg leading-relaxed ${
                  nightVision ? 'text-rose-100' : 'text-slate-200'
                }`}
              >
                {currentT.heroDesc}
              </p>

              <div
                className={`max-w-5xl mx-auto p-6 md:p-8 rounded-3xl border-2 text-left space-y-6 shadow-xl ${
                  nightVision
                    ? 'bg-rose-950/40 border-rose-200'
                    : 'bg-slate-950/90 border-cyan-300'
                }`}
              >
                <div className="space-y-1.5">
                  <span
                    className={`inline-block text-xs font-extrabold uppercase tracking-widest px-3 py-1 rounded-lg border ${
                      nightVision
                        ? 'bg-rose-900/60 text-rose-200 border-rose-300'
                        : 'bg-cyan-500/20 text-cyan-200 border-cyan-300'
                    }`}
                  >
                    {currentT.founderBadge}
                  </span>
                  <h2 className="text-xl md:text-2xl font-black text-white">
                    {currentT.founderTitle}
                  </h2>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
                  <figure
                    className={`rounded-2xl overflow-hidden border-2 ${
                      nightVision ? 'border-rose-300 bg-black/70' : 'border-slate-300 bg-slate-900'
                    }`}
                  >
                    <img
                      src={FOUNDER_MEADE_PHOTO_URL}
                      alt=""
                      aria-hidden="true"
                      className={`w-full h-72 object-cover ${mediaNightClass}`}
                    />
                    <figcaption className="p-3 text-xs font-semibold text-slate-200 text-center">
                      {currentT.founderPhoto1Caption}
                    </figcaption>
                  </figure>

                  <figure
                    className={`rounded-2xl overflow-hidden border-2 ${
                      nightVision ? 'border-rose-300 bg-black/70' : 'border-slate-300 bg-slate-900'
                    }`}
                  >
                    <img
                      src={FOUNDER_CELESTRON_PHOTO_URL}
                      alt=""
                      aria-hidden="true"
                      className={`w-full h-72 object-cover ${mediaNightClass}`}
                    />
                    <figcaption className="p-3 text-xs font-semibold text-slate-200 text-center">
                      {currentT.founderPhoto2Caption}
                    </figcaption>
                  </figure>
                </div>

                <p
                  className={`text-sm md:text-base leading-relaxed ${
                    nightVision ? 'text-rose-100' : 'text-slate-100'
                  }`}
                >
                  {currentT.founderStory}
                </p>
              </div>

              <div className="max-w-5xl mx-auto pt-4 pb-2 space-y-5">
                <h2
                  className={`text-xl md:text-2xl font-black ${
                    nightVision ? 'text-rose-100' : 'text-white'
                  }`}
                >
                  {currentT.simplePathTitle}
                </h2>
                <div className="grid grid-cols-1 md:grid-cols-3 gap-4 text-left">
                  <div
                    className={`p-5 rounded-2xl border space-y-1.5 ${
                      nightVision
                        ? 'bg-rose-950/50 border-rose-300'
                        : 'bg-slate-950/90 border-cyan-300'
                    }`}
                  >
                    <h3 className="font-extrabold text-sm text-cyan-300">
                      {currentT.simpleStep1Title}
                    </h3>
                    <p className="text-xs text-slate-200 leading-relaxed">
                      {currentT.simpleStep1Desc}
                    </p>
                  </div>
                  <div
                    className={`p-5 rounded-2xl border space-y-1.5 ${
                      nightVision
                        ? 'bg-rose-950/50 border-rose-300'
                        : 'bg-slate-950/90 border-indigo-300'
                    }`}
                  >
                    <h3 className="font-extrabold text-sm text-indigo-300">
                      {currentT.simpleStep2Title}
                    </h3>
                    <p className="text-xs text-slate-200 leading-relaxed">
                      {currentT.simpleStep2Desc}
                    </p>
                  </div>
                  <div
                    className={`p-5 rounded-2xl border space-y-1.5 ${
                      nightVision
                        ? 'bg-rose-950/50 border-rose-300'
                        : 'bg-slate-950/90 border-emerald-300'
                    }`}
                  >
                    <h3 className="font-extrabold text-sm text-emerald-300">
                      {currentT.simpleStep3Title}
                    </h3>
                    <p className="text-xs text-slate-200 leading-relaxed">
                      {currentT.simpleStep3Desc}
                    </p>
                  </div>
                </div>
                <div className="pt-1">
                  <button
                    type="button"
                    onClick={() =>
                      generateAndDownloadPDF(
                        FREE_SAMPLE_PDF[lang],
                        lang === 'fr'
                          ? 'Aperçu Gratuit Astroberb'
                          : 'Astroberb Free Sample'
                      )
                    }
                    className={`px-5 py-2.5 rounded-xl bg-slate-900 hover:bg-slate-800 text-xs font-bold text-cyan-200 transition ${buttonBoundaryClass}`}
                  >
                    {currentT.freeSampleBtn}
                  </button>
                </div>
              </div>

              <div className="max-w-5xl mx-auto pt-6 pb-2">
                <h2
                  className={`text-xl md:text-2xl font-black mb-6 ${
                    nightVision ? 'text-rose-100' : 'text-white'
                  }`}
                >
                  {currentT.benefitsTitle}
                </h2>
                <div className="grid grid-cols-1 md:grid-cols-3 gap-6 text-left">
                  <div
                    className={`p-6 rounded-3xl border space-y-3 ${
                      nightVision
                        ? 'bg-rose-950/40 border-rose-300'
                        : 'bg-slate-950/85 border-cyan-300'
                    }`}
                  >
                    <div aria-hidden="true" className="text-3xl">🎯</div>
                    <h3
                      className={`font-extrabold text-base ${
                        nightVision ? 'text-rose-200' : 'text-cyan-300'
                      }`}
                    >
                      {currentT.benefit1Title}
                    </h3>
                    <p
                      className={`text-xs md:text-sm leading-relaxed ${
                        nightVision ? 'text-rose-100' : 'text-slate-200'
                      }`}
                    >
                      {currentT.benefit1Desc}
                    </p>
                  </div>
                  <div
                    className={`p-6 rounded-3xl border space-y-3 ${
                      nightVision
                        ? 'bg-rose-950/40 border-rose-300'
                        : 'bg-slate-950/85 border-indigo-300'
                    }`}
                  >
                    <div aria-hidden="true" className="text-3xl">🌌</div>
                    <h3
                      className={`font-extrabold text-base ${
                        nightVision ? 'text-rose-200' : 'text-indigo-300'
                      }`}
                    >
                      {currentT.benefit2Title}
                    </h3>
                    <p
                      className={`text-xs md:text-sm leading-relaxed ${
                        nightVision ? 'text-rose-100' : 'text-slate-200'
                      }`}
                    >
                      {currentT.benefit2Desc}
                    </p>
                  </div>
                  <div
                    className={`p-6 rounded-3xl border space-y-3 ${
                      nightVision
                        ? 'bg-rose-950/40 border-rose-300'
                        : 'bg-slate-950/85 border-emerald-300'
                    }`}
                  >
                    <div aria-hidden="true" className="text-3xl">🎨</div>
                    <h3
                      className={`font-extrabold text-base ${
                        nightVision ? 'text-rose-200' : 'text-emerald-300'
                      }`}
                    >
                      {currentT.benefit3Title}
                    </h3>
                    <p
                      className={`text-xs md:text-sm leading-relaxed ${
                        nightVision ? 'text-rose-100' : 'text-slate-200'
                      }`}
                    >
                      {currentT.benefit3Desc}
                    </p>
                  </div>
                </div>
              </div>

              <div
                className={`max-w-4xl mx-auto mt-8 p-4 md:p-6 rounded-3xl border shadow-2xl text-left space-y-4 ${
                  nightVision
                    ? 'bg-black/80 border-rose-300'
                    : 'bg-slate-950/90 border-cyan-300'
                }`}
              >
                <div className="flex items-center justify-between border-b border-slate-400 pb-3">
                  <div>
                    <span
                      className={`text-[11px] font-black uppercase tracking-widest ${
                        nightVision ? 'text-rose-300' : 'text-cyan-300'
                      }`}
                    >
                      {currentT.videoSectionBadge}
                    </span>
                    <h2 className="text-lg md:text-xl font-black text-white mt-0.5">
                      {currentT.videoSectionTitle}
                    </h2>
                  </div>
                  <span className="text-xs font-mono px-3 py-1 rounded-xl bg-slate-900 border border-slate-200 text-slate-100">
                    ✨ Logo Trailer
                  </span>
                </div>

                <div className="relative rounded-2xl overflow-hidden bg-black border-2 border-slate-200 aspect-video shadow-2xl">
                  <video
                    src={PROMO_LOGO_VIDEO_URL}
                    poster="https://images.unsplash.com/photo-1506703719100-a0f3a48c0f86?auto=format&fit=crop&w=1200&q=80"
                    controls
                    playsInline
                    preload="metadata"
                    className={`w-full h-full object-cover ${mediaNightClass}`}
                  >
                    {lang === 'fr'
                      ? 'Votre navigateur ne supporte pas la lecture de vidéos HTML5.'
                      : 'Your browser does not support HTML5 video playback.'}
                  </video>
                </div>
                <p
                  className={`text-xs md:text-sm text-center leading-relaxed ${
                    nightVision ? 'text-rose-100' : 'text-slate-200'
                  }`}
                >
                  {currentT.videoSectionSub}
                </p>
              </div>

              <div
                className={`max-w-4xl mx-auto p-4 md:p-6 rounded-3xl border shadow-2xl text-left space-y-5 ${
                  nightVision
                    ? 'bg-black/80 border-rose-300'
                    : 'bg-slate-950/90 border-cyan-300'
                }`}
              >
                <div className="relative rounded-2xl overflow-hidden bg-black border-2 border-slate-200 aspect-video shadow-2xl">
                  <video
                    src={WELCOME_VIDEO_URL}
                    poster="https://images.unsplash.com/photo-1506703719100-a0f3a48c0f86?auto=format&fit=crop&w=1200&q=80"
                    controls
                    playsInline
                    preload="metadata"
                    className={`w-full h-full object-cover ${mediaNightClass}`}
                  >
                    {lang === 'fr'
                      ? 'Votre navigateur ne supporte pas la lecture de vidéos HTML5.'
                      : 'Your browser does not support HTML5 video playback.'}
                  </video>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-3 gap-3 pt-1">
                  <div
                    className={`p-3.5 rounded-2xl border ${
                      nightVision
                        ? 'bg-rose-950/50 border-rose-300'
                        : 'bg-slate-900/90 border-slate-300'
                    }`}
                  >
                    <div
                      className={`text-xs font-black uppercase tracking-wider mb-1 ${
                        nightVision ? 'text-rose-200' : 'text-cyan-300'
                      }`}
                    >
                      <span aria-hidden="true">🔭</span> {currentT.phase1Badge}
                    </div>
                    <p className="text-xs text-slate-200 leading-relaxed">
                      {currentT.phase1Desc}
                    </p>
                  </div>

                  <div
                    className={`p-3.5 rounded-2xl border ${
                      nightVision
                        ? 'bg-rose-950/50 border-rose-300'
                        : 'bg-slate-900/90 border-slate-300'
                    }`}
                  >
                    <div
                      className={`text-xs font-black uppercase tracking-wider mb-1 ${
                        nightVision ? 'text-rose-200' : 'text-indigo-300'
                      }`}
                    >
                      <span aria-hidden="true">🌌</span> {currentT.phase2Badge}
                    </div>
                    <p className="text-xs text-slate-200 leading-relaxed">
                      {currentT.phase2Desc}
                    </p>
                  </div>

                  <div
                    className={`p-3.5 rounded-2xl border ${
                      nightVision
                        ? 'bg-rose-950/50 border-rose-300'
                        : 'bg-slate-900/90 border-slate-300'
                    }`}
                  >
                    <div
                      className={`text-xs font-black uppercase tracking-wider mb-1 ${
                        nightVision ? 'text-rose-200' : 'text-emerald-300'
                      }`}
                    >
                      <span aria-hidden="true">🎨</span> {currentT.phase3Badge}
                    </div>
                    <p className="text-xs text-slate-200 leading-relaxed">
                      {currentT.phase3Desc}
                    </p>
                  </div>
                </div>
              </div>

              <div
                className={`max-w-4xl mx-auto p-6 md:p-8 rounded-3xl border shadow-xl text-left flex flex-col md:flex-row items-center gap-6 backdrop-blur-md ${
                  nightVision
                    ? 'bg-rose-950/40 border-rose-300'
                    : 'bg-gradient-to-r from-slate-900 via-indigo-950/40 to-slate-900 border-cyan-300'
                }`}
              >
                <div className="w-24 h-24 shrink-0 rounded-2xl bg-black border-2 border-cyan-200 flex items-center justify-center shadow-2xl relative overflow-hidden group">
                  <div className="absolute inset-0 bg-cyan-500/10 animate-pulse" />
                  <span aria-hidden="true" className="text-5xl group-hover:scale-110 transition-transform duration-300">
                    🔭
                  </span>
                </div>
                <div className="space-y-2">
                  <h2
                    className={`text-lg md:text-xl font-black ${
                      nightVision ? 'text-rose-200' : 'text-cyan-300'
                    }`}
                  >
                    {currentT.originStoryTitle}
                  </h2>
                  <p
                    className={`text-xs md:text-sm leading-relaxed ${
                      nightVision ? 'text-rose-100' : 'text-slate-200'
                    }`}
                  >
                    {currentT.originStoryText}
                  </p>
                </div>
              </div>

              <div className="pt-2 flex flex-col sm:flex-row justify-center items-center gap-4">
                <button
                  type="button"
                  onClick={() => handleOpenLink(paymentLinks.packIntegral.stripe)}
                  className={`w-full sm:w-auto px-8 py-4 rounded-2xl font-extrabold text-sm flex items-center justify-center gap-2.5 transition shadow-xl ${buttonBoundaryClass} ${
                    nightVision
                      ? 'bg-rose-700 text-white hover:bg-rose-600'
                      : 'bg-gradient-to-r from-indigo-600 via-indigo-700 to-cyan-700 text-white'
                  }`}
                >
                  <span aria-hidden="true">💳</span> {currentT.buyPackFull} ({currentT.buyStripe})
                </button>
                <button
                  type="button"
                  onClick={() => handleOpenLink(paymentLinks.packIntegral.paypal)}
                  className={`w-full sm:w-auto px-8 py-4 rounded-2xl font-extrabold text-sm flex items-center justify-center gap-2.5 transition shadow-xl ${buttonBoundaryClass} ${
                    nightVision
                      ? 'bg-rose-800 text-white hover:bg-rose-700'
                      : 'bg-cyan-700 hover:bg-cyan-600 text-white'
                  }`}
                >
                  <span aria-hidden="true">🅿️</span> {currentT.buyPackFull} ({currentT.buyPayPal})
                </button>
              </div>

              <div className="max-w-3xl mx-auto pt-2 space-y-2">
                <p className="text-[11px] font-bold uppercase tracking-wider text-slate-200">
                  {currentT.reassuranceTitle}
                </p>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 text-xs text-slate-100">
                  <div className="px-3 py-2 rounded-xl bg-black/70 border border-slate-300">
                    {currentT.reassurance1}
                  </div>
                  <div className="px-3 py-2 rounded-xl bg-black/70 border border-slate-300">
                    {currentT.reassurance2}
                  </div>
                  <div className="px-3 py-2 rounded-xl bg-black/70 border border-slate-300">
                    {currentT.reassurance3}
                  </div>
                </div>
              </div>

              {!isModuleUnlocked(1) && (
                <div className="pt-2">
                  <button
                    type="button"
                    onClick={() => openModuleDetail(1, true)}
                    className={`px-6 py-2.5 rounded-xl bg-slate-900 hover:bg-slate-800 text-xs font-bold text-cyan-200 transition ${buttonBoundaryClass}`}
                  >
                    {currentT.freePreviewBtn}
                  </button>
                </div>
              )}

              <div className="pt-3 flex flex-col items-center gap-1.5">
                <span
                  className={`text-xs font-semibold ${
                    nightVision ? 'text-rose-200' : 'text-amber-300'
                  }`}
                >
                  {currentT.trustBadge}
                </span>
                <span
                  className={`text-xs ${
                    nightVision ? 'text-rose-200' : 'text-slate-200'
                  }`}
                >
                  {currentT.taxNotice}
                </span>
              </div>
            </div>

            <section
              id="meteo-astro-gps"
              aria-labelledby="astro-weather-heading"
              className={`p-6 md:p-8 rounded-3xl border-2 space-y-6 shadow-2xl ${
                nightVision
                  ? 'bg-rose-950/30 border-rose-200'
                  : 'bg-slate-900/95 border-cyan-200'
              }`}
            >
              <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 border-b border-slate-400 pb-4">
                <div className="space-y-1">
                  <h2 id="astro-weather-heading" className="text-xl md:text-2xl font-black text-white">
                    {currentT.weatherSectionTitle}
                  </h2>
                  <p className="text-xs md:text-sm text-slate-200 max-w-2xl">
                    {currentT.weatherSectionSub}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={handleLocateDeviceGps}
                  disabled={weatherLoading}
                  className={`px-4 py-2.5 rounded-xl text-xs font-black transition shrink-0 ${buttonBoundaryClass} ${
                    nightVision
                      ? 'bg-rose-700 hover:bg-rose-600 text-white'
                      : 'bg-cyan-400 hover:bg-cyan-300 text-slate-950'
                  }`}
                >
                  {currentT.weatherUseGpsBtn}
                </button>
              </div>

              <form onSubmit={handleSearchPlaceByName} className="grid grid-cols-1 sm:grid-cols-4 gap-3 items-end">
                <div>
                  <label htmlFor="gps-place-input" className="block text-xs font-bold mb-1">
                    {currentT.weatherPlaceLabel}
                  </label>
                  <input
                    id="gps-place-input"
                    type="text"
                    value={gpsPlaceInput}
                    onChange={(e) => setGpsPlaceInput(e.target.value)}
                    className={`w-full px-3.5 py-2.5 rounded-xl bg-black text-white text-xs font-semibold ${controlBorderClass}`}
                  />
                </div>
                <div>
                  <label htmlFor="gps-lat-input" className="block text-xs font-bold mb-1">
                    {currentT.weatherLatLabel}
                  </label>
                  <input
                    id="gps-lat-input"
                    type="number"
                    step="0.0001"
                    min="-90"
                    max="90"
                    value={gpsLatInput}
                    onWheel={(e) => e.currentTarget.blur()}
                    onChange={(e) => setGpsLatInput(e.target.value)}
                    className={`w-full px-3.5 py-2.5 rounded-xl bg-black text-white font-mono text-xs ${controlBorderClass}`}
                  />
                </div>
                <div>
                  <label htmlFor="gps-lon-input" className="block text-xs font-bold mb-1">
                    {currentT.weatherLonLabel}
                  </label>
                  <input
                    id="gps-lon-input"
                    type="number"
                    step="0.0001"
                    min="-180"
                    max="180"
                    value={gpsLonInput}
                    onWheel={(e) => e.currentTarget.blur()}
                    onChange={(e) => setGpsLonInput(e.target.value)}
                    className={`w-full px-3.5 py-2.5 rounded-xl bg-black text-white font-mono text-xs ${controlBorderClass}`}
                  />
                </div>
                <div>
                  <button
                    type="submit"
                    disabled={weatherLoading}
                    className={`w-full py-2.5 px-4 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-black transition ${buttonBoundaryClass}`}
                  >
                    {weatherLoading
                      ? lang === 'fr'
                        ? 'Chargement...'
                        : 'Loading...'
                      : currentT.weatherUpdateBtn}
                  </button>
                </div>
              </form>

              {weatherError && (
                <p role="alert" className="text-xs text-rose-300 font-bold">
                  ⚠️ {weatherError}
                </p>
              )}

              {weatherData && (
                <div className="space-y-6">
                  <div className="grid grid-cols-2 md:grid-cols-6 gap-3">
                    <div className="p-3.5 rounded-2xl bg-black/75 border border-slate-300 space-y-1">
                      <div className="text-[11px] text-slate-300 font-semibold">
                        {currentT.weatherSunsetLabel}
                      </div>
                      <div className="text-base font-mono font-black text-amber-300">
                        {weatherData.sunsetStr}
                      </div>
                    </div>
                    <div className="p-3.5 rounded-2xl bg-black/75 border border-cyan-300 space-y-1">
                      <div className="text-[11px] text-cyan-200 font-bold">
                        {currentT.weatherAstroDuskLabel}
                      </div>
                      <div className="text-base font-mono font-black text-cyan-300">
                        {weatherData.astroDuskStr}
                      </div>
                    </div>
                    <div className="p-3.5 rounded-2xl bg-black/75 border border-cyan-300 space-y-1">
                      <div className="text-[11px] text-cyan-200 font-bold">
                        {currentT.weatherAstroDawnLabel}
                      </div>
                      <div className="text-base font-mono font-black text-cyan-300">
                        {weatherData.astroDawnStr}
                      </div>
                    </div>
                    <div className="p-3.5 rounded-2xl bg-black/75 border border-slate-300 space-y-1">
                      <div className="text-[11px] text-slate-300 font-semibold">
                        {currentT.weatherSunriseLabel}
                      </div>
                      <div className="text-base font-mono font-black text-amber-300">
                        {weatherData.sunriseStr}
                      </div>
                    </div>
                    <div className="p-3.5 rounded-2xl bg-black/75 border border-indigo-300 space-y-1">
                      <div className="text-[11px] text-indigo-200 font-bold">
                        {currentT.weatherMoonLabel}
                      </div>
                      <div className="text-sm font-black text-white">
                        {weatherData.moonIlluminationPct}%
                      </div>
                      <div className="text-[10px] text-slate-200 leading-tight">
                        {lang === 'fr'
                          ? weatherData.moonPhaseLabelFr
                          : weatherData.moonPhaseLabelEn}
                      </div>
                    </div>
                    <div className="p-3.5 rounded-2xl bg-black/75 border border-emerald-300 space-y-1">
                      <div className="text-[11px] text-emerald-200 font-bold">
                        {currentT.weatherClarityLabel}
                      </div>
                      <div className="text-sm font-black text-emerald-300">
                        {weatherData.currentClarityScore}% • {weatherData.currentSeeingArcsec}&quot;
                      </div>
                      <div className="text-[10px] text-slate-200 leading-tight">
                        {lang === 'fr'
                          ? weatherData.currentClarityLabelFr
                          : weatherData.currentClarityLabelEn}
                      </div>
                    </div>
                  </div>

                  <div className="p-4 rounded-2xl bg-black/75 border border-slate-300 text-xs text-slate-100 space-y-2">
                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                      <span className="font-bold text-cyan-300">
                        📍 {weatherData.placeName} ({weatherData.lat.toFixed(2)}°,{' '}
                        {weatherData.lon.toFixed(2)}°)
                      </span>
                      <span className="font-semibold text-emerald-300">
                        🔭 {lang === 'fr' ? weatherData.seeingVerdictFr : weatherData.seeingVerdictEn}
                      </span>
                    </div>
                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pt-1 border-t border-slate-700">
                      <span>
                        💧 {lang === 'fr' ? weatherData.dewAlertFr : weatherData.dewAlertEn}
                      </span>
                      <span>
                        💨 {lang === 'fr' ? weatherData.windAlertFr : weatherData.windAlertEn}
                      </span>
                    </div>
                  </div>

                  <div className="space-y-3">
                    <h3 className="text-sm font-black text-white">
                      {currentT.weatherHourlyTitle}
                    </h3>
                    <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-6 gap-2.5">
                      {weatherData.hours.map((hr, idx) => (
                        <div
                          key={idx}
                          className="p-3 rounded-2xl bg-black/80 border border-slate-300 space-y-1 text-xs"
                        >
                          <div className="font-mono font-black text-cyan-300">
                            {hr.time}
                          </div>
                          <div className="font-bold text-white">
                            ☁️ {hr.cloudCover}%{' '}
                            <span className="text-[10px] font-normal text-slate-300">
                              (B:{hr.cloudLow}% / H:{hr.cloudHigh}%)
                            </span>
                          </div>
                          <div className="text-emerald-300 font-semibold">
                            🔭 Seeing est. : {hr.seeingArcsec}&quot;
                          </div>
                          <div className="text-slate-200">
                            🌡️ {hr.tempC}°C • 💧 {hr.humidity}%
                          </div>
                          <div className="text-[11px] text-slate-300">
                            💨 {hr.windKmh} km/h
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>

                  <div className="space-y-3">
                    <h3 className="text-sm font-black text-amber-300">
                      {currentT.weatherTargetsTitle}
                    </h3>
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                      {recommendedTargets.map((target) => (
                        <div
                          key={target.id}
                          className="p-4 rounded-2xl bg-black/75 border border-slate-300 space-y-1 text-xs"
                        >
                          <div className="flex items-center justify-between gap-2">
                            <span className="font-black text-white">
                              ✨ {lang === 'fr' ? target.nameFr : target.nameEn}
                            </span>
                            <span className="font-mono text-[11px] px-2 py-0.5 rounded bg-slate-900 border border-slate-400 text-cyan-200">
                              {target.catalog}
                            </span>
                          </div>
                          <div className="text-indigo-200 font-semibold">
                            {lang === 'fr' ? target.typeFr : target.typeEn} •{' '}
                            {lang === 'fr' ? target.statusLabelFr : target.statusLabelEn}
                          </div>
                          <p className="text-slate-200 leading-relaxed">
                            {lang === 'fr' ? target.filterTipFr : target.filterTipEn}
                          </p>
                        </div>
                      ))}
                    </div>
                  </div>
                </div>
              )}
            </section>

            {unlockedModules.length > 0 && (
              <div
                className={`p-6 rounded-3xl border space-y-3 ${
                  nightVision
                    ? 'bg-rose-950/25 border-rose-300'
                    : 'bg-slate-900/90 border-slate-300'
                }`}
              >
                <div className="flex items-center justify-between text-xs md:text-sm font-bold">
                  <span>
                    <span aria-hidden="true">📈</span> {currentT.progressLabel} {completedModules.length} / 7{' '}
                    {lang === 'fr' ? 'modules validés' : 'modules completed'}
                  </span>
                  <span className="text-cyan-300 font-mono">
                    {progressPercentage}%
                  </span>
                </div>
                <div
                  role="progressbar"
                  aria-valuenow={progressPercentage}
                  aria-valuemin={0}
                  aria-valuemax={100}
                  aria-label={currentT.progressLabel}
                  className="w-full h-3 rounded-full bg-black/80 overflow-hidden border-2 border-slate-200"
                >
                  <div
                    className={`h-full transition-all duration-500 ${
                      nightVision
                        ? 'bg-rose-500'
                        : 'bg-gradient-to-r from-cyan-400 to-emerald-400'
                    }`}
                    style={{ width: `${progressPercentage}%` }}
                  />
                </div>
              </div>
            )}

            <div id="modules" className="space-y-8">
              <div
                className={`flex flex-col md:flex-row md:items-end justify-between gap-4 border-b pb-4 ${
                  nightVision ? 'border-rose-300' : 'border-slate-400'
                }`}
              >
                <div>
                  <span
                    className={`text-xs font-extrabold uppercase tracking-widest ${
                      nightVision ? 'text-rose-300' : 'text-cyan-300'
                    }`}
                  >
                    {lang === 'fr' ? 'Programme Complet' : 'Full Curriculum'}
                  </span>
                  <h2 className="text-2xl md:text-3xl font-black mt-1">
                    {lang === 'fr'
                      ? "Les 7 Modules d'Expertise & Offre Intégrale"
                      : 'The 7 Expert Modules & Full Bundle'}
                  </h2>
                </div>
                <p
                  className={`text-xs max-w-md ${
                    nightVision ? 'text-rose-200' : 'text-slate-200'
                  }`}
                >
                  {lang === 'fr'
                    ? 'Choisissez vos modules à la carte ou optez pour le Pack Intégral pour tout débloquer instantanément.'
                    : 'Choose modules individually or select the Full Bundle to unlock everything instantly.'}
                </p>
              </div>

              <div
                className={`max-w-4xl mx-auto p-4 md:p-6 rounded-3xl border shadow-2xl text-left space-y-4 ${
                  nightVision
                    ? 'bg-black/80 border-rose-300'
                    : 'bg-slate-950/90 border-cyan-300'
                }`}
              >
                <div className="flex items-center justify-between border-b border-slate-400 pb-3">
                  <div>
                    <span
                      className={`text-[11px] font-black uppercase tracking-widest ${
                        nightVision ? 'text-rose-300' : 'text-cyan-300'
                      }`}
                    >
                      {currentT.modulesVideoBadge}
                    </span>
                    <h3 className="text-lg md:text-xl font-black text-white mt-0.5">
                      {currentT.modulesVideoTitle}
                    </h3>
                  </div>
                  <span className="text-xs font-mono px-3 py-1 rounded-xl bg-slate-900 border border-slate-200 text-slate-100">
                    🔭 Modules Preview
                  </span>
                </div>

                <div className="relative rounded-2xl overflow-hidden bg-black border-2 border-slate-200 aspect-video shadow-2xl">
                  <video
                    src={PROMO_MODULES_VIDEO_URL}
                    poster="https://images.unsplash.com/photo-1451187580459-43490279c0fa?auto=format&fit=crop&w=1200&q=80"
                    controls
                    playsInline
                    preload="metadata"
                    className={`w-full h-full object-cover ${mediaNightClass}`}
                  >
                    {lang === 'fr'
                      ? 'Votre navigateur ne supporte pas la lecture de vidéos HTML5.'
                      : 'Your browser does not support HTML5 video playback.'}
                  </video>
                </div>
                <p
                  className={`text-xs md:text-sm text-center leading-relaxed ${
                    nightVision ? 'text-rose-100' : 'text-slate-200'
                  }`}
                >
                  {currentT.modulesVideoSub}
                </p>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6 pt-4">
                {modules.map((mod) => {
                  const unlocked = isModuleUnlocked(mod.id);
                  const isDone = completedModules.includes(mod.id);
                  const bestQuiz = quizScores[mod.id];
                  return (
                    <div
                      key={mod.id}
                      onClick={() => {
                        if (unlocked) openModuleDetail(mod.id, false);
                      }}
                      className={`group relative border-2 rounded-3xl overflow-hidden flex flex-col justify-between transition-all duration-300 shadow-xl backdrop-blur-md hover:shadow-[0_0_30px_rgba(6,182,212,0.35)] hover:border-cyan-200 ${
                        nightVision
                          ? 'bg-rose-950/25 border-rose-300'
                          : 'bg-slate-900/90 border-slate-300'
                      } ${
                        unlocked
                          ? 'cursor-pointer hover:-translate-y-1'
                          : 'hover:-translate-y-1'
                      }`}
                    >
                      <div className="absolute inset-0 bg-[radial-gradient(ellipse_at_center,_var(--tw-gradient-stops))] from-cyan-400/10 via-transparent to-transparent opacity-0 group-hover:opacity-100 transition-opacity duration-500 pointer-events-none" />

                      <div>
                        <div className="h-52 overflow-hidden relative">
                          <img
                            src={mod.image}
                            alt=""
                            aria-hidden="true"
                            className={`w-full h-full object-cover group-hover:scale-110 transition duration-700 opacity-90 ${mediaNightClass}`}
                          />
                          <div className="absolute inset-0 bg-gradient-to-t from-black/85 via-transparent to-transparent" />

                          <div className="absolute bottom-3 right-3 px-3.5 py-1.5 rounded-xl bg-indigo-700 backdrop-blur-md shadow-lg flex items-center gap-2 text-white border border-indigo-200">
                            <span className="font-black text-sm text-cyan-200">
                              {mod.priceDisplay}
                            </span>
                          </div>

                          {isDone && (
                            <span className="absolute top-3 right-3 px-3 py-1 rounded-xl bg-emerald-700 text-white font-bold text-xs shadow-lg border border-emerald-200">
                              ✓ {lang === 'fr' ? 'Terminé' : 'Completed'}
                            </span>
                          )}
                          {!isDone && unlocked && (
                            <span className="absolute top-3 right-3 px-3 py-1 rounded-xl bg-cyan-700 text-white font-bold text-xs shadow-lg border border-cyan-200">
                              🔓 {lang === 'fr' ? 'Débloqué' : 'Unlocked'}
                            </span>
                          )}
                          {!unlocked && (
                            <span className="absolute bottom-3 left-3 px-2.5 py-1 rounded-lg bg-black/90 text-[11px] font-semibold text-slate-100 border border-slate-200">
                              {currentT.lockedBadge}
                            </span>
                          )}
                        </div>

                        <div className="p-6 space-y-3 relative z-10">
                          <h3 className="font-bold text-lg leading-snug group-hover:text-cyan-300 transition-colors">
                            {lang === 'fr' ? mod.titleFr : mod.titleEn}
                          </h3>
                          <p
                            className={`text-sm leading-relaxed ${
                              nightVision ? 'text-rose-200' : 'text-slate-200'
                            }`}
                          >
                            {lang === 'fr' ? mod.descFr : mod.descEn}
                          </p>
                          {bestQuiz && (
                            <div className="text-[11px] font-mono text-emerald-300 pt-1">
                              📝 {currentT.quizBestScore}
                              {bestQuiz.score}/{bestQuiz.total}
                            </div>
                          )}
                        </div>
                      </div>

                      <div className="p-6 pt-0 flex flex-col gap-2.5 relative z-10">
                        {unlocked ? (
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              openModuleDetail(mod.id, false);
                            }}
                            className={`w-full py-3.5 rounded-xl font-black text-xs shadow-lg transition text-center uppercase tracking-wider flex items-center justify-center gap-2 ${buttonBoundaryClass} ${
                              nightVision
                                ? 'bg-rose-700 text-white hover:bg-rose-600'
                                : 'bg-gradient-to-r from-emerald-400 to-cyan-400 text-slate-950'
                            }`}
                          >
                            <span aria-hidden="true">▶️</span> {currentT.accessCourse}
                          </button>
                        ) : (
                          <>
                            <div className="grid grid-cols-2 gap-2.5">
                              <button
                                type="button"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  handleOpenLink(mod.links.stripe);
                                }}
                                className={`py-3 px-2 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-xs font-bold text-white shadow-md text-center transition flex items-center justify-center gap-1 ${buttonBoundaryClass}`}
                              >
                                <span aria-hidden="true">💳</span> {currentT.buyStripe}
                              </button>
                              <button
                                type="button"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  handleOpenLink(mod.links.paypal);
                                }}
                                className={`py-3 px-2 rounded-xl bg-cyan-700 hover:bg-cyan-600 text-xs font-bold text-white shadow-md text-center transition flex items-center justify-center gap-1 ${buttonBoundaryClass}`}
                              >
                                <span aria-hidden="true">🅿️</span> {currentT.buyPayPal}
                              </button>
                            </div>
                            {mod.id === 1 && (
                              <button
                                type="button"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  openModuleDetail(1, true);
                                }}
                                className={`w-full py-2 rounded-xl bg-slate-950 hover:bg-slate-800 text-[11px] font-bold text-cyan-200 transition ${buttonBoundaryClass}`}
                              >
                                {currentT.freePreviewBtn}
                              </button>
                            )}
                          </>
                        )}
                      </div>
                    </div>
                  );
                })}

                <div className="group relative border-2 border-amber-200 rounded-3xl overflow-hidden flex flex-col justify-between transition-all duration-300 shadow-2xl bg-gradient-to-b from-amber-950/40 via-slate-900 to-slate-950 hover:scale-105 hover:shadow-[0_0_35px_rgba(245,158,11,0.4)]">
                  <div className="absolute inset-0 bg-[radial-gradient(ellipse_at_center,_var(--tw-gradient-stops))] from-amber-400/15 via-transparent to-transparent opacity-0 group-hover:opacity-100 transition-opacity duration-500 pointer-events-none" />

                  <div>
                    <div className="h-52 overflow-hidden relative bg-slate-950 flex items-center justify-center p-6 text-center">
                      <div className="absolute inset-0 bg-[radial-gradient(ellipse_at_top,_var(--tw-gradient-stops))] from-amber-500/20 via-transparent to-transparent" />
                      <div className="relative space-y-2">
                        <span className="px-3 py-1 rounded-xl bg-amber-400 text-slate-950 text-xs font-black uppercase tracking-widest shadow border border-amber-100">
                          Offre 7-en-1
                        </span>
                        <div className="text-3xl font-black text-white pt-2 group-hover:text-amber-300 transition-colors">
                          Pack Intégral
                        </div>
                        <div className="flex items-center justify-center gap-3 pt-1">
                          <span className="text-2xl font-black text-cyan-300">
                            49,99 $ CAD
                          </span>
                        </div>
                      </div>
                    </div>

                    <div className="p-6 space-y-3 relative z-10">
                      <h3 className="font-bold text-lg leading-snug text-amber-200">
                        {lang === 'fr'
                          ? 'Accès Complet à Tous les Modules'
                          : 'Full Access to All Modules'}
                      </h3>
                      <p className="text-sm text-slate-200 leading-relaxed">
                        {lang === 'fr'
                          ? 'Débloquez instantanément les 7 masterclasses, les 6 simulateurs interactifs, les 21 fiches PDF A4 imprimables, le quiz et le certificat.'
                          : 'Instantly unlock all 7 masterclasses, 6 interactive calculators, 21 printable A4 PDF sheets, quizzes, and your certificate.'}
                      </p>
                    </div>
                  </div>

                  <div className="p-6 pt-0 flex flex-col gap-2.5 relative z-10">
                    <div className="grid grid-cols-2 gap-2.5">
                      <button
                        type="button"
                        onClick={() =>
                          handleOpenLink(paymentLinks.packIntegral.stripe)
                        }
                        className={`py-3 px-2 rounded-xl bg-amber-400 hover:bg-amber-300 text-xs font-black text-slate-950 shadow-md text-center transition flex items-center justify-center gap-1 ${buttonBoundaryClass}`}
                      >
                        <span aria-hidden="true">💳</span> {currentT.buyStripe}
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          handleOpenLink(paymentLinks.packIntegral.paypal)
                        }
                        className={`py-3 px-2 rounded-xl bg-cyan-700 hover:bg-cyan-600 text-xs font-bold text-white shadow-md text-center transition flex items-center justify-center gap-1 ${buttonBoundaryClass}`}
                      >
                        <span aria-hidden="true">🅿️</span> {currentT.buyPayPal}
                      </button>
                    </div>
                  </div>
                </div>
              </div>
            </div>

            <div className="space-y-6 pt-6">
              <h2 className="text-2xl font-black text-center">
                {currentT.testimonialsTitle}
              </h2>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                <div
                  className={`p-6 rounded-3xl border space-y-3 ${
                    nightVision
                      ? 'bg-rose-950/25 border-rose-300'
                      : 'bg-slate-900/90 border-slate-300'
                  }`}
                >
                  <p
                    className={`italic text-sm leading-relaxed ${
                      nightVision ? 'text-rose-100' : 'text-slate-200'
                    }`}
                  >
                    {currentT.t1}
                  </p>
                  <div className="text-xs font-bold text-cyan-300">
                    {currentT.t1Author}
                  </div>
                </div>
                <div
                  className={`p-6 rounded-3xl border space-y-3 ${
                    nightVision
                      ? 'bg-rose-950/25 border-rose-300'
                      : 'bg-slate-900/90 border-slate-300'
                  }`}
                >
                  <p
                    className={`italic text-sm leading-relaxed ${
                      nightVision ? 'text-rose-100' : 'text-slate-200'
                    }`}
                  >
                    {currentT.t2}
                  </p>
                  <div className="text-xs font-bold text-cyan-300">
                    {currentT.t2Author}
                  </div>
                </div>
              </div>
            </div>

            <div id="questions-frequentes" className="space-y-4 pt-6 max-w-3xl mx-auto">
              <h2 className="text-2xl font-black text-center">
                {currentT.faqTitle}
              </h2>
              {[
                { q: currentT.faq1Q, a: currentT.faq1A },
                { q: currentT.faq2Q, a: currentT.faq2A },
                { q: currentT.faq3Q, a: currentT.faq3A },
              ].map((faq, idx) => {
                const isOpen = openFaqIndex === idx;
                return (
                  <div
                    key={idx}
                    className={`rounded-2xl overflow-hidden transition ${
                      nightVision
                        ? 'bg-rose-950/30'
                        : 'bg-slate-900/90'
                    }`}
                  >
                    <button
                      type="button"
                      aria-expanded={isOpen}
                      onClick={() => setOpenFaqIndex(isOpen ? null : idx)}
                      className={`w-full p-4 rounded-2xl text-left font-bold text-sm md:text-base flex justify-between items-center ${buttonBoundaryClass}`}
                    >
                      <span>{faq.q}</span>
                      <span aria-hidden="true">{isOpen ? '−' : '+'}</span>
                    </button>
                    {isOpen && (
                      <div
                        className={`p-4 text-xs md:text-sm leading-relaxed border-x border-b rounded-b-2xl ${
                          nightVision
                            ? 'border-rose-300 text-rose-100 bg-rose-950/20'
                            : 'border-slate-300 text-slate-200 bg-slate-950/70'
                        }`}
                      >
                        {faq.a}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          </div>
        )}

        {activeTab === 'module-detail' && currentModule && activeSlide && (
          <div
            className={`max-w-4xl mx-auto space-y-12 border-2 rounded-3xl p-6 md:p-12 shadow-2xl backdrop-blur-md ${
              nightVision
                ? 'bg-rose-950/25 border-rose-300'
                : 'bg-slate-900/95 border-slate-300'
            }`}
          >
            {isPreviewMode && !isModuleUnlocked(currentModule.id) && (
              <div className="p-6 rounded-2xl bg-gradient-to-r from-amber-950/90 via-indigo-950/90 to-slate-900 border-2 border-amber-200 space-y-4">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                  <span className="text-xs font-black uppercase tracking-widest text-amber-300">
                    {currentT.previewBannerTitle}
                  </span>
                  <span className="text-xs font-bold text-cyan-200">
                    {currentModule.priceDisplay} CAD (ou Pack 7-en-1 à 49.99$
                    CAD)
                  </span>
                </div>
                <p className="text-xs md:text-sm text-slate-100 leading-relaxed">
                  {currentT.previewBannerDesc}
                </p>
                <div className="flex flex-wrap gap-3">
                  <button
                    type="button"
                    onClick={() => handleOpenLink(currentModule.links.stripe)}
                    className={`px-5 py-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-bold shadow ${buttonBoundaryClass}`}
                  >
                    <span aria-hidden="true">💳</span> {currentT.buyStripe} ({currentModule.priceDisplay} CAD)
                  </button>
                  <button
                    type="button"
                    onClick={() => handleOpenLink(currentModule.links.paypal)}
                    className={`px-5 py-2.5 rounded-xl bg-cyan-700 hover:bg-cyan-600 text-white text-xs font-bold shadow ${buttonBoundaryClass}`}
                  >
                    <span aria-hidden="true">🅿️</span> {currentT.buyPayPal} ({currentModule.priceDisplay} CAD)
                  </button>
                  <button
                    type="button"
                    onClick={() => setActiveTab('pack')}
                    className={`px-5 py-2.5 rounded-xl bg-amber-400 hover:bg-amber-300 text-slate-950 text-xs font-black shadow ${buttonBoundaryClass}`}
                  >
                    {currentT.buyPackFull}
                  </button>
                </div>
              </div>
            )}

            {justPurchasedModule && activeAccessCode && (
              <div className="p-5 rounded-2xl bg-emerald-950/90 border-2 border-emerald-200 text-emerald-100 text-sm flex flex-col sm:flex-row items-center justify-between gap-3 shadow-lg">
                <div className="flex flex-wrap items-center gap-2">
                  <span>{currentT.paymentConfirmedModule}</span>
                  <span className="font-mono font-black text-white bg-black/70 px-3 py-1 rounded-lg border border-emerald-200">
                    {activeAccessCode}
                  </span>
                  <button
                    type="button"
                    onClick={() => handleCopyCode(activeAccessCode)}
                    className={`px-3 py-1 rounded-lg bg-emerald-700 text-white text-xs font-bold ${buttonBoundaryClass}`}
                  >
                    {copiedCode === activeAccessCode
                      ? currentT.copiedBtn
                      : currentT.copyBtn}
                  </button>
                </div>
                <button
                  type="button"
                  onClick={() => setJustPurchasedModule(false)}
                  className={`text-xs underline opacity-90 hover:opacity-100 px-3 py-1 rounded-xl ${buttonBoundaryClass}`}
                >
                  {currentT.closeBtn}
                </button>
              </div>
            )}

            <div className="flex flex-wrap items-center justify-between gap-3">
              <button
                type="button"
                onClick={() => setActiveTab('home')}
                className={`px-4 py-2 rounded-xl text-xs font-bold transition flex items-center gap-1.5 ${buttonBoundaryClass} ${
                  nightVision
                    ? 'bg-rose-900 text-white'
                    : 'bg-slate-800 text-cyan-200 hover:bg-slate-700'
                }`}
              >
                {currentT.backToCatalog}
              </button>
              {isModuleUnlocked(currentModule.id) && (
                <div className="flex flex-wrap items-center gap-2">
                  {activeAccessCode && (
                    <button
                      type="button"
                      onClick={() => handleCopyCode(activeAccessCode)}
                      className={`text-xs font-mono px-3 py-1.5 rounded-xl bg-black/70 hover:bg-black/90 transition ${buttonBoundaryClass}`}
                    >
                      🔑 {activeAccessCode} (
                      {copiedCode === activeAccessCode
                        ? currentT.copiedBtn
                        : currentT.copyBtn}
                      )
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => toggleCompleteModule(currentModule.id)}
                    className={`px-4 py-2 rounded-xl text-xs font-bold transition ${buttonBoundaryClass} ${
                      completedModules.includes(currentModule.id)
                        ? 'bg-emerald-700 text-white'
                        : 'bg-slate-800 text-slate-100 hover:bg-slate-700'
                    }`}
                  >
                    {completedModules.includes(currentModule.id)
                      ? currentT.markIncomplete
                      : currentT.markComplete}
                  </button>
                </div>
              )}
            </div>

            <div className="space-y-3 border-b border-slate-400 pb-6">
              <span
                className={`inline-block text-xs font-extrabold uppercase tracking-widest px-3 py-1 rounded-lg border ${
                  nightVision
                    ? 'bg-rose-900/60 text-rose-200 border-rose-300'
                    : 'bg-indigo-500/20 text-indigo-200 border-indigo-200'
                }`}
              >
                {currentT.interactiveModule}
              </span>
              <h1 className="text-2xl md:text-4xl font-black leading-tight">
                {lang === 'fr' ? currentModule.titleFr : currentModule.titleEn}
              </h1>
              <p
                className={`text-base md:text-lg leading-relaxed ${
                  nightVision ? 'text-rose-100' : 'text-slate-200'
                }`}
              >
                {currentModule.content[lang].intro}
              </p>
            </div>

            <div className="space-y-4">
              <div className="flex items-center justify-between">
                <h2 className="text-lg font-bold flex items-center gap-2">
                  <span aria-hidden="true">🎬</span> {currentT.studioHeader}
                </h2>
                <span className="text-xs font-mono px-3 py-1 rounded-lg bg-black/70 border border-slate-200">
                  {lang === 'fr' ? 'Chapitre' : 'Chapter'} {safeSlideIndex + 1}{' '}
                  / {activeSlides.length}
                </span>
              </div>

              <div className="rounded-3xl bg-black/70 border-2 border-slate-300 p-6 md:p-10 shadow-2xl space-y-6">
                <div className="space-y-1">
                  <h3 className="text-xl md:text-2xl font-black text-white">
                    {activeSlide.title}
                  </h3>
                  <p
                    className={`text-xs md:text-sm font-semibold ${
                      nightVision ? 'text-rose-300' : 'text-cyan-300'
                    }`}
                  >
                    {activeSlide.subtitle}
                  </p>
                </div>

                <ul className="space-y-3">
                  {activeSlide.bullets.map((b, i) => (
                    <li
                      key={i}
                      className="flex items-start gap-3.5 bg-slate-900/90 border border-slate-300 p-4 rounded-2xl text-sm md:text-base leading-relaxed"
                    >
                      <span
                        aria-hidden="true"
                        className={`font-bold mt-0.5 ${
                          nightVision ? 'text-rose-300' : 'text-cyan-300'
                        }`}
                      >
                        ✦
                      </span>
                      <span>{b}</span>
                    </li>
                  ))}
                </ul>

                <div
                  className={`p-4 rounded-2xl border text-xs md:text-sm leading-relaxed ${
                    nightVision
                      ? 'bg-rose-950/70 border-rose-300 text-rose-100'
                      : 'bg-indigo-950/60 border-indigo-200 text-indigo-100'
                  }`}
                >
                  <strong className="block mb-1 font-extrabold">
                    {currentT.proTipLabel}
                  </strong>
                  {activeSlide.proTip}
                </div>

                <div className="flex items-center justify-between pt-2">
                  <button
                    type="button"
                    disabled={safeSlideIndex === 0}
                    onClick={() =>
                      setCurrentSlideIndex((prev) => Math.max(0, prev - 1))
                    }
                    className={`px-5 py-2.5 rounded-xl bg-slate-800 hover:bg-slate-700 disabled:opacity-40 text-xs font-bold transition ${buttonBoundaryClass}`}
                  >
                    {currentT.prevSlide}
                  </button>
                  <div className="flex gap-2">
                    {activeSlides.map((_, idx) => (
                      <button
                        key={idx}
                        type="button"
                        aria-label={`${lang === 'fr' ? 'Chapitre' : 'Chapter'} ${idx + 1}`}
                        aria-current={safeSlideIndex === idx ? 'true' : undefined}
                        disabled={
                          isPreviewMode &&
                          !isModuleUnlocked(currentModule.id) &&
                          idx > 0
                        }
                        onClick={() => setCurrentSlideIndex(idx)}
                        className={`w-4 h-4 rounded-full transition border-2 ${
                          safeSlideIndex === idx
                            ? nightVision
                              ? 'bg-rose-400 border-white scale-125'
                              : 'bg-cyan-400 border-white scale-125'
                            : 'bg-slate-700 border-white'
                        }`}
                      />
                    ))}
                  </div>
                  <button
                    type="button"
                    disabled={
                      (isPreviewMode && !isModuleUnlocked(currentModule.id)) ||
                      safeSlideIndex === activeSlides.length - 1
                    }
                    onClick={() =>
                      setCurrentSlideIndex((prev) =>
                        Math.min(activeSlides.length - 1, prev + 1)
                      )
                    }
                    className={`px-5 py-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-500 disabled:opacity-40 text-xs font-bold text-white transition ${buttonBoundaryClass}`}
                  >
                    {isPreviewMode && !isModuleUnlocked(currentModule.id)
                      ? '🔒 Chapitre 2'
                      : currentT.nextSlide}
                  </button>
                </div>
              </div>
            </div>

            {currentModule.calculatorType === 'sampling' && (
              <div className="space-y-5 bg-black/70 border-2 border-cyan-200 p-6 md:p-8 rounded-3xl shadow-xl">
                <h2 className="text-lg font-bold flex items-center gap-2">
                  {currentT.calcTitle}
                </h2>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <label htmlFor="calc-focal" className="block text-xs font-bold mb-1.5">
                      {currentT.calcFocalLabel}
                    </label>
                    <input
                      id="calc-focal"
                      type="number"
                      min="10"
                      max="5000"
                      value={calcFocal}
                      onWheel={(e) => e.currentTarget.blur()}
                      onChange={(e) => setCalcFocal(Number(e.target.value))}
                      className={`w-full px-4 py-3 rounded-2xl bg-black text-white font-mono text-sm ${controlBorderClass}`}
                    />
                  </div>
                  <div>
                    <label htmlFor="calc-pixel" className="block text-xs font-bold mb-1.5">
                      {currentT.calcPixelLabel}
                    </label>
                    <input
                      id="calc-pixel"
                      type="number"
                      step="0.01"
                      min="0.5"
                      max="20"
                      value={calcPixel}
                      onWheel={(e) => e.currentTarget.blur()}
                      onChange={(e) => setCalcPixel(Number(e.target.value))}
                      className={`w-full px-4 py-3 rounded-2xl bg-black text-white font-mono text-sm ${controlBorderClass}`}
                    />
                  </div>
                </div>
                <div className="p-5 rounded-2xl bg-black/80 border-2 border-cyan-200 text-center space-y-2">
                  <div className="text-sm font-bold">
                    {currentT.calcResult}
                    <span className="text-2xl font-black text-cyan-300 font-mono ml-2">
                      {pixelScaleResult} &quot;/pixel
                    </span>
                  </div>
                  <p className="text-xs font-bold text-emerald-300 max-w-xl mx-auto leading-relaxed">
                    {calcVerdict}
                  </p>
                </div>
              </div>
            )}

            {currentModule.calculatorType === 'torque' && (
              <div className="space-y-5 bg-black/70 border-2 border-cyan-200 p-6 md:p-8 rounded-3xl shadow-xl">
                <h2 className="text-lg font-bold flex items-center gap-2">
                  {currentT.calcTorqueTitle}
                </h2>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <label htmlFor="calc-payload" className="block text-xs font-bold mb-1.5">
                      {currentT.calcPayloadLabel}
                    </label>
                    <input
                      id="calc-payload"
                      type="number"
                      step="0.5"
                      min="0.5"
                      max="40"
                      value={calcPayloadKg}
                      onWheel={(e) => e.currentTarget.blur()}
                      onChange={(e) => setCalcPayloadKg(Number(e.target.value))}
                      className={`w-full px-4 py-3 rounded-2xl bg-black text-white font-mono text-sm ${controlBorderClass}`}
                    />
                  </div>
                  <div>
                    <label htmlFor="calc-radius" className="block text-xs font-bold mb-1.5">
                      {currentT.calcRadiusLabel}
                    </label>
                    <input
                      id="calc-radius"
                      type="number"
                      step="1"
                      min="1"
                      max="60"
                      value={calcTubeRadiusCm}
                      onWheel={(e) => e.currentTarget.blur()}
                      onChange={(e) =>
                        setCalcTubeRadiusCm(Number(e.target.value))
                      }
                      className={`w-full px-4 py-3 rounded-2xl bg-black text-white font-mono text-sm ${controlBorderClass}`}
                    />
                  </div>
                </div>
                <div className="p-5 rounded-2xl bg-black/80 border-2 border-cyan-200 text-center space-y-2">
                  <div className="text-sm font-bold">
                    {currentT.calcTorqueResult}
                    <span className="text-2xl font-black text-cyan-300 font-mono ml-2">
                      {torqueNm} N·m
                    </span>
                  </div>
                  <p
                    className={`text-xs font-bold ${
                      needsCounterweight ? 'text-amber-300' : 'text-emerald-300'
                    }`}
                  >
                    {needsCounterweight
                      ? currentT.calcTorqueHigh
                      : currentT.calcTorqueOk}
                  </p>
                </div>
              </div>
            )}

            {currentModule.calculatorType === 'exposure' && (
              <div className="space-y-5 bg-black/70 border-2 border-cyan-200 p-6 md:p-8 rounded-3xl shadow-xl">
                <h2 className="text-lg font-bold flex items-center gap-2">
                  {currentT.calcExpTitle}
                </h2>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <label htmlFor="calc-bortle" className="block text-xs font-bold mb-1.5">
                      {currentT.calcBortleLabel} (Bortle {safeBortle})
                    </label>
                    <input
                      id="calc-bortle"
                      type="range"
                      min="1"
                      max="9"
                      value={safeBortle}
                      onChange={(e) => setCalcBortle(Number(e.target.value))}
                      className={`w-full h-3 rounded-lg bg-slate-800 accent-cyan-400 mt-3 cursor-pointer ${controlBorderClass}`}
                    />
                  </div>
                  <div>
                    <label htmlFor="calc-filter" className="block text-xs font-bold mb-1.5">
                      {currentT.calcFilterLabel}
                    </label>
                    <select
                      id="calc-filter"
                      value={calcFilterBand}
                      onChange={(e) =>
                        setCalcFilterBand(
                          e.target.value as 'broadband' | 'dualband' | 'sho'
                        )
                      }
                      className={`w-full px-4 py-3 rounded-2xl bg-black text-white text-xs font-bold ${controlBorderClass}`}
                    >
                      <option value="broadband">{currentT.filterBroadband}</option>
                      <option value="dualband">{currentT.filterDualband}</option>
                      <option value="sho">{currentT.filterSho}</option>
                    </select>
                  </div>
                </div>
                <div className="p-5 rounded-2xl bg-black/80 border-2 border-cyan-200 text-center space-y-2">
                  <div className="text-sm font-bold">
                    {currentT.calcExpResult}
                    <span className="text-2xl font-black text-cyan-300 font-mono ml-2">
                      {recommendedSubSec} sec
                    </span>
                  </div>
                  <p className="text-xs text-emerald-300 font-bold">
                    {currentT.calcExpAdvice}
                  </p>
                </div>
              </div>
            )}

            {currentModule.calculatorType === 'focus' && (
              <div className="space-y-5 bg-black/70 border-2 border-cyan-200 p-6 md:p-8 rounded-3xl shadow-xl">
                <h2 className="text-lg font-bold flex items-center gap-2">
                  {currentT.calcFocusTitle}
                </h2>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <label htmlFor="calc-fd" className="block text-xs font-bold mb-1.5">
                      {currentT.calcFocusFDLabel}
                    </label>
                    <input
                      id="calc-fd"
                      type="number"
                      step="0.1"
                      min="1.2"
                      max="25"
                      value={calcFokusFD}
                      onWheel={(e) => e.currentTarget.blur()}
                      onChange={(e) => setCalcFokusFD(Number(e.target.value))}
                      className={`w-full px-4 py-3 rounded-2xl bg-black text-white font-mono text-sm ${controlBorderClass}`}
                    />
                  </div>
                  <div>
                    <label htmlFor="calc-step" className="block text-xs font-bold mb-1.5">
                      {currentT.calcFocusStepLabel}
                    </label>
                    <input
                      id="calc-step"
                      type="number"
                      step="0.1"
                      min="0.2"
                      max="50"
                      value={calcMicronStep}
                      onWheel={(e) => e.currentTarget.blur()}
                      onChange={(e) =>
                        setCalcMicronStep(Number(e.target.value))
                      }
                      className={`w-full px-4 py-3 rounded-2xl bg-black text-white font-mono text-sm ${controlBorderClass}`}
                    />
                  </div>
                </div>
                <div className="p-5 rounded-2xl bg-black/80 border-2 border-cyan-200 text-center space-y-2">
                  <div className="text-sm font-bold">
                    {currentT.calcFocusResult}
                    <span className="text-2xl font-black text-cyan-300 font-mono ml-2">
                      {cfzMicrons} µm
                    </span>
                  </div>
                  <p className="text-xs font-bold text-emerald-300">
                    {currentT.calcFocusAdvice}
                    <span className="font-mono text-white underline ml-1">
                      ~{recommendedSteps} steps
                    </span>
                  </p>
                </div>
              </div>
            )}

            {currentModule.calculatorType === 'compare' && (
              <div className="space-y-4 bg-black/70 border-2 border-cyan-200 p-6 md:p-8 rounded-3xl shadow-xl">
                <h2 className="text-lg font-bold">
                  {currentT.calcCompareTitle}
                </h2>
                <div className="relative h-64 md:h-80 rounded-2xl overflow-hidden border-2 border-slate-100 select-none">
                  <img
                    src="https://images.unsplash.com/photo-1543722530-d2c3201371e7?auto=format&fit=crop&w=1000&q=80"
                    alt={lang === 'fr' ? 'Rendu final après traitement GraXpert, SPCC et GHS' : 'Final image after GraXpert, SPCC, and GHS processing'}
                    className={`w-full h-full object-cover saturate-150 contrast-125 ${mediaNightClass}`}
                  />
                  <div
                    className="absolute inset-y-0 left-0 overflow-hidden border-r-2 border-cyan-200"
                    style={{ width: `${compareSlider}%` }}
                  >
                    <img
                      src="https://images.unsplash.com/photo-1543722530-d2c3201371e7?auto=format&fit=crop&w=1000&q=80"
                      alt={lang === 'fr' ? 'Image brute linéaire avant étirement et traitement' : 'Raw linear stack before stretching and processing'}
                      className={`w-full h-full object-cover brightness-[0.18] contrast-75 saturate-0 ${mediaNightClass}`}
                    />
                  </div>
                  <span className="absolute top-3 left-3 px-2.5 py-1 rounded bg-black/90 border border-slate-200 text-[10px] font-bold text-slate-100">
                    {lang === 'fr'
                      ? 'AVANT : Brute Linéaire'
                      : 'BEFORE: Linear Stack'}
                  </span>
                  <span className="absolute top-3 right-3 px-2.5 py-1 rounded bg-cyan-400 text-[10px] font-black text-slate-950">
                    {lang === 'fr'
                      ? 'APRÈS : GraXpert + SPCC + GHS'
                      : 'AFTER: GraXpert + SPCC + GHS'}
                  </span>
                </div>
                <label htmlFor="compare-range" className="sr-only">
                  {currentT.calcCompareTitle}
                </label>
                <input
                  id="compare-range"
                  type="range"
                  min="5"
                  max="95"
                  value={compareSlider}
                  onChange={(e) => setCompareSlider(Number(e.target.value))}
                  className={`w-full h-3 rounded-lg bg-slate-800 accent-cyan-400 cursor-ew-resize ${controlBorderClass}`}
                />
              </div>
            )}

            {currentModule.calculatorType === 'npf' && (
              <div className="space-y-5 bg-black/70 border-2 border-cyan-200 p-6 md:p-8 rounded-3xl shadow-xl">
                <h2 className="text-lg font-bold">{currentT.calcNpfTitle}</h2>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                  <div>
                    <label htmlFor="npf-focal" className="block text-xs font-bold mb-1.5">
                      {currentT.calcNpfFocalLabel}
                    </label>
                    <input
                      id="npf-focal"
                      type="number"
                      min="8"
                      max="400"
                      value={npfFocal}
                      onWheel={(e) => e.currentTarget.blur()}
                      onChange={(e) => setNpfFocal(Number(e.target.value))}
                      className={`w-full px-4 py-3 rounded-2xl bg-black text-white font-mono text-sm ${controlBorderClass}`}
                    />
                  </div>
                  <div>
                    <label htmlFor="npf-aperture" className="block text-xs font-bold mb-1.5">
                      {currentT.calcNpfApertureLabel}
                    </label>
                    <input
                      id="npf-aperture"
                      type="number"
                      step="0.2"
                      min="1.0"
                      max="22"
                      value={npfAperture}
                      onWheel={(e) => e.currentTarget.blur()}
                      onChange={(e) => setNpfAperture(Number(e.target.value))}
                      className={`w-full px-4 py-3 rounded-2xl bg-black text-white font-mono text-sm ${controlBorderClass}`}
                    />
                  </div>
                  <div>
                    <label htmlFor="npf-pixel" className="block text-xs font-bold mb-1.5">
                      {currentT.calcPixelLabel}
                    </label>
                    <input
                      id="npf-pixel"
                      type="number"
                      step="0.1"
                      min="0.5"
                      max="15"
                      value={npfPixel}
                      onWheel={(e) => e.currentTarget.blur()}
                      onChange={(e) => setNpfPixel(Number(e.target.value))}
                      className={`w-full px-4 py-3 rounded-2xl bg-black text-white font-mono text-sm ${controlBorderClass}`}
                    />
                  </div>
                </div>
                <div className="p-5 rounded-2xl bg-black/80 border-2 border-cyan-200 text-center space-y-1">
                  <div className="text-sm font-bold">
                    {currentT.calcNpfResult}
                    <span className="text-2xl font-black text-cyan-300 font-mono ml-2">
                      {npfSeconds} sec
                    </span>
                  </div>
                </div>
              </div>
            )}

            {isModuleUnlocked(currentModule.id) && (
              <>
                <div className="space-y-4">
                  <h2 className="text-lg font-bold flex items-center gap-2">
                    <span aria-hidden="true">📚</span> {currentT.fullCourseTitle}
                  </h2>
                  <div className="space-y-4">
                    {currentModule.content[lang].courseSections.map(
                      (sec, idx) => (
                        <div
                          key={idx}
                          className="p-6 rounded-3xl bg-black/70 border border-slate-300 space-y-3"
                        >
                          <h3 className="font-black text-base md:text-lg text-white">
                            {sec.heading}
                          </h3>
                          <p
                            className={`text-sm md:text-base leading-relaxed ${
                              nightVision ? 'text-rose-100' : 'text-slate-200'
                            }`}
                          >
                            {sec.body}
                          </p>
                          {sec.highlight && (
                            <div
                              className={`p-3.5 rounded-xl font-mono text-xs md:text-sm font-bold border ${
                                nightVision
                                  ? 'bg-rose-950/70 border-rose-200 text-rose-200'
                                  : 'bg-cyan-950/70 border-cyan-200 text-cyan-200'
                              }`}
                            >
                              ⚡ {sec.highlight}
                            </div>
                          )}
                        </div>
                      )
                    )}
                  </div>
                </div>

                <div className="space-y-4">
                  <h2 className="text-lg font-bold flex items-center gap-2">
                    <span aria-hidden="true">✅</span> {currentT.tutorialSteps}
                  </h2>
                  <div className="p-6 rounded-3xl bg-black/70 border border-slate-300 space-y-3">
                    {currentModule.content[lang].steps.map((step, idx) => (
                      <div
                        key={idx}
                        className="flex items-start gap-3 p-3 rounded-2xl bg-slate-900/90 border border-slate-300 text-sm md:text-base"
                      >
                        <span aria-hidden="true" className="text-emerald-300 font-black">✔</span>
                        <span>{step}</span>
                      </div>
                    ))}
                  </div>
                </div>

                <div className="space-y-5 bg-black/70 border-2 border-indigo-200 p-6 md:p-8 rounded-3xl shadow-xl">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <h2 className="text-lg font-bold flex items-center gap-2">
                      {currentT.quizTitle}
                    </h2>
                    <div className="flex items-center gap-2">
                      {quizScores[currentModule.id] && (
                        <span className="px-3 py-1 rounded-xl bg-slate-900 border border-slate-200 text-slate-100 text-xs font-mono">
                          {currentT.quizBestScore}
                          {quizScores[currentModule.id].score}/
                          {quizScores[currentModule.id].total}
                        </span>
                      )}
                      {quizSubmitted && (
                        <span className="px-3.5 py-1 rounded-xl bg-emerald-500/20 border border-emerald-200 text-emerald-200 text-xs font-black">
                          {currentT.quizScore} {correctQuizCount} /{' '}
                          {activeQuizList.length}
                        </span>
                      )}
                    </div>
                  </div>

                  <div className="space-y-6">
                    {activeQuizList.map((q, qIdx) => (
                      <div
                        key={qIdx}
                        className="p-5 rounded-2xl bg-slate-900/90 border border-slate-300 space-y-3"
                      >
                        <p className="font-bold text-sm md:text-base">
                          {qIdx + 1}. {q.question}
                        </p>
                        <div className="space-y-2">
                          {q.options.map((opt, oIdx) => {
                            const isSelected = selectedAnswers[qIdx] === oIdx;
                            const isCorrect = q.correct === oIdx;
                            let btnStyle =
                              'bg-black/70 border-2 border-slate-100 hover:border-cyan-200';
                            if (quizSubmitted) {
                              if (isCorrect) {
                                btnStyle =
                                  'bg-emerald-950/90 border-2 border-white text-emerald-100 font-bold';
                              } else if (isSelected && !isCorrect) {
                                btnStyle =
                                  'bg-rose-950/90 border-2 border-white text-rose-100';
                              }
                            } else if (isSelected) {
                              btnStyle =
                                'bg-indigo-700/70 border-2 border-white text-white font-bold';
                            }

                            return (
                              <button
                                key={oIdx}
                                type="button"
                                disabled={quizSubmitted}
                                onClick={() =>
                                  setSelectedAnswers((prev) => ({
                                    ...prev,
                                    [qIdx]: oIdx,
                                  }))
                                }
                                className={`w-full text-left p-3.5 rounded-xl text-xs md:text-sm transition flex items-center justify-between focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white ${btnStyle}`}
                              >
                                <span>{opt}</span>
                                {quizSubmitted && isCorrect && <span aria-hidden="true">✓</span>}
                              </button>
                            );
                          })}
                        </div>

                        {quizSubmitted && (
                          <div className="p-3.5 rounded-2xl bg-black/80 border border-slate-300 text-xs leading-relaxed">
                            <strong
                              className={
                                selectedAnswers[qIdx] === q.correct
                                  ? 'text-emerald-300'
                                  : 'text-rose-300'
                              }
                            >
                              {selectedAnswers[qIdx] === q.correct
                                ? currentT.correctAnswer
                                : currentT.wrongAnswer}
                            </strong>{' '}
                            {q.explanation}
                          </div>
                        )}
                      </div>
                    ))}
                  </div>

                  <div className="flex justify-end">
                    {!quizSubmitted ? (
                      <button
                        type="button"
                        onClick={handleSubmitQuiz}
                        className={`px-6 py-3 rounded-xl bg-gradient-to-r from-indigo-600 to-cyan-700 text-white font-black text-xs uppercase tracking-wider shadow-lg ${buttonBoundaryClass}`}
                      >
                        {currentT.quizSubmit}
                      </button>
                    ) : (
                      <button
                        type="button"
                        onClick={() => {
                          setSelectedAnswers({});
                          setQuizSubmitted(false);
                        }}
                        className={`px-6 py-3 rounded-xl bg-slate-800 hover:bg-slate-700 text-white font-bold text-xs ${buttonBoundaryClass}`}
                      >
                        {currentT.quizRetry}
                      </button>
                    )}
                  </div>
                </div>

                <div className="space-y-4">
                  <h2 className="text-lg font-bold flex items-center gap-2">
                    <span aria-hidden="true">📄</span> {currentT.resourcesPdf}
                  </h2>
                  <div className="grid grid-cols-1 gap-4">
                    {currentModule.content[lang].downloads.map((doc) => (
                      <div
                        key={doc.id}
                        className="p-6 rounded-3xl bg-black/70 border border-slate-300 flex flex-col sm:flex-row sm:items-center justify-between gap-5 shadow-xl"
                      >
                        <div className="space-y-1.5">
                          <span className="text-[10px] uppercase tracking-wider px-2.5 py-1 rounded-lg bg-cyan-500/20 text-cyan-200 border border-cyan-200 font-extrabold">
                            {currentT.pdfBadge}
                          </span>
                          <h3 className="font-bold text-sm md:text-base leading-snug pt-1">
                            {doc.name}
                          </h3>
                        </div>
                        <button
                          type="button"
                          onClick={() =>
                            generateAndDownloadPDF(
                              doc,
                              lang === 'fr'
                                ? currentModule.titleFr
                                : currentModule.titleEn
                            )
                          }
                          className={`shrink-0 py-3.5 px-6 rounded-xl bg-gradient-to-r from-indigo-600 to-cyan-700 text-white font-black text-xs flex items-center justify-center gap-2 transition hover:opacity-95 shadow-lg ${buttonBoundaryClass}`}
                        >
                          <span aria-hidden="true">📥</span> {currentT.generatePdfBtn}
                        </button>
                      </div>
                    ))}
                  </div>
                </div>
              </>
            )}
          </div>
        )}

        {activeTab === 'success' && (
          <div className="max-w-2xl mx-auto bg-slate-900 border-2 border-emerald-200 rounded-3xl p-8 md:p-12 text-center space-y-6 shadow-2xl">
            <div aria-hidden="true" className="w-20 h-20 rounded-3xl bg-emerald-500/20 border-2 border-emerald-200 flex items-center justify-center mx-auto text-4xl">
              ✨
            </div>
            <span className="inline-block px-3.5 py-1 rounded-full bg-emerald-500/20 text-emerald-200 border border-emerald-200 text-xs font-extrabold uppercase tracking-widest">
              {currentT.successBadge}
            </span>
            <div className="space-y-2">
              <h1 className="text-3xl md:text-4xl font-black text-white">
                {currentT.successTitle}
              </h1>
              <p className="text-slate-200 text-sm md:text-base max-w-lg mx-auto">
                {currentT.successDesc}
              </p>
            </div>

            {activeAccessCode && (
              <div className="p-5 rounded-2xl bg-black/80 border-2 border-cyan-200 space-y-3">
                <p className="text-xs text-slate-200 font-semibold">
                  {currentT.backupCodeNotice}
                </p>
                <div className="flex items-center justify-center gap-3">
                  <span className="text-xl font-mono font-black text-cyan-300 tracking-widest">
                    {activeAccessCode}
                  </span>
                  <button
                    type="button"
                    onClick={() => handleCopyCode(activeAccessCode)}
                    className={`px-3.5 py-1.5 rounded-xl bg-cyan-400 text-slate-950 text-xs font-black ${buttonBoundaryClass}`}
                  >
                    {copiedCode === activeAccessCode
                      ? currentT.copiedBtn
                      : currentT.copyBtn}
                  </button>
                </div>
              </div>
            )}

            <div className="space-y-3 pt-2 max-w-md mx-auto">
              <label htmlFor="success-student-name" className="sr-only">
                {currentT.certNamePlaceholder}
              </label>
              <input
                id="success-student-name"
                type="text"
                value={studentName}
                onChange={(e) => handleSaveStudentName(e.target.value)}
                placeholder={currentT.certNamePlaceholder}
                className={`w-full px-4 py-3 rounded-xl bg-black text-white text-center text-sm ${controlBorderClass}`}
              />
              <button
                type="button"
                onClick={generateCertificate}
                className={`w-full px-8 py-4 rounded-2xl bg-amber-400 hover:bg-amber-300 text-slate-950 font-black text-sm shadow-lg transition ${buttonBoundaryClass}`}
              >
                {currentT.certTitle}
              </button>
            </div>

            <div className="pt-2">
              <button
                type="button"
                onClick={() => setActiveTab('home')}
                className={`text-xs font-bold text-cyan-300 hover:underline px-3 py-1.5 rounded-xl ${buttonBoundaryClass}`}
              >
                {currentT.viewUnlocked}
              </button>
            </div>
          </div>
        )}

        {activeTab === 'pack' && (
          <div id="pack-integral" className="max-w-xl mx-auto bg-slate-900 border-2 border-amber-200 rounded-3xl p-8 md:p-10 text-center space-y-6 shadow-2xl">
            <span className="inline-block px-3.5 py-1 rounded-full bg-amber-500/20 text-amber-200 border border-amber-200 text-xs font-extrabold uppercase tracking-widest">
              7 Modules + 6 Simulateurs + 21 PDF
            </span>
            <h1 className="text-3xl font-black text-white">
              {currentT.packTitle}
            </h1>
            <p className="text-slate-200 text-sm leading-relaxed">
              {currentT.packDesc}
            </p>
            <div className="space-y-1">
              <div className="flex items-center justify-center gap-3">
                <span className="text-4xl md:text-5xl font-black text-cyan-300">
                  49,99 $ CAD
                </span>
              </div>
            </div>
            <div className="flex flex-col sm:flex-row gap-3">
              <button
                type="button"
                onClick={() => handleOpenLink(paymentLinks.packIntegral.stripe)}
                className={`flex-1 py-4 rounded-2xl bg-gradient-to-r from-indigo-600 to-cyan-700 font-extrabold text-white text-sm shadow-lg hover:opacity-95 transition ${buttonBoundaryClass}`}
              >
                {currentT.payCardStripe}
              </button>
              <button
                type="button"
                onClick={() => handleOpenLink(paymentLinks.packIntegral.paypal)}
                className={`flex-1 py-4 rounded-2xl bg-cyan-700 hover:bg-cyan-600 font-extrabold text-white text-sm shadow-lg transition ${buttonBoundaryClass}`}
              >
                {currentT.payWithPaypal}
              </button>
            </div>
            <p className="text-xs text-slate-200">{currentT.taxNotice}</p>
          </div>
        )}

        {activeTab === 'vip' && (
          <div id="acces-membre" className="max-w-lg mx-auto bg-slate-900 border-2 border-slate-300 rounded-3xl p-8 md:p-10 shadow-2xl space-y-6">
            <h1 className="text-2xl font-bold text-center">
              <span aria-hidden="true">🔑</span> {currentT.vipSection}
            </h1>
            <p className="text-xs md:text-sm text-slate-200 text-center leading-relaxed">
              {currentT.vipDesc}
            </p>
            <p className="text-[11px] text-slate-300 text-center leading-relaxed">
              {currentT.multiDeviceNote}
            </p>
            <form onSubmit={handleValidateVip} className="space-y-4">
              <label htmlFor="vip-code-input" className="sr-only">
                {currentT.vipPlaceholder}
              </label>
              <input
                id="vip-code-input"
                type="text"
                value={vipCode}
                onChange={(e) => setVipCode(e.target.value)}
                placeholder={currentT.vipPlaceholder}
                disabled={isVerifyingCode}
                className={`w-full px-5 py-3.5 rounded-2xl bg-slate-950 text-white font-mono text-center uppercase tracking-widest disabled:opacity-50 ${controlBorderClass}`}
              />
              <button
                type="submit"
                disabled={isVerifyingCode}
                className={`w-full py-3.5 rounded-2xl bg-gradient-to-r from-indigo-600 to-cyan-700 font-bold text-white text-sm shadow-lg hover:opacity-95 transition disabled:opacity-50 ${buttonBoundaryClass}`}
              >
                {isVerifyingCode ? currentT.verifyingBtn : currentT.unlockBtn}
              </button>
            </form>
            {vipStatus === 'success' && (
              <div className="space-y-3 text-center" role="status">
                <p className="text-emerald-300 text-sm font-bold">
                  ✅ {currentT.accessGranted}
                </p>
                <button
                  type="button"
                  onClick={() => setActiveTab('home')}
                  className={`px-5 py-2.5 rounded-xl bg-emerald-700 text-white text-xs font-bold ${buttonBoundaryClass}`}
                >
                  {currentT.viewUnlocked}
                </button>
              </div>
            )}
            {vipStatus === 'error' && (
              <p role="alert" className="text-rose-300 text-xs text-center font-medium">
                ⚠️ {currentT.invalidCode}
              </p>
            )}
            {vipStatus === 'unavailable' && (
              <p role="alert" className="text-amber-200 text-xs text-center font-medium">
                ⚠️ {currentT.serviceUnavailable}
              </p>
            )}

            {unlockedModules.length > 0 && (
              <div className="pt-6 border-t border-slate-400 space-y-3 text-center">
                <h2 className="text-sm font-bold text-amber-300">
                  {currentT.certTitle}
                </h2>
                <label htmlFor="vip-student-name" className="sr-only">
                  {currentT.certNamePlaceholder}
                </label>
                <input
                  id="vip-student-name"
                  type="text"
                  value={studentName}
                  onChange={(e) => handleSaveStudentName(e.target.value)}
                  placeholder={currentT.certNamePlaceholder}
                  className={`w-full px-4 py-2.5 rounded-xl bg-slate-950 text-white text-center text-xs ${controlBorderClass}`}
                />
                <button
                  type="button"
                  onClick={generateCertificate}
                  className={`w-full py-3 rounded-xl bg-amber-400 hover:bg-amber-300 text-slate-950 font-black text-xs transition ${buttonBoundaryClass}`}
                >
                  <span aria-hidden="true">🖨️</span> {currentT.certTitle}
                </button>
              </div>
            )}
          </div>
        )}
      </main>

      {!fieldMode && (
        <footer
          id="politique-confidentialite"
          className={`border-t py-10 mt-20 text-xs ${
            nightVision
              ? 'border-rose-300 bg-[#120101] text-rose-200'
              : 'border-slate-300 bg-[#010308] text-slate-200'
          }`}
        >
          <div className="max-w-7xl mx-auto px-4 flex flex-col md:flex-row items-center justify-between gap-6">
            <div className="flex items-center space-x-2.5">
              <AstroberbLogo className="w-6 h-6" />
              <span className="font-bold">Astroberb Academy</span>
              <span>
                — © {new Date().getFullYear()} {currentT.footerRights}
              </span>
            </div>
            <div className="flex flex-wrap justify-center gap-4 font-medium">
              <button
                type="button"
                onClick={() => setLegalModal('terms')}
                className={`px-3 py-1.5 rounded-xl hover:underline transition ${buttonBoundaryClass}`}
              >
                {currentT.termsLink}
              </button>
              <button
                type="button"
                onClick={() => setLegalModal('privacy')}
                className={`px-3 py-1.5 rounded-xl hover:underline transition ${buttonBoundaryClass}`}
              >
                {currentT.privacyLink}
              </button>
              <button
                type="button"
                onClick={() =>
                  handleOpenLink(
                    `https://www.facebook.com/sharer/sharer.php?u=${encodeURIComponent(
                      'https://astroberb.com/'
                    )}`
                  )
                }
                className={`px-3 py-1.5 rounded-xl hover:underline transition ${buttonBoundaryClass}`}
              >
                <span aria-hidden="true">📤</span> {currentT.shareFacebook}
              </button>
              <a
                href={`mailto:${SUPPORT_EMAIL}`}
                className="px-3 py-1.5 rounded-xl hover:underline transition"
              >
                <span aria-hidden="true">✉️</span> {currentT.contactSupport} ({SUPPORT_EMAIL})
              </a>
            </div>
          </div>
        </footer>
      )}

      {legalModal && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="legal-modal-title"
          className="fixed inset-0 bg-black/80 backdrop-blur-md z-50 flex items-center justify-center p-4"
        >
          <div className="bg-slate-900 border-2 border-slate-100 rounded-3xl max-w-2xl w-full p-6 md:p-8 space-y-4 max-h-[85vh] overflow-y-auto">
            <div className="flex items-center justify-between border-b border-slate-400 pb-3">
              <h2 id="legal-modal-title" className="text-lg font-bold text-white">
                {legalModal === 'terms'
                  ? currentT.termsLink
                  : currentT.privacyLink}
              </h2>
              <button
                type="button"
                onClick={() => setLegalModal(null)}
                className={`text-slate-100 hover:text-white text-xs font-bold px-3 py-1.5 rounded-xl ${buttonBoundaryClass}`}
              >
                {currentT.closeBtn}
              </button>
            </div>
            {legalModal === 'terms' ? (
              <div className="text-xs md:text-sm text-slate-200 leading-relaxed space-y-3">
                <p>
                  <strong>1. Objet :</strong> Les présentes Conditions Générales
                  de Vente encadrent l’accès aux formations numériques,
                  simulateurs optiques et fiches PDF d’Astroberb Academy.
                </p>
                <p>
                  <strong>2. Accès immédiat & Licence :</strong> Dès validation
                  du paiement via Stripe ou PayPal, l’accès aux modules achetés
                  est débloqué immédiatement et un code de sauvegarde personnel
                  multi-appareils est fourni à l’élève. L’accès est personnel,
                  illimité dans le temps et inclut les mises à jour.
                </p>
                <p>
                  <strong>3. Produits numériques :</strong> S’agissant de
                  contenus numériques accessibles et téléchargeables
                  instantanément, l’acheteur bénéficie d’un support réactif à
                  l’adresse {SUPPORT_EMAIL} pour toute assistance technique ou
                  récupération de code d’accès.
                </p>
              </div>
            ) : (
              <div className="text-xs md:text-sm text-slate-200 leading-relaxed space-y-3">
                <p>
                  <strong>1. Sécurité des transactions :</strong> Tous les
                  règlements sont traités de manière 100 % chiffrée (SSL/TLS)
                  directement par nos partenaires certifiés Stripe et PayPal.
                  Astroberb Academy ne stocke aucune coordonnée bancaire.
                </p>
                <p>
                  <strong>2. Stockage local :</strong> Votre progression, votre
                  choix de langue et vos modules débloqués sont enregistrés
                  localement sur votre navigateur (LocalStorage) sans pistage
                  publicitaire tiers.
                </p>
                <p>
                  <strong>3. Contact & Droit d’accès :</strong> Pour toute
                  question relative à vos données ou à votre compte membre,
                  contactez-nous à {SUPPORT_EMAIL}.
                </p>
              </div>
            )}
            <div className="pt-2 flex justify-end">
              <button
                type="button"
                onClick={() => setLegalModal(null)}
                className={`px-5 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-white text-xs font-bold ${buttonBoundaryClass}`}
              >
                {currentT.closeBtn}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
