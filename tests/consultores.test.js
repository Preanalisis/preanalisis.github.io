// Tests de la personalización por consultor (configurador/personalizar.js) sobre el index.html real.
// Ejecutar:  node --test tests/consultores.test.js
'use strict';
const { describe, it } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');
const vm = require('vm');
const P = require('../configurador/personalizar.js');

const PLANTILLA = fs.readFileSync(path.join(__dirname, '..', 'index.html'), 'utf8');
const PIX = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==';
const ANA = {
  formato: P.FORMATO, id: 'ana-ruiz', nombreCompleto: 'Ana Ruiz Núñez', nombreCorto: 'Ana', cargo: 'Consultora financiera',
  telefono: '611222333', color: '#7A1F3D', logo: PIX, logoAncho: 400, logoAlto: 400, icono64: PIX, icono180: PIX, ogImagen: PIX
};
const con = (extra) => Object.assign({}, ANA, extra);
function bloque(html, id) { return html.match(new RegExp('<script id="' + id + '">([\\s\\S]*?)</script>'))[1]; }

describe('Personalización por consultor', () => {
  const html = P.personalizar(PLANTILLA, ANA);

  it('no queda ningún rastro de Nicol', () => {
    assert.ok(!/Nicol|Briceño|34687040876/.test(html), html.match(/.{40}(Nicol|Briceño|34687040876).{40}/)?.[0]);
  });
  it('número y nombre del consultor en CONFIG, y la lógica los usa', () => {
    const ctx = vm.createContext({});
    vm.runInContext(bloque(html, 'config'), ctx);
    vm.runInContext(bloque(html, 'logica'), ctx);
    const p = ctx.PA.leerParametros('');
    assert.equal(p.telefono, '34611222333');
    assert.equal(p.nombre, 'Ana');
    assert.match(ctx.CONFIG.textos.pie, /^Ana Ruiz Núñez · Consultora financiera · /);
  });
  it('vista previa al compartir apunta a su carpeta', () => {
    assert.match(html, /<meta property="og:url" content="https:\/\/nicoladrian10-blip\.github\.io\/preanalisis\/ana-ruiz\/">/);
    assert.match(html, /<meta property="og:image" content="https:\/\/nicoladrian10-blip\.github\.io\/preanalisis\/ana-ruiz\/og-image\.png">/);
    assert.match(html, /<title>Pre-análisis financiero · Ana Ruiz Núñez<\/title>/);
    assert.match(html, /og:site_name" content="Ana Ruiz Núñez · Consultora financiera"/);
  });
  it('color de marca, logo, iconos y medidas', () => {
    assert.match(html, /<style id="marca">\n:root\{--brand:#7A1F3D;/);
    assert.match(html, /<meta name="theme-color" content="#7A1F3D">/);
    assert.ok(html.includes('window.LOGO_SRC = "' + PIX + '";'));
    assert.match(html, /id="top-logo"[^>]* width="50" height="50"/);
    assert.match(html, /class="hero-logo"[^>]* width="300" height="300"/);
  });
  it('mantiene intacta la política de privacidad (CSP) y usa su propia clave de guardado', () => {
    const csp = (t) => t.match(/<meta http-equiv="Content-Security-Policy" content="([^"]+)">/)[1];
    assert.equal(csp(html), csp(PLANTILLA));
    assert.match(html, /var KEY = 'preanalisis\.v2\.ana-ruiz';/);
  });
  it('el texto de WhatsApp lleva al número del consultor', () => {
    const ctx = vm.createContext({});
    vm.runInContext(bloque(html, 'config'), ctx);
    vm.runInContext(bloque(html, 'logica'), ctx);
    const tx = ctx.PA.textoResumen({ ingTitular: 1800, laboral: 'asalariado' }, 'express', { telefono: '34611222333' });
    assert.match(tx.enlace, /^https:\/\/wa\.me\/34611222333\?text=/);
  });
  it('sin cargo, solo el nombre', () => {
    const h = P.personalizar(PLANTILLA, con({ cargo: '' }));
    assert.match(h, /og:site_name" content="Ana Ruiz Núñez"/);
    assert.match(h, /alt="Ana Ruiz Núñez" width/);
  });
  it('imagen para compartir en JPG', () => {
    const h = P.personalizar(PLANTILLA, con({ ogImagen: 'data:image/jpeg;base64,/9j/4AAQ' }));
    assert.match(h, /og-image\.jpg">/);
    assert.match(h, /og:image:type" content="image\/jpeg"/);
  });
});

describe('Validación del archivo del consultor', () => {
  it('acepta el paquete correcto', () => assert.deepEqual(P.validar(ANA), []));
  it('rechaza enlaces reservados o mal formados', () => {
    for (const id of ['assets', 'v1', 'configurador', 'consultores', 'Ana', '-ana', 'ana-', 'ana ruiz', '']) assert.ok(P.validar(con({ id })).length, id);
  });
  it('rechaza números no válidos', () => {
    for (const telefono of ['12345', '06111222333', 'abc', '']) assert.ok(P.validar(con({ telefono })).length, telefono);
  });
  it('rechaza nombres con comillas o símbolos (irían dentro del HTML y del JavaScript)', () => {
    for (const nombreCompleto of ["Ana O'Neil", 'Ana "R"', 'Ana <b>', 'A&B']) assert.ok(P.validar(con({ nombreCompleto })).length, nombreCompleto);
  });
  it('rechaza colores demasiado claros y archivos que no son imágenes', () => {
    assert.ok(P.validar(con({ color: '#FFE45C' })).length);
    assert.ok(P.validar(con({ logo: 'data:text/html;base64,PGI+' })).length);
    assert.ok(P.validar(con({ ogImagen: 'https://x/y.png' })).length);
  });
  it('personalizar se niega con un paquete no válido', () => {
    assert.throws(() => P.personalizar(PLANTILLA, con({ telefono: '1' })), /WhatsApp/);
  });
});

describe('Utilidades', () => {
  it('slug a partir del nombre', () => {
    assert.equal(P.slug('  Ána Ruíz Núñez '), 'ana-ruiz-nunez');
    assert.equal(P.slug('José-María  O. Pérez'), 'jose-maria-o-perez');
  });
  it('colorLegible oscurece los colores claros hasta contraste 4,5:1 con blanco', () => {
    for (const c of ['#FFE45C', '#7FD1AE', '#FF8800', '#FFFFFF']) {
      const r = P.colorLegible(c);
      assert.ok(P.contraste(P.hexARgb(r), [255, 255, 255]) >= 4.5, c + ' → ' + r);
    }
    assert.equal(P.colorLegible('#184474'), '#184474');   // el azul original no se toca
  });
  it('tonos del azul original coinciden aproximadamente con los de index.html', () => {
    const t = P.tonos('#184474');
    const cerca = (a, b) => P.hexARgb(a).every((v, i) => Math.abs(v - P.hexARgb(b)[i]) <= 14);
    assert.ok(cerca(t.b700, '#0F2E52') && cerca(t.b800, '#0B2340') && cerca(t.b200, '#C9D7E8') && cerca(t.b100, '#E7EEF6') && cerca(t.b50, '#F4F7FB'), JSON.stringify(t));
  });
  it('normalizarTelefono igual que en index.html', () => {
    const ctx = vm.createContext({});
    vm.runInContext(bloque(PLANTILLA, 'config'), ctx);
    vm.runInContext(bloque(PLANTILLA, 'logica'), ctx);
    for (const t of ['611222333', '+34 611 22 23 33', '0034611222333', '12', '06111', '447911123456', '+1 (555) 010-9999'])
      assert.equal(P.normalizarTelefono(t), ctx.PA.normalizarTelefono(t), t);
  });
});
