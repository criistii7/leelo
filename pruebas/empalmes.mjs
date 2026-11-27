#!/usr/bin/env node
// Prueba de los empalmes entre tramos de 30 s (web/motor.js), sin navegador ni dependencias.
// Uso: node pruebas/empalmes.mjs
// El caso viene de una nota de voz de 68 s: con la frase de 0:45 justo en el límite entre tramos,
// transformers.js 4.3.2 la escribía dos veces (cortada y entera). Debe salir una sola vez, y una
// unión normal no debe cambiar.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const aqui = path.dirname(fileURLToPath(import.meta.url));
const fuente = fs.readFileSync(path.join(aqui, '../web/motor.js'), 'utf8');
const desde = fuente.indexOf('// ── Empalmes entre tramos ──');
const hasta = fuente.indexOf('// ── fin de empalmes ──');
if (desde < 0 || hasta < 0) throw new Error('No encuentro el bloque de empalmes en web/motor.js');
const ventana = /const VENTANA_S = (\d+)/.exec(fuente)[1];
const solape = /const SOLAPE_S = (\d+)/.exec(fuente)[1];
const { quitarSolapes, quitarEmpalmesRepetidos } = new Function(
  `const VENTANA_S = ${ventana}; const SOLAPE_S = ${solape};\n${fuente.slice(desde, hasta)}\nreturn { quitarSolapes, quitarEmpalmesRepetidos };`,
)();

const caso = JSON.parse(fs.readFileSync(path.join(aqui, 'empalmes-caso.json'), 'utf8'));
const copia = (x) => JSON.parse(JSON.stringify(x));
const palabras = (t) => (t.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').match(/[a-z0-9ñ]+/g) ?? []).join(' ');
const veces = (texto, frase) => texto.split(frase).length - 1;

let fallos = 0;
const comprobar = (ok, texto) => {
  console.log(`${ok ? 'bien' : 'MAL '}  ${texto}`);
  if (!ok) fallos += 1;
};

// Máxima (tiempo por palabra)
const antes = palabras(caso.provocado.palabras.map((p) => p.text).join(''));
comprobar(veces(antes, 'y mi hermana que se muda') === 2, 'el caso provocado tiene la frase dos veces');
const pal = quitarSolapes(copia(caso.provocado.palabras));
const texto = palabras(pal.map((p) => p.text).join(''));
comprobar(veces(texto, 'y mi hermana que se muda') === 1, 'Máxima: la frase sale una vez');
comprobar(veces(texto, 'me ha pedido que le ayude con las cajas') === 1, 'Máxima: se queda la copia entera');
comprobar(pal.every((p, i) => !i || p.timestamp[0] >= pal[i - 1].timestamp[0] - 1), 'Máxima: el tiempo ya no vuelve atrás');
const normal = copia(caso.normal.palabras);
comprobar(JSON.stringify(quitarSolapes(copia(normal))) === JSON.stringify(normal), 'Máxima: una unión normal no cambia');

// Buena y Rápida (tiempo por frase)
const fr = quitarEmpalmesRepetidos(copia(caso.provocado.frases));
const textoFr = palabras(fr.map((c) => c.text).join(' '));
comprobar(veces(textoFr, 'y mi hermana que se muda') === 1, 'Buena/Rápida: la frase sale una vez');
comprobar(veces(textoFr, 'pagando una ronda general') === 1, 'Buena/Rápida: sin el trozo anterior repetido');
const frase = fr.find((c) => c.text.includes('Y mi hermana'));
comprobar(Math.abs(frase.timestamp[0] - 44.9) < 0.01, `Buena/Rápida: la frase empieza en 0:44,9 (sale ${frase.timestamp[0]})`);

console.log(fallos ? `\n${fallos} comprobaciones fallidas` : '\nTodo bien');
process.exit(fallos ? 1 : 0);
