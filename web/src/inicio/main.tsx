import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import '@fontsource-variable/unbounded'
import '@fontsource-variable/manrope'
import '../estilos/tokens.css'
import '../estilos/bustra.css'
import './inicio.css'
import { FICHAS } from '../comun/fichas'

const COLORES = ['color-2', 'color-1', 'color-3', 'color-4']
const ESTILOS = { frio: 'Estilo unslop', miel: 'Estilo BUStra', votacion: 'Estilo Cristal', agropay: 'Estilo BUStra' }

function Inicio() {
  return (
    <main className="inicio">
      <header>
        <span className="logo">
          Cadena<em>Clara</em>
        </span>
        <h1>
          Cuatro contratos, una pregunta: <em className="destaque">qué va en la cadena</em>
        </h1>
        <p>Cada caso corre sobre una red de práctica en vivo, con sus actores, su regla y lo que queda fuera.</p>
      </header>

      <div className="casos">
        {FICHAS.map((f, i) => (
          <article key={f.id} className="tarjeta">
            <div className={`franja-color ${COLORES[i]}`}>
              <h2>{f.nombre}</h2>
              <span className="etiqueta">{ESTILOS[f.id]}</span>
            </div>
            <dl>
              <dt>Actores</dt>
              <dd>{f.actores}</dd>
              <dt>Dato externo y regla</dt>
              <dd>{f.regla}</dd>
              <dt>Pago en ETH</dt>
              <dd>{f.pago}</dd>
              <dt>Dentro de la cadena</dt>
              <dd>{f.dentro}</dd>
              <dt>Fuera de la cadena</dt>
              <dd>{f.fuera}</dd>
              <dt>Límite</dt>
              <dd>{f.limite}</dd>
            </dl>
            <a className="btn btn-lleno" href={f.ruta} aria-label={`Abrir el caso ${f.nombre}`}>
              Abrir {f.contrato}
            </a>
          </article>
        ))}
      </div>
      <p className="meta pie">Red local de práctica: los datos viven en memoria y los fondos no tienen valor monetario.</p>
    </main>
  )
}

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <Inicio />
  </StrictMode>,
)
