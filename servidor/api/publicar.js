// Recibe el archivo de un consultor desde el configurador y lo guarda en consultores/ del repositorio.
// GitHub Actions genera su página en 1-2 minutos. Abre además un aviso (issue) para que Nicol reciba un email.
// Variables de entorno en Vercel: CODIGO_EQUIPO (el código que reparte Nicol) y GITHUB_TOKEN
// (token de GitHub con permiso de escritura en Contents e Issues de este repositorio, y nada más).
'use strict';
const crypto = require('crypto');
const P = require('../personalizar.js');

const REPO = 'Preanalisis/preanalisis.github.io';
const WEB = 'https://preanalisis.github.io/';
const ORIGENES = ['https://preanalisis.github.io', 'http://localhost:8765'];
const CAMPOS = ['formato', 'id', 'nombreCompleto', 'nombreCorto', 'cargo', 'telefono', 'color', 'logo', 'logoAncho', 'logoAlto', 'icono64', 'icono180', 'ogImagen', 'creado'];
const MAX_BYTES = 1500000;

function igual(a, b) {
  const x = crypto.createHash('sha256').update(String(a)).digest();
  const y = crypto.createHash('sha256').update(String(b)).digest();
  return crypto.timingSafeEqual(x, y);
}

async function gh(ruta, opciones) {
  const r = await fetch('https://api.github.com/repos/' + REPO + ruta, Object.assign({}, opciones, {
    headers: { Authorization: 'Bearer ' + process.env.GITHUB_TOKEN, Accept: 'application/vnd.github+json', 'X-GitHub-Api-Version': '2022-11-28', 'User-Agent': 'preanalisis-publicar' }
  }));
  const texto = await r.text();
  let datos = null; try { datos = JSON.parse(texto); } catch (e) { /* vacío */ }
  return { status: r.status, datos };
}

function responder(res, status, cuerpo) { res.status(status).json(cuerpo); }

module.exports = async function (req, res) {
  const origen = req.headers.origin || '';
  if (ORIGENES.includes(origen)) {
    res.setHeader('Access-Control-Allow-Origin', origen);
    res.setHeader('Vary', 'Origin');
    res.setHeader('Access-Control-Allow-Methods', 'POST, OPTIONS');
    res.setHeader('Access-Control-Allow-Headers', 'Content-Type');
  }
  if (req.method === 'OPTIONS') return res.status(204).end();
  if (req.method !== 'POST') return responder(res, 405, { error: 'Usa el configurador para publicar.' });
  if (!process.env.CODIGO_EQUIPO || !process.env.GITHUB_TOKEN) return responder(res, 503, { error: 'La publicación automática no está configurada todavía. Descarga tu archivo y envíaselo a Nicol.' });

  let cuerpo = req.body;
  if (typeof cuerpo === 'string') { try { cuerpo = JSON.parse(cuerpo); } catch (e) { cuerpo = null; } }
  if (!cuerpo || typeof cuerpo !== 'object') return responder(res, 400, { error: 'Envío no válido.' });
  if (JSON.stringify(cuerpo).length > MAX_BYTES) return responder(res, 413, { error: 'El archivo es demasiado grande. Prueba con un logo más pequeño.' });

  if (!igual(String(cuerpo.codigo || '').normalize('NFC').trim().toLowerCase(), process.env.CODIGO_EQUIPO.normalize('NFC').trim().toLowerCase())) {
    await new Promise(function (ok) { setTimeout(ok, 1500); });
    return responder(res, 401, { error: 'El código de equipo no es correcto. Pídeselo a Nicol.' });
  }

  const entrada = cuerpo.paquete || {};
  const paquete = {};
  CAMPOS.forEach(function (k) { if (entrada[k] !== undefined) paquete[k] = entrada[k]; });
  const errores = P.validar(paquete);
  if (errores.length) return responder(res, 422, { error: errores.join(' ') });
  paquete.telefono = P.normalizarTelefono(paquete.telefono);

  const ruta = '/contents/consultores/' + paquete.id + '.json';
  const previo = await gh(ruta + '?ref=main', { method: 'GET' });
  let sha;
  if (previo.status === 200) {
    let anterior = null;
    try { anterior = JSON.parse(Buffer.from(previo.datos.content, 'base64').toString('utf8')); } catch (e) { /* ilegible */ }
    if (!anterior || P.normalizarTelefono(anterior.telefono) !== paquete.telefono) {
      return responder(res, 409, { error: 'El enlace «' + paquete.id + '» ya es de otro consultor. Elige otro final de enlace.' });
    }
    sha = previo.datos.sha;
  } else if (previo.status !== 404) {
    return responder(res, 502, { error: 'GitHub no responde ahora mismo. Inténtalo en unos minutos.' });
  }

  const nuevo = !sha;
  const nombre = paquete.nombreCompleto.replace(/\s+/g, ' ').trim();
  const guardar = await gh(ruta, {
    method: 'PUT',
    body: JSON.stringify({
      message: (nuevo ? 'Alta de consultor: ' : 'Cambio de consultor: ') + nombre + ' (desde el configurador)',
      content: Buffer.from(JSON.stringify(paquete, null, 1) + '\n').toString('base64'),
      branch: 'main', sha: sha
    })
  });
  if (guardar.status !== 200 && guardar.status !== 201) return responder(res, 502, { error: 'No se ha podido guardar. Inténtalo en unos minutos o descarga tu archivo y envíaselo a Nicol.' });

  const enlace = WEB + paquete.id + '/';
  // Aviso por email a Nicol: GitHub manda un correo por cada issue nueva del repositorio.
  await gh('/issues', {
    method: 'POST',
    body: JSON.stringify({
      title: (nuevo ? 'Nuevo consultor: ' : 'Consultor actualizado: ') + nombre,
      body: '**' + nombre + '**' + (paquete.cargo ? ' · ' + paquete.cargo : '') + '\n\n' +
        '- Enlace: ' + enlace + '\n- WhatsApp: +' + paquete.telefono + '\n- Color: ' + paquete.color + '\n\n' +
        'Publicado solo desde el configurador. La página estará en vivo en 1-2 minutos.\n' +
        'Si no lo conoces o no debería estar, borra `consultores/' + paquete.id + '.json` y la página desaparece. Cierra este aviso cuando lo hayas revisado.'
    })
  }).catch(function () { /* el aviso no es imprescindible */ });

  return responder(res, 200, { ok: true, nuevo: nuevo, enlace: enlace });
};
