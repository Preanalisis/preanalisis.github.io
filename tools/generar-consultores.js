// Genera la página de cada consultor a partir de index.html (la plantilla) y de los paquetes
// que crea el configurador (consultores/<enlace>.json).
//
//   consultores/ana-ruiz.json   →   ana-ruiz/index.html  +  ana-ruiz/og-image.png
//                                    https://preanalisis.github.io/ana-ruiz/
//
// Uso: node tools/generar-consultores.js
// Se ejecuta solo en GitHub (Actions) cada vez que cambia index.html o se sube un paquete, así
// cualquier mejora del formulario llega a todos los consultores. Borra las páginas de los
// paquetes que ya no existen.
'use strict';
const fs = require('fs');
const path = require('path');
const P = require('../configurador/personalizar.js');

const RAIZ = path.join(__dirname, '..');
const DIR = path.join(RAIZ, 'consultores');
const MARCA = '<meta name="generador" content="' + P.FORMATO + '; id=';

const plantilla = fs.readFileSync(path.join(RAIZ, 'index.html'), 'utf8');
const paquetes = fs.existsSync(DIR) ? fs.readdirSync(DIR).filter((f) => f.endsWith('.json')).sort() : [];
let errores = 0;
const generados = new Set();

for (const f of paquetes) {
  let c;
  try { c = JSON.parse(fs.readFileSync(path.join(DIR, f), 'utf8')); } catch (e) { console.error('✗', f, '— no es un JSON válido'); errores++; continue; }
  const problemas = P.validar(c);
  if (!problemas.length && f !== c.id + '.json') problemas.push('el archivo debe llamarse ' + c.id + '.json');
  if (!problemas.length && generados.has(c.id)) problemas.push('enlace repetido');
  const destino = path.join(RAIZ, c.id || '_');
  if (!problemas.length && fs.existsSync(path.join(destino, 'index.html')) && !fs.readFileSync(path.join(destino, 'index.html'), 'utf8').includes(MARCA + c.id + '"'))
    problemas.push('ya existe una carpeta «' + c.id + '» que no es de un consultor');
  if (problemas.length) { console.error('✗', f, '—', problemas.join(' ')); errores++; continue; }

  const html = P.personalizar(plantilla, c);
  fs.mkdirSync(destino, { recursive: true });
  for (const viejo of fs.readdirSync(destino)) fs.rmSync(path.join(destino, viejo), { recursive: true, force: true });
  fs.writeFileSync(path.join(destino, 'index.html'), html);
  fs.writeFileSync(path.join(destino, 'og-image.' + P.extension(c.ogImagen)), Buffer.from(c.ogImagen.split(',')[1], 'base64'));
  generados.add(c.id);
  console.log('✓', c.id + '/', '·', c.nombreCompleto, '·', P.normalizarTelefono(c.telefono), '·', c.color, '·', Math.round(html.length / 1024) + ' KB');
}

// Páginas de consultores cuyo paquete se ha borrado
for (const d of fs.readdirSync(RAIZ, { withFileTypes: true })) {
  if (!d.isDirectory() || generados.has(d.name)) continue;
  const idx = path.join(RAIZ, d.name, 'index.html');
  if (fs.existsSync(idx) && fs.readFileSync(idx, 'utf8').includes(MARCA + d.name + '"')) {
    if (errores) { console.log('· se mantiene', d.name + '/', '(hay paquetes con errores)'); continue; }
    fs.rmSync(path.join(RAIZ, d.name), { recursive: true, force: true });
    console.log('− borrada', d.name + '/', '(ya no hay paquete)');
  }
}
console.log(generados.size + ' página(s) de consultor generada(s)' + (errores ? ', ' + errores + ' con errores' : ''));
process.exitCode = errores ? 1 : 0;
