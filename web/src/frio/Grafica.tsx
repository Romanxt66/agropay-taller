import { decimal } from '../comun/caso'

const ANCHO = 640
const ALTO = 240
const IZQ = 44
const DER = 16
const ARRIBA = 16
const ABAJO = 28

/** Temperatura de cada lectura del lote contra la banda permitida de 2 a 8 grados. */
export function Grafica({ lecturas, minima, maxima }: { lecturas: { secuencia: number; temperatura: number }[]; minima: number; maxima: number }) {
  const valores = lecturas.map(l => l.temperatura)
  const piso = Math.floor(Math.min(minima - 3, ...valores))
  const techo = Math.ceil(Math.max(maxima + 3, ...valores))
  const x = (i: number) => IZQ + (lecturas.length < 2 ? (ANCHO - IZQ - DER) / 2 : (i * (ANCHO - IZQ - DER)) / (lecturas.length - 1))
  const y = (v: number) => ARRIBA + ((techo - v) / (techo - piso)) * (ALTO - ARRIBA - ABAJO)
  const fuera = (v: number) => v < minima || v > maxima
  const resumen = lecturas.length
    ? `${lecturas.length} lecturas. Última: ${decimal(valores.at(-1)!, 1)} grados`
    : 'Sin lecturas todavía'

  return (
    <svg className="grafica" viewBox={`0 0 ${ANCHO} ${ALTO}`} role="img" aria-label={`Temperatura del lote contra la banda de ${minima} a ${maxima} grados. ${resumen}`}>
      <rect className="banda" x={IZQ} y={y(maxima)} width={ANCHO - IZQ - DER} height={y(minima) - y(maxima)} />
      {[techo, maxima, minima, piso].map(v => (
        <g key={v}>
          <line className={v === maxima || v === minima ? 'limite' : 'guia'} x1={IZQ} x2={ANCHO - DER} y1={y(v)} y2={y(v)} />
          <text x={IZQ - 8} y={y(v) + 4} textAnchor="end">
            {v}°
          </text>
        </g>
      ))}
      {lecturas.length > 1 && <polyline className="trazo" points={lecturas.map((l, i) => `${x(i)},${y(l.temperatura)}`).join(' ')} />}
      {lecturas.map((l, i) => (
        <g key={l.secuencia}>
          <circle className={fuera(l.temperatura) ? 'punto fuera' : 'punto'} cx={x(i)} cy={y(l.temperatura)} r={fuera(l.temperatura) ? 5 : 4}>
            <title>{`Lectura ${l.secuencia}: ${decimal(l.temperatura, 1)} °C`}</title>
          </circle>
          {(lecturas.length <= 12 || i === lecturas.length - 1) && (
            <text x={x(i)} y={ALTO - 8} textAnchor="middle">
              {l.secuencia}
            </text>
          )}
        </g>
      ))}
      {!lecturas.length && (
        <text className="sin" x={(ANCHO + IZQ) / 2} y={ALTO / 2 - 8} textAnchor="middle">
          Envía la primera lectura de la sonda
        </text>
      )}
    </svg>
  )
}
