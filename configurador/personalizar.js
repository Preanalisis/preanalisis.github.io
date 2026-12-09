// Personaliza la página del pre-análisis (index.html de la raíz) para un consultor.
// Lo usan el configurador (en el navegador) y tools/generar-consultores.js (en Node), así ambos
// producen exactamente el mismo resultado. Funciones puras: no tocan el DOM ni la red.
(function (raiz) {
  'use strict';

  var FORMATO = 'preanalisis-consultor/1';
  // Carpetas que ya existen en la web y no pueden usarse como enlace de un consultor
  var RESERVADOS = ['assets', 'docs', 'tests', 'tools', 'v1', 'v2', 'prueba-v2', 'configurador', 'consultores',
    'index', 'github', 'node-modules', 'demo', 'admin', 'nicol', 'servidor'];

  // ---------- Color ----------
  function hexARgb(h) {
    var m = /^#?([0-9a-f]{6})$/i.exec(String(h || '').trim());
    if (!m) return null;
    var n = parseInt(m[1], 16);
    return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
  }
  function rgbAHex(c) {
    return '#' + c.map(function (v) { var s = Math.max(0, Math.min(255, Math.round(v))).toString(16); return s.length < 2 ? '0' + s : s; }).join('').toUpperCase();
  }
  function mezclar(c, con, t) { return c.map(function (v, i) { return v + (con[i] - v) * t; }); }
  function luminancia(c) {
    var l = c.map(function (v) { v /= 255; return v <= 0.03928 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4); });
    return 0.2126 * l[0] + 0.7152 * l[1] + 0.0722 * l[2];
  }
  function contraste(a, b) {
    var la = luminancia(a), lb = luminancia(b);
    return (Math.max(la, lb) + 0.05) / (Math.min(la, lb) + 0.05);
  }
  // Oscurece el color lo justo para que el texto blanco encima (botones) y el propio color como
  // texto sobre blanco (enlaces) se lean bien: contraste mínimo 4,5:1 (WCAG AA).
  function colorLegible(hex, minimo) {
    var c = hexARgb(hex); if (!c) return null;
    minimo = minimo || 4.5;
    for (var t = 0; t < 1; t += 0.02) {
      var hex = rgbAHex(mezclar(c, [0, 0, 0], t));
      if (contraste(hexARgb(hex), [255, 255, 255]) >= minimo) return hex;
    }
    return '#000000';
  }
  // Tonos derivados del color de marca (mismas proporciones que el azul original #184474)
  function tonos(hex) {
    var c = hexARgb(hex), n = [0, 0, 0], b = [255, 255, 255];
    return {
      brand: rgbAHex(c),
      b700: rgbAHex(mezclar(c, n, 0.32)), b800: rgbAHex(mezclar(c, n, 0.52)),
      b300: rgbAHex(mezclar(c, b, 0.6)), b200: rgbAHex(mezclar(c, b, 0.77)),
      b100: rgbAHex(mezclar(c, b, 0.895)), b50: rgbAHex(mezclar(c, b, 0.948)),
      rgb800: mezclar(c, n, 0.52).map(Math.round)
    };
  }

  // ---------- Textos ----------
  function slug(s) {
    return String(s || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase()
      .replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 40).replace(/-+$/, '');
  }
  function normalizarTelefono(s) {           // misma regla que PA.normalizarTelefono en index.html
    if (s === null || s === undefined) return null;
    var t = String(s).trim().replace(/[\s.\-()\/]/g, '');
    if (/^\+/.test(t)) t = t.slice(1); else if (/^00/.test(t)) t = t.slice(2);
    if (!/^\d+$/.test(t)) return null;
    if (t.length === 9 && /^[6789]/.test(t)) t = '34' + t;
    if (t.length < 10 || t.length > 15 || /^0/.test(t)) return null;
    return t;
  }
  var RE_NOMBRE = /^[A-Za-zÀ-ÖØ-öø-ÿ][A-Za-zÀ-ÖØ-öø-ÿ .\-]*$/;
  function limpiar(s) { return String(s || '').replace(/\s+/g, ' ').trim(); }
  function esc(s) { return String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;'); }

  // ---------- Validación del paquete ----------
  var RE_PNG = /^data:image\/png;base64,[A-Za-z0-9+\/]+=*$/;
  var RE_OG = /^data:image\/(png|jpeg);base64,[A-Za-z0-9+\/]+=*$/;
  function validar(c) {
    var e = [];
    if (!c || typeof c !== 'object') return ['El archivo no es un paquete de consultor.'];
    if (c.formato !== FORMATO) e.push('Formato desconocido (se esperaba ' + FORMATO + ').');
    if (!/^[a-z0-9](?:[a-z0-9-]{0,38}[a-z0-9])?$/.test(c.id || '')) e.push('Enlace no válido: solo minúsculas, números y guiones (máx. 40).');
    else if (RESERVADOS.indexOf(c.id) >= 0) e.push('El enlace «' + c.id + '» está reservado. Elige otro.');
    var nc = limpiar(c.nombreCompleto), nn = limpiar(c.nombreCorto), cg = limpiar(c.cargo);
    if (nc.length < 2 || nc.length > 60 || !RE_NOMBRE.test(nc)) e.push('Nombre completo no válido (solo letras, espacios, puntos y guiones).');
    if (nn.length < 1 || nn.length > 30 || !RE_NOMBRE.test(nn)) e.push('Nombre corto no válido.');
    if (cg && (cg.length > 60 || !RE_NOMBRE.test(cg))) e.push('Cargo no válido.');
    if (!normalizarTelefono(c.telefono)) e.push('Número de WhatsApp no válido: con prefijo de país, p. ej. 34611222333.');
    if (!hexARgb(c.color)) e.push('Color no válido.');
    else if (contraste(hexARgb(c.color), [255, 255, 255]) < 4.5) e.push('El color es demasiado claro para leer texto blanco encima.');
    if (!RE_PNG.test(c.logo || '')) e.push('Falta el logo (PNG).');
    if (!(c.logoAncho > 0 && c.logoAlto > 0)) e.push('Faltan las medidas del logo.');
    if (!RE_PNG.test(c.icono64 || '') || !RE_PNG.test(c.icono180 || '')) e.push('Faltan los iconos.');
    if (!RE_OG.test(c.ogImagen || '')) e.push('Falta la imagen para compartir.');
    return e;
  }

  // ---------- Personalización ----------
  // Sustituye `re` en `t`; exige que aparezca exactamente `n` veces (o al menos 1 si n es 0) para que,
  // si un día cambia index.html, el generador falle en vez de publicar una página a medio personalizar.
  function sust(t, re, por, n, que) {
    var g = new RegExp(re.source, re.flags.indexOf('g') >= 0 ? re.flags : re.flags + 'g');
    var cuenta = (t.match(g) || []).length;
    if (n ? cuenta !== n : cuenta < 1) throw new Error('Plantilla: «' + que + '» aparece ' + cuenta + ' veces (se esperaba ' + (n || '≥1') + ').');
    return t.replace(g, por);
  }
  function extension(dataUri) { return /^data:image\/jpeg/.test(dataUri) ? 'jpg' : 'png'; }

  // plantilla: texto de index.html · c: paquete validado · devuelve el HTML del consultor
  function personalizar(plantilla, c) {
    var errores = validar(c);
    if (errores.length) throw new Error(errores.join(' '));
    var t = plantilla;
    var mOg = /<meta property="og:url" content="([^"]+)">/.exec(t);
    var mId = /<meta property="og:site_name" content="([^"]+)">/.exec(t);
    if (!mOg || !mId) throw new Error('Plantilla: faltan og:url u og:site_name.');
    var base = mOg[1].replace(/\/?$/, '/');
    var identidadPlantilla = mId[1];                 // «Nicol Briceño · Consultor financiero»
    var nombre = limpiar(c.nombreCompleto), corto = limpiar(c.nombreCorto), cargo = limpiar(c.cargo);
    var identidad = esc(cargo ? nombre + ' · ' + cargo : nombre);
    var url = base + c.id + '/';
    var tel = normalizarTelefono(c.telefono);
    var T = tonos(c.color);
    var w = Number(c.logoAncho), h = Number(c.logoAlto);
    var ext = extension(c.ogImagen);

    t = sust(t, /<meta name="theme-color" content="#[0-9A-Fa-f]{6}">/, '<meta name="theme-color" content="' + T.brand + '">', 1, 'theme-color');
    t = sust(t, /<title>[^<]*<\/title>/, '<title>Pre-análisis financiero · ' + esc(nombre) + '</title>', 1, 'title');
    t = sust(t, /<meta property="og:url" content="[^"]*">/, '<meta property="og:url" content="' + url + '">', 1, 'og:url');
    t = sust(t, /<meta property="og:image" content="[^"]*">/, '<meta property="og:image" content="' + url + 'og-image.' + ext + '">', 1, 'og:image');
    t = sust(t, /<meta property="og:image:type" content="[^"]*">/, '<meta property="og:image:type" content="image/' + (ext === 'jpg' ? 'jpeg' : 'png') + '">', 1, 'og:image:type');
    t = sust(t, /<meta property="og:image:alt" content="[^"]*">/, '<meta property="og:image:alt" content="Logo de ' + esc(nombre) + (cargo ? ', ' + esc(cargo.toLowerCase()) : '') + '. Pre-análisis financiero.">', 1, 'og:image:alt');
    // Nombre y cargo: cabecera, portada, pie y og:site_name
    t = sust(t, new RegExp(identidadPlantilla.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')), function () { return identidad; }, 0, identidadPlantilla);
    t = sust(t, /(<link rel="icon" type="image\/png" href=")data:image\/png;base64,[^"]*(")/, function (_, a, b) { return a + c.icono64 + b; }, 1, 'icono');
    t = sust(t, /(<link rel="apple-touch-icon" href=")data:image\/png;base64,[^"]*(")/, function (_, a, b) { return a + c.icono180 + b; }, 1, 'apple-touch-icon');
    t = sust(t, /(asesor: \{[\s\S]*?telefono: ')[^']*(')/, function (_, a, b) { return a + tel + b; }, 1, 'CONFIG.asesor.telefono');
    t = sust(t, /(asesor: \{[\s\S]*?nombre: ')[^']*(')/, function (_, a, b) { return a + corto + b; }, 1, 'CONFIG.asesor.nombre');
    t = sust(t, /window\.LOGO_SRC = "[^"]*";/, function () { return 'window.LOGO_SRC = "' + c.logo + '";'; }, 1, 'LOGO_SRC');
    t = sust(t, /(id="top-logo"[^>]*? width=")\d+(" height=")\d+/, function (_, a, b) { return a + Math.round(50 * w / h) + b + 50; }, 1, 'medidas top-logo');
    t = sust(t, /(class="hero-logo"[^>]*? width=")\d+(" height=")\d+/, function (_, a, b) { return a + 300 + b + Math.round(300 * h / w); }, 1, 'medidas hero-logo');
    // Progreso guardado separado del de otros consultores (misma web, mismo navegador)
    t = sust(t, /var KEY = '([^']+)';/, function (_, k) { return "var KEY = '" + k + '.' + c.id + "';"; }, 1, 'clave de guardado');
    var marca =
      '<meta name="generador" content="' + FORMATO + '; id=' + c.id + '">\n' +
      '<style id="marca">\n' +
      ':root{--brand:' + T.brand + ';--brand-700:' + T.b700 + ';--brand-800:' + T.b800 + ';--brand-300:' + T.b300 +
      ';--brand-200:' + T.b200 + ';--brand-100:' + T.b100 + ';--brand-50:' + T.b50 + '}\n' +
      '.top-logo{max-width:min(240px,55vw);object-fit:contain;object-position:left center}\n' +
      '.hero-logo{width:auto;height:auto;max-width:min(300px,78%);max-height:150px}\n' +
      'dialog::backdrop{background:rgba(' + T.rgb800.join(',') + ',.45)}\n' +
      '</style>\n';
    t = sust(t, /<\/head>/, function () { return marca + '</head>'; }, 1, '</head>');
    return t;
  }

  var API = {
    FORMATO: FORMATO, RESERVADOS: RESERVADOS,
    hexARgb: hexARgb, rgbAHex: rgbAHex, contraste: contraste, colorLegible: colorLegible, tonos: tonos,
    slug: slug, normalizarTelefono: normalizarTelefono, validar: validar, personalizar: personalizar, extension: extension
  };
  if (typeof module !== 'undefined' && module.exports) module.exports = API; else raiz.Personalizar = API;
})(this);
