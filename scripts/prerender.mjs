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
      <a href="/#catalogue">Catalogue complet d'Astroberb Academy</a>
      <a href="/#modules">Les 7 cours d'astrophotographie</a>
      <a href="/#meteo-astro-gps">Météo astro, seeing et nuit astronomique GPS</a>
      <a href="/#simulateurs">Les 6 simulateurs optiques et mécaniques</a>
      <a href="/#guides-pdf">Les 21 guides techniques PDF A4</a>
      <a href="/#lexique">Lexique technique de l'astrophotographie</a>
      <a href="/#questions-frequentes">Questions fréquentes sur nos formations</a>
      <a href="/#pack-integral">Offre Pack Intégral 7-en-1</a>
      <a href="/#acces-membre">Accès membre et code personnel</a>
      <a href="/#politique-confidentialite">Politique de confidentialité et support</a>
    </nav>
  </header>
  <main>
    <h1>Astroberb Academy : Formations &amp; Astrophotographie</h1>
    <p>
      Bienvenue sur Astroberb Academy, la plateforme de formations et de cours dédiée
      à l'astronomie et à l'astrophotographie. Rédigés par le Collectif d'Astronomes Amateurs, nos
      7 cours et nos 21 guides techniques accompagnent chaque passionné sur le terrain. Vous avancez
      étape par étape, du choix des optiques jusqu'au traitement d'image final.
    </p>

    <section id="modules">
      <h2>7 Cours d'Astrophotographie &amp; Guides Pratiques</h2>
      <p>
        Chaque cours combine des explications claires, des astuces de terrain et des guides
        imprimables. Vous progressez sans jargon inutile, que vous débutiez avec une lunette
        apochromatique ou que vous perfectionniez un télescope rapide.
      </p>
      <p>
        Module 1 — Choisir son télescope et ses optiques : comparez les lunettes
        apochromatiques triplets ED, les quadruplets Petzval, les télescopes Newton, les
        Schmidt-Cassegrain et les Ritchey-Chrétien. Calculez votre échantillonnage selon le seeing
        local. Réglez votre backfocus à 55 mm et corrigez le tilt mécanique dans les coins.
      </p>
      <p>
        Module 2 — Montures harmoniques et mise en station : maîtrisez les montures
        équatoriales à réducteurs harmoniques comme la Juwei-17, la Proxisky UMi-17S et la ZWO AM5.
        Réussissez votre alignement polaire sous une minute d'arc. Optimisez l'autoguidage PHD2
        avec des poses rapides de 0,5 à 1 seconde et un lestage central du trépied.
      </p>
      <p>
        Module 3 — Acquisition automatisée avec ASIAIR et N.I.N.A. : configurez la
        résolution astrométrique ASTAP pour centrer vos cibles automatiquement. Programmez le
        dithering entre les poses pour supprimer le bruit de trame. Sécurisez le retournement au
        méridien et le parcage de fin de nuit.
      </p>
      <p>
        Module 4 — Caméras refroidies et filtres bande étroite : exploitez le gain
        HCG sur les capteurs CMOS modernes comme l'IMX533 et l'IMX571. Réalisez vos Darks, Flats et
        Bias avec précision. Photographiez les nébuleuses en ville grâce aux filtres Dual-Band et SHO.
      </p>
      <p>
        Module 5 — Autofocus EAF et autoguidage PHD2 : calculez votre zone
        critique de mise au point (CFZ) selon le rapport f/D. Réglez la courbe en V et la
        compensation du backlash par overshoot. Stabilisez vos étoiles tout au long de la nuit.
      </p>
      <p>
        Module 6 — Traitement avancé dans Siril et PixInsight : retirez les
        gradients avec GraXpert au stade linéaire. Étalonnez les couleurs par photométrie SPCC.
        Séparez les étoiles et étirez vos nébuleuses avec GHS sans brûler les hautes lumières.
      </p>
      <p>
        Module Bonus — Setup nomade et grand champ : préparez vos déplacements avec
        des batteries conformes aux règles aériennes. Calculez le temps de pose maximal sur trépied
        fixe grâce à la règle NPF pour réussir vos arches de Voie Lactée.
      </p>
    </section>

    <section id="simulateurs">
      <h2>6 Simulateurs Interactifs &amp; Météo Astro GPS</h2>
      <p>
        Nos formations intègrent six outils de calcul directement dans votre navigateur. Vous testez
        l'échantillonnage optique, le couple des montures harmoniques, le temps de pose unitaire
        selon l'échelle de Bortle, la zone critique de focus EAF et la règle NPF.
      </p>
      <p>
        Un module météo astro utilise votre position GPS ou le nom de votre ville. Il affiche les
        heures exactes de la nuit astronomique à -18 degrés, l'estimation du seeing, l'ennuagement
        par couche, le risque de buée, le vent et les astres visibles du mois.
      </p>
    </section>

    <section id="guides-pdf">
      <h2>21 Guides Techniques PDF A4 &amp; Mode Nuit Terrain</h2>
      <p>
        Chaque module inclut trois guides techniques au format PDF A4 prêts à imprimer. Vous gardez
        vos abaques de réglages, vos listes de contrôle et vos formules à portée de main sous les
        étoiles. Le Mode Nuit bascule l'écran en rouge profond pour protéger votre vision nocturne.
      </p>
    </section>

    <section id="questions-frequentes">
      <h2>Comment réussir ses réglages optiques et son traitement photo ?</h2>
      <p>
        Vérifiez d'abord le tirage mécanique de 55 mm et la rigidité des bagues vissées. Soignez
        ensuite la mise en station polaire et la courbe en V de l'autofocus. Au traitement,
        étirez progressivement l'histogramme sans écrêter le fond de ciel. Consultez nos
        <a href="/#modules">cours d'astrophotographie</a> et nos
        <a href="/#guides-pdf">guides pratiques PDF</a> pour appliquer ces méthodes pas à pas.
      </p>
      <h3>Comment automatiser une nuit d'astrophotographie avec N.I.N.A. ou ASIAIR ?</h3>
      <p>
        En enchaînant le refroidissement du capteur, le centrage par Plate Solving, l'autofocus EAF,
        l'autoguidage PHD2 et le dithering régulier avec retournement au méridien sécurisé.
      </p>
      <p>
        Logiciels de référence :
        <a href="https://siril.org/" rel="noopener noreferrer" target="_blank">Site officiel de Siril — traitement d'image (ouvre dans une nouvelle fenêtre)</a>,
        <a href="https://pixinsight.com/" rel="noopener noreferrer" target="_blank">Site officiel de PixInsight (ouvre dans une nouvelle fenêtre)</a> et
        <a href="https://nighttime-imaging.eu/" rel="noopener noreferrer" target="_blank">Site officiel de N.I.N.A. — séquenceur (ouvre dans une nouvelle fenêtre)</a>.
      </p>
    </section>

    <section id="pack-integral">
      <h2>Offres d'Accès à Vie Astroberb Academy</h2>
      <p>
        Chaque cours est accessible à la carte au tarif de 9,99 $ CAD. Le Pack Intégral 7-en-1 est
        proposé à 49,99 $ CAD avec accès immédiat et illimité à vie aux 7 formations, aux 6
        simulateurs, aux 21 guides PDF A4, aux quiz et au certificat officiel.
      </p>
    </section>

    <footer id="politique-confidentialite">
      <p>
        Auteur et source : Astroberb Academy — Le Collectif d'Astronomes Amateurs.
        Paiements sécurisés via Stripe et PayPal. Support disponible à
        <a href="mailto:contact@astroberb.com">Contacter le support Astroberb (contact@astroberb.com)</a>.
        Partager :
        <a href="https://www.facebook.com/sharer/sharer.php?u=https%3A%2F%2Fastroberb.com%2F" rel="noopener noreferrer" target="_blank">Partager Astroberb Academy sur Facebook (ouvre dans une nouvelle fenêtre)</a>.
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
