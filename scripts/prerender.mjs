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
      <a href="/#modules">Explorer les 7 modules d'astrophotographie</a>
      <a href="/#questions-frequentes">Lire les questions fréquentes sur les réglages</a>
      <a href="/#pack-integral">Découvrir le Pack Intégral 7-en-1 (49,99 $ CAD)</a>
      <a href="/#politique-confidentialite">Consulter la politique de confidentialité</a>
      <a href="mailto:contact@astroberb.com">Contacter le support Astroberb (contact@astroberb.com)</a>
    </nav>
  </header>
  <main>
    <h1>Astroberb Academy : Formations &amp; Astrophotographie</h1>
    <p>
      Rédigé et maintenu par l'équipe d'Astroberb Academy (Le Collectif d'Astronomes Amateurs),
      ce guide accompagne les passionnés d'astronomie et d'astrophotographie du ciel profond et du
      grand champ, de la sélection optique jusqu'au traitement d'image final.
    </p>
    <section id="modules">
      <h2>7 Modules, Simulateurs Interactifs &amp; 21 Fiches PDF A4</h2>
      <p>
        Découvrez nos masterclasses couvrant le choix des tubes optiques (lunettes apochromatiques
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
        ciel. Consultez nos <a href="/#modules">7 modules d'astrophotographie</a> et nos
        <a href="/#pack-integral">offres d'accès à vie Astroberb</a> pour appliquer ces méthodes sur le terrain.
      </p>
      <h3>Comment automatiser une nuit d'astrophotographie avec N.I.N.A. ou ASIAIR ?</h3>
      <p>
        En enchaînant le refroidissement du capteur, le centrage par Plate Solving, l'autofocus,
        l'autoguidage et le dithering régulier avec retournement au méridien sécurisé.
      </p>
      <p>
        Ressources logicielles de référence :
        <a href="https://siril.org/" rel="noopener noreferrer" target="_blank">Site officiel de Siril — traitement d'image (ouvre dans une nouvelle fenêtre)</a>,
        <a href="https://pixinsight.com/" rel="noopener noreferrer" target="_blank">Site officiel de PixInsight (ouvre dans une nouvelle fenêtre)</a> et
        <a href="https://nighttime-imaging.eu/" rel="noopener noreferrer" target="_blank">Site officiel de N.I.N.A. — séquenceur (ouvre dans une nouvelle fenêtre)</a>.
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
        Auteur et source : Astroberb Academy — Le Collectif d'Astronomes Amateurs.
        Politique de confidentialité : les paiements sont traités via Stripe et PayPal, la
        progression et les préférences sont enregistrées localement dans le navigateur, et le
        support est disponible à <a href="mailto:contact@astroberb.com">Contacter le support Astroberb (contact@astroberb.com)</a>.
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
