// node --test pruebas/navegacion_tierra.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

// Extrae las funciones puras de navegación de js/nave.js (entre marcadores).
const fuente = readFileSync(new URL('../js/nave.js', import.meta.url), 'utf8');
const bloque = fuente.split('// NAV-TIERRA-INICIO')[1].split('// NAV-TIERRA-FIN')[0];
const NavTierra = new Function(`${bloque}; return NavTierra;`)();

test('paso hacia el este aumenta la longitud sin saltar', () => {
  const p = NavTierra.paso(30, 31, 90, 1); // Egipto, 1 grado al este
  assert.ok(p.lon > 31.9 && p.lon < 32.3);
  assert.ok(Math.abs(p.lat - 30) < 0.1);
});

test('cruzar el antimeridiano normaliza la longitud', () => {
  const p = NavTierra.paso(0, 179.5, 90, 2);
  assert.ok(p.lon < -178 && p.lon > -180);
});

test('el camino Egipto -> Atenas pasa por puntos intermedios (sin teletransporte)', () => {
  let lat = 29.98, lon = 31.13; // Guiza
  const destino = { lat: 37.97, lon: 23.72 }; // Atenas
  let pasos = 0;
  while (NavTierra.distanciaGrados(lat, lon, destino.lat, destino.lon) > 0.5 && pasos < 500) {
    // rumbo aproximado hacia el destino
    const rumbo = Math.atan2(destino.lon - lon, destino.lat - lat) * 180 / Math.PI;
    const antes = { lat, lon };
    ({ lat, lon } = NavTierra.paso(lat, lon, rumbo, 0.2));
    assert.ok(NavTierra.distanciaGrados(antes.lat, antes.lon, lat, lon) < 0.25, 'cada paso es corto');
    pasos++;
  }
  assert.ok(pasos > 20, `hubo camino intermedio (${pasos} pasos)`);
});

test('súper velocidad solo con turbo, gas y altura de crucero', () => {
  assert.equal(NavTierra.velocidadGrados(false, 1, 20), 3);
  assert.equal(NavTierra.velocidadGrados(true, 1, 11), 9);
  assert.equal(NavTierra.velocidadGrados(true, 1, 14), 24);
  assert.equal(NavTierra.velocidadGrados(true, 0, 14), 0);
});

test('aterrizable solo cerca de una civilización y bajo', () => {
  const civs = [{ id: 'egypt', lat: 29.98, lon: 31.13 }, { id: 'athens', lat: 37.97, lon: 23.72 }];
  assert.equal(NavTierra.civAterrizable(30.5, 31.5, 12, civs).civ.id, 'egypt');
  assert.equal(NavTierra.civAterrizable(30.5, 31.5, 20, civs), null); // demasiado alto
  assert.equal(NavTierra.civAterrizable(0, -150, 12, civs), null); // mitad del Pacífico
});
