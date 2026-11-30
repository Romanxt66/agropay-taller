import { corto, type Salida } from './caso'

export interface Paso {
  texto: string
  detalle: string
  hecho: boolean
}

/** Recorrido sugerido: marca lo hecho y señala el siguiente paso. */
export function Guia({ pasos, titulo = 'Qué sigue' }: { pasos: Paso[]; titulo?: string }) {
  const siguiente = pasos.findIndex(p => !p.hecho)
  return (
    <section className="guia" aria-label={titulo}>
      <h2>{titulo}</h2>
      <ol>
        {pasos.map((p, i) => (
          <li key={p.texto} className={p.hecho ? 'hecho' : i === siguiente ? 'siguiente' : ''} aria-current={i === siguiente ? 'step' : undefined}>
            <span className="guia-marca" aria-hidden="true">
              {p.hecho ? '✓' : i + 1}
            </span>
            <span>
              <strong>{p.texto}</strong>
              {i === siguiente && <small>{p.detalle}</small>}
              <span className="oculto">{p.hecho ? ' (hecho)' : ''}</span>
            </span>
          </li>
        ))}
      </ol>
      {siguiente === -1 && <p className="guia-fin">Recorrido completo</p>}
    </section>
  )
}

export interface Registro extends Salida {
  n: number
  hora: string
}

/** Cada llamada hecha en esta sesión: confirmada, o rechazada con el error del contrato. */
export function Bitacora({ registros }: { registros: Registro[] }) {
  return (
    <section className="bitacora" aria-label="Bitácora de esta sesión">
      <h2>Bitácora</h2>
      {registros.length === 0 ? (
        <p className="bitacora-vacia">Aquí queda cada llamada al contrato, aceptada o rechazada</p>
      ) : (
        <ol>
          {registros.map(r => (
            <li key={r.n} className={r.ok ? 'bien' : 'mal'}>
              <time>{r.hora}</time>
              <span className="bitacora-estado">{r.ok ? 'Aceptada' : 'Rechazada'}</span>
              <span className="bitacora-texto">{r.ok ? r.titulo : (r.revert ?? r.detalle ?? r.titulo)}</span>
              <code>{r.tx ? corto(r.tx, 8, 4) : '—'}</code>
            </li>
          ))}
        </ol>
      )}
    </section>
  )
}
