// Se corre DENTRO de la página https://www.passline.com/mis-eventos, con la sesión del productor abierta.
// Solo lee. Deja en window.__plTexto una línea por evento: llave|día|hora|nombre|emitidos|aforo|venta|validados|total|estado
// y devuelve cuántos eventos leyó. Ese texto se guarda en un archivo y se carga con: node oyente/passline.mjs --archivo <archivo>
const meses = { enero: 1, febrero: 2, marzo: 3, abril: 4, mayo: 5, junio: 6, julio: 7, agosto: 8, septiembre: 9, setiembre: 9, octubre: 10, noviembre: 11, diciembre: 12 }
const trs = [...document.querySelectorAll('tr')].filter((tr) => tr.children.length >= 7 && /\d{4}/.test(tr.children[4]?.innerText || ''))
const hashes = [...new Set([...document.querySelectorAll('a[href*="detalle-mi-evento-acreditacion/"]')].map((a) => a.getAttribute('href').split('/').pop()))]
const out = []
for (let i = 0; i < trs.length; i++) {
  const c = [...trs[i].children].map((td) => td.innerText.trim().replace(/\s+/g, ' ').replace(/\|/g, '/'))
  const m = c[4].match(/(\d+) de (\w+) (\d{4}) a las (\d+:\d+)/i)
  if (!m) continue
  const dia = `${m[3]}-${String(meses[m[2].toLowerCase()]).padStart(2, '0')}-${m[1].padStart(2, '0')}`
  const af = c[5].match(/(\d+) de (\d+)/) || []
  const venta = Math.round(Number(c[6].replace(/[^\d,]/g, '').replace(',', '.'))) || 0
  let val = 0
  let tot = 0
  try {
    const h = await fetch('/detalle-mi-evento-acreditacion/' + hashes[i], { credentials: 'include' }).then((r) => r.text())
    const d = new DOMParser().parseFromString(h, 'text/html')
    const f = [...d.querySelectorAll('tr')].map((tr) => [...tr.children].map((x) => x.textContent.trim())).find((x) => /^Total Tickets/i.test(x[0] || ''))
    if (f) { val = Number(f[1]) || 0; tot = Number(f[3]) || 0 }
  } catch {}
  out.push([c[3], dia, m[4], c[0].slice(0, 90), Number(af[1]) || 0, Number(af[2]) || 0, venta, val, tot, c[7]].join('|'))
  await new Promise((r) => setTimeout(r, 400))
}
window.__plTexto = out.join('\n')
;({ eventos: out.length, letras: window.__plTexto.length })
