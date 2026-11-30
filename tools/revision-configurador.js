// Prueba el configurador con Chrome (DevTools Protocol), sin dependencias.
// 1) node tools/servidor-local.js      2) node tools/revision-configurador.js <logo.jpg|png> [carpeta-salida] [url-base]
// Sube el logo, rellena los datos de una consultora ficticia, guarda capturas a 375 y 1440 px,
// lista las peticiones de red y guarda el archivo resultante (<salida>/<id>.json).
'use strict';
const { spawn } = require('child_process');
const fs = require('fs');
const os = require('os');
const path = require('path');

const LOGO = path.resolve(process.argv[2] || '');
const SALIDA = path.resolve(process.argv[3] || path.join(__dirname, '..', 'docs', 'capturas'));
const BASE = process.argv[4] || 'http://localhost:8765/';
const CHROME = process.env.CHROME || 'C:/Program Files/Google/Chrome/Application/chrome.exe';
const DATOS = { nombre: process.env.NOMBRE || 'Ana Ejemplo', tel: process.env.TEL || '611 22 23 33', cargo: process.env.CARGO || 'Consultora financiera' };
const PUERTO = 9334;
if (!fs.existsSync(LOGO)) { console.error('Indica la ruta de un logo de prueba.'); process.exit(1); }
fs.mkdirSync(SALIDA, { recursive: true });
const espera = (ms) => new Promise((r) => setTimeout(r, ms));

(async () => {
  const perfil = fs.mkdtempSync(path.join(os.tmpdir(), 'preanalisis-conf-'));
  const chrome = spawn(CHROME, ['--headless=new', '--disable-gpu', '--no-first-run', '--no-default-browser-check', '--hide-scrollbars',
    '--remote-debugging-port=' + PUERTO, '--user-data-dir=' + perfil, 'about:blank'], { stdio: 'ignore' });
  let lista;
  for (let i = 0; i < 50; i++) { try { lista = await (await fetch('http://127.0.0.1:' + PUERTO + '/json/list')).json(); if (lista.length) break; } catch (e) {} await espera(200); }
  const ws = new WebSocket(lista.find((t) => t.type === 'page').webSocketDebuggerUrl);
  await new Promise((r) => ws.addEventListener('open', r));
  let n = 0; const pend = new Map(); const eventos = [];
  ws.addEventListener('message', (m) => { const d = JSON.parse(m.data); if (d.id && pend.has(d.id)) { pend.get(d.id)(d); pend.delete(d.id); } else if (d.method) eventos.push(d); });
  const cdp = (method, params) => new Promise((res, rej) => { const k = ++n; pend.set(k, (d) => d.error ? rej(new Error(method + ': ' + d.error.message)) : res(d.result)); ws.send(JSON.stringify({ id: k, method, params: params || {} })); });
  const js = async (e) => { const r = await cdp('Runtime.evaluate', { expression: e, awaitPromise: true, returnByValue: true }); if (r.exceptionDetails) throw new Error(r.exceptionDetails.exception ? r.exceptionDetails.exception.description : r.exceptionDetails.text); return r.result.value; };
  await cdp('Network.enable'); await cdp('Page.enable'); await cdp('Runtime.enable'); await cdp('DOM.enable');
  const captura = async (nombre) => {
    await espera(400);
    const m = await cdp('Page.getLayoutMetrics');
    const r = await cdp('Page.captureScreenshot', { format: 'png', captureBeyondViewport: true, clip: { x: 0, y: 0, width: Math.ceil(m.cssLayoutViewport.clientWidth), height: Math.ceil(m.cssContentSize.height), scale: 1 } });
    fs.writeFileSync(path.join(SALIDA, nombre + '.png'), Buffer.from(r.data, 'base64'));
    console.log('captura', nombre, (await js('document.documentElement.scrollWidth > innerWidth')) ? '⚠ DESBORDE HORIZONTAL' : 'sin desborde horizontal');
  };
  const escribir = (id, v) => js(`(() => { const e = document.getElementById(${JSON.stringify(id)}); e.value = ${JSON.stringify(v)}; e.dispatchEvent(new Event('input', { bubbles: true })); return true; })()`);

  for (const [w, h, movil, pre] of [[1440, 900, false, 'c-d'], [375, 812, true, 'c-m']]) {
    await cdp('Emulation.setDeviceMetricsOverride', { width: w, height: h, deviceScaleFactor: 1, mobile: movil });
    await cdp('Page.navigate', { url: BASE + 'configurador/' }); await espera(1200);
    if (pre === 'c-d') await captura(pre + '-01-vacio');
    await escribir('nombre', DATOS.nombre);
    await js(`(() => { const r = document.querySelector('input[name=cargo][value="${DATOS.cargo}"]'); if (r) r.click(); return true; })()`);
    await escribir('tel', DATOS.tel);
    const { root } = await cdp('DOM.getDocument');
    const { nodeId } = await cdp('DOM.querySelector', { nodeId: root.nodeId, selector: '#logo-archivo' });
    await cdp('DOM.setFileInputFiles', { nodeId, files: [LOGO] });
    for (let i = 0; i < 40 && !(await js('!!(window.__configurador.estado.paquete)')); i++) await espera(250);
    await espera(1500);
    const est = await js(`(() => { const E = window.__configurador.estado; const p = E.paquete; return p ? { id: p.id, nombre: p.nombreCompleto, corto: p.nombreCorto, cargo: p.cargo, tel: p.telefono, color: p.color, original: E.colorOriginal, colores: E.colores, logo: p.logoAncho + 'x' + p.logoAlto, kbLogo: Math.round(p.logo.length / 1024), kbOg: Math.round(p.ogImagen.length / 1024) } : { estado: document.getElementById('estado').textContent }; })()`);
    console.log(pre, JSON.stringify(est));
    await captura(pre + '-02-relleno');
    if (pre === 'c-d') {
      const paquete = await js('JSON.stringify(window.__configurador.estado.paquete, null, 1)');
      fs.writeFileSync(path.join(SALIDA, est.id + '.json'), paquete);
      const og = await js('window.__configurador.estado.paquete.ogImagen');
      fs.writeFileSync(path.join(SALIDA, 'c-og-image.' + (og.startsWith('data:image/jpeg') ? 'jpg' : 'png')), Buffer.from(og.split(',')[1], 'base64'));
      // ¿La vista previa (iframe) muestra el formulario personalizado?
      const vista = await js(`(() => { const d = document.getElementById('vista').contentDocument; return d && d.querySelector('h1') ? { h1: d.querySelector('h1').textContent, brand: getComputedStyle(d.documentElement).getPropertyValue('--brand').trim(), pie: d.getElementById('pie').textContent.slice(0, 60) } : null; })()`);
      console.log('vista previa', JSON.stringify(vista));
    }
  }
  const peticiones = eventos.filter((e) => e.method === 'Network.requestWillBeSent').map((e) => e.params.request);
  const externas = peticiones.filter((r) => !/^(data:|blob:|about:)/.test(r.url) && !r.url.startsWith(BASE));
  console.log('Peticiones:', peticiones.filter((r) => !r.url.startsWith('data:')).map((r) => r.method + ' ' + r.url.replace(BASE, '/')).join(' · '));
  console.log('Externas:', externas.length, externas.map((r) => r.url).join(' '));
  ws.close(); chrome.kill();
})().catch((e) => { console.error('Error:', e.message); process.exit(1); });
