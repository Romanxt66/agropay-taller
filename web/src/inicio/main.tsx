import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import '@fontsource-variable/syne'
import '@fontsource-variable/nunito-sans'
import './inicio.css'
import { FICHAS } from '../comun/fichas'

function Inicio() {
  return (
    <main>
      <header>
        <p className="nombre">
          <span aria-hidden="true">⛓</span> Cadena Clara
        </p>
        <h1>Cuatro casos, un bloque detrás de otro</h1>
        <p className="bajada">Cada contrato corre en vivo sobre una red de práctica. Mira qué entra en la cadena, qué se queda fuera y quién paga en ETH.</p>
      </header>

      <ol className="cadena">
        {FICHAS.map((f, i) => (
          <li key={f.id} className={`bloque ${f.id}`}>
            <div className="cabeza">
              <span className="numero">Bloque {i + 1}</span>
              <h2>{f.nombre}</h2>
              <p>{f.actores}</p>
            </div>
            <div className="cuerpo">
              <p className="regla">{f.regla}</p>
              <dl>
                <div>
                  <dt>Dentro</dt>
                  <dd>{f.dentro}</dd>
                </div>
                <div>
                  <dt>Fuera</dt>
                  <dd>{f.fuera}</dd>
                </div>
                <div>
                  <dt>Pago en ETH</dt>
                  <dd>{f.pago}</dd>
                </div>
                <div>
                  <dt>Límite</dt>
                  <dd>{f.limite}</dd>
                </div>
              </dl>
              <a href={f.ruta} aria-label={`Abrir el caso ${f.nombre}`}>
                Abrir {f.contrato} <span aria-hidden="true">→</span>
              </a>
            </div>
          </li>
        ))}
      </ol>
      <p className="pie">Red local de práctica: los datos viven en memoria y el ETH no tiene valor real</p>
    </main>
  )
}

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <Inicio />
  </StrictMode>,
)
