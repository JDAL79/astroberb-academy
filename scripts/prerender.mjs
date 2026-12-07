import fs from 'node:fs';
import path from 'node:path';

const distIndexPath = path.resolve(process.cwd(), 'dist', 'index.html');

if (!fs.existsSync(distIndexPath)) {
  console.error('dist/index.html introuvable. Lancez vite build avant.');
  process.exit(1);
}

const prerenderedContent = `
<div id="astroberb-static-content">
  <header>
    <p><strong>Astroberb Academy</strong> — Le Collectif d'Astronomes Amateurs</p>
    <nav aria-label="Liens rapides">
      <a href="#modules">Catalogue des 7 modules</a>
      <a href="#questions-frequentes">Questions fréquentes</a>
      <a href="#pack-integral">Pack Intégral 7-en-1</a>
      <a href="#politique-confidentialite">Politique de confidentialité</a>
      <a href="mailto:contact@astroberb.com">Support Astroberb</a>
    </nav>
  </header>
  <main>
    <h1>Astroberb Academy : Formations &amp; Astrophotographie</h1>
    <p>
      Bienvenue sur Astroberb Academy, la plateforme du Collectif d'Astronomes Amateurs dédiée
      à l'astronomie générale et à l'astrophotographie du ciel profond et du grand champ. Notre
      objectif est de simplifier chaque étape sur le terrain, de la préparation de la soirée
      jusqu'au traitement final des images.
    </p>
    <section id="modules">
      <h2>7 Modules, Simulateurs Interactifs &amp; 21 Fiches PDF A4</h2>
      <p>
        Explorez nos masterclasses couvrant le choix des tubes optiques (lunettes apochromatiques
        triplets ED et Petzval, Newton, Schmidt-Cassegrain, Ritchey-Chrétien), le calcul
        d'échantillonnage et du seeing, le réglage du backfocus 55 mm et la correction du tilt
        mécanique. Apprenez à maîtriser les montures équatoriales à réducteurs harmoniques
        (Juwei-17, Proxisky UMi-17S, ZWO AM5), la mise en station polaire et l'autoguidage PHD2.
      </p>
      <p>
        Automatisez vos nuits complètes avec N.I.N.A. et ASIAIR (astrométrie ASTAP, Plate Solving,
        dithering, retournement au méridien sécurisé), optimisez vos caméras CMOS refroidies
        (IMX533, IMX571, gain HCG, Darks, Flats, Bias) et vos filtres bande étroite Dual-Band ou
        SHO, réglez votre mise au point motorisée EAF (zone critique de focus CFZ et backlash),
        traitez vos empilements dans Siril et PixInsight (GraXpert, SPCC, séparation d'étoiles,
        étirement GHS) et réussissez vos sorties grand champ avec la règle NPF.
      </p>
    </section>
    <section id="questions-frequentes">
      <h2>Comment réussir ses réglages optiques et son traitement photo ?</h2>
      <p>
        En vérifiant le tirage mécanique de 55 mm, la rigidité du train optique, la mise en station
        polaire, la courbe en V de l'autofocus et un étirement progressif sans écrêter le fond de
        ciel. Nos fiches PDF A4 et simulateurs accompagnent chaque étape sur le terrain.
      </p>
      <p>
        Ressources logicielles de référence mentionnées dans le cursus :
        <a href="https://siril.org/" rel="noopener noreferrer" target="_blank">Siril</a>,
        <a href="https://pixinsight.com/" rel="noopener noreferrer" target="_blank">PixInsight</a> et
        <a href="https://nighttime-imaging.eu/" rel="noopener noreferrer" target="_blank">N.I.N.A.</a>.
      </p>
    </section>
    <section id="pack-integral">
      <h2>Offres d'Accès à Vie</h2>
      <p>
        Chaque module est disponible à la carte à 9,99 $ CAD, ou en Pack Intégral 7-en-1 à
        49,99 $ CAD incluant les 7 modules, 6 simulateurs, 21 fiches PDF A4 imprimables, le
        lexique technique, le suivi de progression et le certificat.
      </p>
    </section>
    <footer id="politique-confidentialite">
      <p>
        Politique de confidentialité : Astroberb Academy traite les paiements via Stripe et PayPal,
        enregistre la progression et les préférences localement dans le navigateur et répond aux
        demandes d'accès ou de support à <a href="mailto:contact@astroberb.com">contact@astroberb.com</a>.
      </p>
    </footer>
  </main>
</div>
`;

let html = fs.readFileSync(distIndexPath, 'utf8');

const staticBlockRegex = /<div id="astroberb-static-content">[\s\S]*?<\/div>\s*(?=<script type="module"|<\/body>)/i;

if (staticBlockRegex.test(html)) {
  html = html.replace(staticBlockRegex, prerenderedContent.trim());
} else if (html.includes('<div id="root"></div>')) {
  html = html.replace(
    '<div id="root"></div>',
    `<div id="root"></div>${prerenderedContent}`
  );
}

fs.writeFileSync(distIndexPath, html, 'utf8');
console.log('Pré-rendu HTML injecté dans dist/index.html.');
