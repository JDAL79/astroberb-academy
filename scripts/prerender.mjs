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
        Plateforme d'apprentissage en astronomie et astrophotographie : choix des optiques et
        backfocus 55 mm, montures harmoniques (Juwei-17, Proxisky UMi-17S, ZWO AM5),
        automatisation N.I.N.A. et ASIAIR, caméras refroidies et filtres bande étroite,
        autofocus EAF et guidage PHD2, traitement Siril et PixInsight, et grand champ.
      </p>
      <p>Module à la carte : 9,99 $ CAD • Pack Intégral 7-en-1 : 49,99 $ CAD.</p>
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
