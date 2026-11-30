import { decimal } from '../comun/caso'

const PISO = -5
const TECHO = 15
const pct = (v: number) => Math.min(100, Math.max(0, ((v - PISO) / (TECHO - PISO)) * 100))

/** La última temperatura del lote en un termómetro con la franja permitida. */
export function Termometro({ valor, minima, maxima }: { valor: number | null; minima: number; maxima: number }) {
  const fuera = valor !== null && (valor < minima || valor > maxima)
  return (
    <div className={`termometro ${fuera ? 'fuera' : ''}`} role="img" aria-label={valor === null ? 'Sin lecturas' : `${decimal(valor, 1)} grados, ${fuera ? 'fuera' : 'dentro'} del rango de ${minima} a ${maxima}`}>
      <div className="tubo">
        <div className="franja" style={{ bottom: `${pct(minima)}%`, height: `${pct(maxima) - pct(minima)}%` }} />
        <div className="mercurio" style={{ transform: `scaleY(${valor === null ? 0 : pct(valor) / 100})` }} />
      </div>
      <div className="marcas" aria-hidden="true">
        {[TECHO, maxima, minima, PISO].map(v => (
          <span key={v} style={{ bottom: `${pct(v)}%` }}>
            {v}°
          </span>
        ))}
      </div>
      <div className="bulbo" aria-hidden="true" />
    </div>
  )
}
