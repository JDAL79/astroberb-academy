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
    <p><strong>Astroberb Academy</strong></p>
    <p>Le Collectif d'Astronomes Amateurs — Astronomie générale et Astrophotographie</p>
  </header>
  <main>
    <section>
      <h2>Formations, Simulateurs &amp; Fiches Techniques PDF</h2>
      <p>
        Astroberb Academy accompagne les astronomes amateurs et astrophotographes de la sélection
        du matériel jusqu'au traitement d'image final : choix des optiques (lunettes apochromatiques,
        Newton, Ritchey-Chrétien), calcul d'échantillonnage, backfocus 55 mm et correction du tilt,
        montures harmoniques (Juwei-17, Proxisky UMi-17S, ZWO AM5), mise en station polaire et
        autoguidage PHD2, automatisation nocturne avec N.I.N.A. et ASIAIR, caméras CMOS refroidies
        et filtres bande étroite (Dual-Band, SHO), mise au point motorisée EAF et zone critique de
        focus (CFZ), traitement Siril et PixInsight (GraXpert, SPCC, étirement GHS), ainsi que la
        photographie grand champ et la règle NPF.
      </p>
      <p>
        Chaque formation inclut des chapitres guidés, des simulateurs interactifs et des fiches
        techniques PDF A4 imprimables utilisables sur le terrain, avec un accès à vie.
        Module à la carte : 9,99 $ CAD • Pack Intégral 7-en-1 : 49,99 $ CAD.
      </p>
    </section>
  </main>
</div>
`;

let html = fs.readFileSync(distIndexPath, 'utf8');

if (!html.includes('id="astroberb-static-content"')) {
  html = html.replace(
    '<div id="root"></div>',
    `<div id="root"></div>${prerenderedContent}`
  );
  fs.writeFileSync(distIndexPath, html, 'utf8');
  console.log('Pré-rendu HTML injecté dans dist/index.html.');
}
