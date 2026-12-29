import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const leer = (ruta) => readFileSync(new URL(`../${ruta}`, import.meta.url), 'utf8');
const pagina = leer('Tierra-Civilizaciones-Antiguas-3D.html');
const ids = [...pagina.slice(pagina.indexOf('CATÁLOGO DE LAS 11')).matchAll(/^\s+id: "([a-z]+)"/gm)].slice(0, 11).map((m) => m[1]);

// Un id que no coincide no falla: la ciudad usa en silencio los valores genéricos.
for (const [ruta, tabla] of [['js/config.js', 'SCALES'], ['js/gmaps3d.js', 'SITE_CAMERAS'], ['js/nave.js', 'LANDING_PADS'], ['js/graficos.js', 'styles']]) {
  test(`${tabla} tiene las 11 ciudades del globo`, () => {
    assert.equal(ids.length, 11);
    const cuerpo = leer(ruta).match(new RegExp(`var ${tabla} = \\{([\\s\\S]*?)\\n\\s*\\};`))[1];
    const claves = [...cuerpo.matchAll(/^\s*([a-z]+):/gm)].map((m) => m[1]);
    assert.deepEqual(ids.filter((id) => !claves.includes(id)), []);
  });
}
