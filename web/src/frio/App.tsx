import { useState, type FormEvent } from 'react'
import { corto, decimal, encabezadoSalida, hora, useCaso, type Actor } from '../comun/caso'
import { FICHAS } from '../comun/fichas'
import { Grafica } from './Grafica'

interface Lectura {
  secuencia: number
  temperatura: number
  firma: string
  txHash: string
  fecha: string
}
interface Lote {
  id: number
  estado: number
  estadoNombre: string
  lecturas: number
  ultimaTemperatura: number | null
  historial: Lectura[]
  despachado: boolean
}
interface Estado {
  contrato: string
  actores: Actor[]
  sonda: string
  limites: { minima: number; maxima: number }
  lotes: Lote[]
  alertas: { idLote: number; texto: string; fecha: string }[]
}

const FICHA = FICHAS.find(f => f.id === 'frio')!
const CUSTODIA = ['Laboratorio', 'Transporte', 'Hospital']

function Quien({ id, actores, valor, onCambio }: { id: string; actores: Actor[]; valor: string; onCambio: (v: string) => void }) {
  return (
    <label className="campo" htmlFor={id}>
      <span>Quién llama</span>
      <select id={id} value={valor} onChange={e => onCambio(e.target.value)}>
        {actores.map(a => (
          <option key={a.clave} value={a.clave}>
            {a.nombre}
          </option>
        ))}
      </select>
    </label>
  )
}

export function App() {
  const { estado, error, salida, ocupado, ejecutar, reiniciar, recargar } = useCaso<Estado>('frio')
  const [elegido, setElegido] = useState<number | null>(null)
  const [nuevo, setNuevo] = useState('101')
  const [temperatura, setTemperatura] = useState(5)
  const [quienRegistra, setQuienRegistra] = useState('laboratorio')
  const [quienDespacha, setQuienDespacha] = useState('transportista')
  const [quienRecibe, setQuienRecibe] = useState('hospital')
  const [confirmando, setConfirmando] = useState(false)

  const lote = estado?.lotes.find(l => l.id === elegido) ?? estado?.lotes.at(-1)
  // Hasta dónde llegó el lote en la custodia; en cuarentena se queda donde estaba
  const paso = !lote ? -1 : lote.estado === 3 ? 2 : lote.despachado ? 1 : 0

  const registrar = async (e: FormEvent) => {
    e.preventDefault()
    const id = Number(nuevo)
    const r = await ejecutar('registrar', { idLote: id, actor: quienRegistra }, `Lote ${id} registrado`)
    if (r) {
      setElegido(id)
      setNuevo(String(id + 1))
    }
  }

  const leer = (prueba: 'normal' | 'repetida' | 'alterada') =>
    lote &&
    ejecutar<{ txHash: string; cuarentena: boolean }>('lectura', { idLote: lote.id, temperatura, prueba }, `Lectura del lote ${lote.id} registrada`, r =>
      r.cuarentena ? { titulo: `El lote ${lote.id} entró en cuarentena`, detalle: 'La lectura quedó fuera de 2 a 8 °C. El lote ya no puede salir.' } : {},
    )

  return (
    <div className="pagina">
      <header className="barra">
        <a className="marca" href="/">
          <span className="gota" aria-hidden="true" />
          Cadena Clara
        </a>
        <nav aria-label="Casos">
          {FICHAS.map(f => (
            <a key={f.id} href={f.ruta} aria-current={f.id === 'frio' ? 'page' : undefined}>
              {f.nombre}
            </a>
          ))}
        </nav>
      </header>

      <main>
        <div className="titulo">
          <div>
            <h1>Cadena de frío</h1>
            <p>{FICHA.regla}</p>
          </div>
          {confirmando ? (
            <div className="fila" role="alertdialog" aria-label="Confirmar reinicio">
              <span className="tenue">Se borran los lotes de este caso</span>
              <button className="boton" type="button" onClick={() => setConfirmando(false)}>
                Cancelar
              </button>
              <button
                className="boton peligro"
                type="button"
                onClick={() => {
                  setConfirmando(false)
                  setElegido(null)
                  void reiniciar()
                }}
              >
                Reiniciar
              </button>
            </div>
          ) : (
            <button className="boton" type="button" disabled={ocupado} onClick={() => setConfirmando(true)}>
              Reiniciar caso
            </button>
          )}
        </div>

        {error && !estado && (
          <p className="aviso mal" role="alert">
            {error}{' '}
            <button className="boton" type="button" onClick={() => void recargar()}>
              Reintentar
            </button>
          </p>
        )}
        <div role="status" aria-live="polite">
          {salida && (
            <div className={`aviso ${salida.ok ? 'bien' : 'mal'}`}>
              <strong>{encabezadoSalida(salida)}</strong>
              {salida.detalle && <span>{salida.detalle}</span>}
              {salida.tx && <span className="mono tenue">Tx {corto(salida.tx, 10, 8)}</span>}
            </div>
          )}
        </div>

        {estado && (
          <div className="rejilla">
            <aside className="lotes">
              <form className="tarjeta" onSubmit={e => void registrar(e)}>
                <h2>Registrar lote</h2>
                <label className="campo" htmlFor="nuevo">
                  <span>Número de lote</span>
                  <input id="nuevo" type="number" min={1} value={nuevo} onChange={e => setNuevo(e.target.value)} />
                </label>
                <Quien id="quien-registra" actores={estado.actores} valor={quienRegistra} onCambio={setQuienRegistra} />
                <button className="boton primario" type="submit" disabled={ocupado}>
                  Registrar lote
                </button>
              </form>
              <div className="tarjeta">
                <h2>Lotes</h2>
                {estado.lotes.length === 0 && <p className="tenue">Aún no hay lotes</p>}
                <ul>
                  {estado.lotes.map(l => (
                    <li key={l.id}>
                      <button type="button" aria-pressed={l.id === lote?.id} onClick={() => setElegido(l.id)}>
                        <span className={`estado e${l.estado}`} aria-hidden="true" />
                        <span>Lote {l.id}</span>
                        <span className="tenue">{l.estadoNombre}</span>
                      </button>
                    </li>
                  ))}
                </ul>
              </div>
            </aside>

            <div className="centro">
              <section className="tarjeta principal" aria-label="Lote seleccionado">
                <div className="cabeza">
                  <div>
                    <h2>{lote ? `Lote ${lote.id}` : 'Registra un lote para empezar'}</h2>
                    <p className={lote?.estado === 4 ? 'alerta' : 'tenue'}>{lote?.estadoNombre ?? 'Sin lote'}</p>
                  </div>
                  <div className={`cifra ${lote?.estado === 4 ? 'alerta' : ''}`}>
                    {lote?.ultimaTemperatura != null ? `${decimal(lote.ultimaTemperatura, 1)} °C` : '— °C'}
                    <span className="tenue">última lectura</span>
                  </div>
                </div>

                <ol className={`custodia ${lote?.estado === 4 ? 'detenida' : ''}`} aria-label="Custodia del lote">
                  {CUSTODIA.map((c, i) => (
                    <li key={c} className={i <= paso ? 'hecho' : ''} aria-current={i === paso ? 'step' : undefined}>
                      <span aria-hidden="true" />
                      {c}
                    </li>
                  ))}
                </ol>

                <Grafica lecturas={lote?.historial ?? []} minima={estado.limites.minima} maxima={estado.limites.maxima} />
              </section>

              <div className="doble">
                <section className="tarjeta">
                  <h2>Lectura de la sonda</h2>
                  <label className="campo" htmlFor="temperatura">
                    <span>Temperatura (°C)</span>
                    <input id="temperatura" type="number" step="0.1" min={-40} max={60} value={temperatura} onChange={e => setTemperatura(Number(e.target.value))} />
                  </label>
                  <input type="range" aria-label="Ajustar temperatura" min={-5} max={15} step={0.1} value={Math.min(15, Math.max(-5, temperatura))} onChange={e => setTemperatura(Number(e.target.value))} />
                  <button className="boton primario" type="button" disabled={ocupado || !lote} onClick={() => void leer('normal')}>
                    Firmar y registrar
                  </button>
                  <p className="tenue">Pruebas de seguridad</p>
                  <div className="fila">
                    <button className="boton" type="button" disabled={ocupado || !lote} onClick={() => void leer('repetida')}>
                      Repetir la anterior
                    </button>
                    <button className="boton" type="button" disabled={ocupado || !lote} onClick={() => void leer('alterada')}>
                      Alterar tras firmar
                    </button>
                  </div>
                </section>

                <section className="tarjeta">
                  <h2>Custodia</h2>
                  <Quien id="quien-despacha" actores={estado.actores} valor={quienDespacha} onCambio={setQuienDespacha} />
                  <button className="boton" type="button" disabled={ocupado || !lote} onClick={() => lote && void ejecutar('despachar', { idLote: lote.id, actor: quienDespacha }, `Lote ${lote.id} despachado`)}>
                    Despachar lote
                  </button>
                  <Quien id="quien-recibe" actores={estado.actores} valor={quienRecibe} onCambio={setQuienRecibe} />
                  <button className="boton" type="button" disabled={ocupado || !lote} onClick={() => lote && void ejecutar('recibir', { idLote: lote.id, actor: quienRecibe }, `Lote ${lote.id} recibido`)}>
                    Recibir lote
                  </button>
                </section>
              </div>

              <section className="tarjeta">
                <h2>Historial y alertas</h2>
                <p className="tenue">Fuera de la cadena: lo guarda el servidor para reportes</p>
                {estado.alertas.length > 0 && (
                  <ul className="alertas">
                    {estado.alertas.map(a => (
                      <li key={`${a.idLote}-${a.fecha}`}>
                        <span className="estado e4" aria-hidden="true" />
                        {a.texto}
                        <span className="tenue mono">{hora(a.fecha)}</span>
                      </li>
                    ))}
                  </ul>
                )}
                <div className="envoltura">
                  <table>
                    <thead>
                      <tr>
                        <th>Lectura</th>
                        <th>Hora</th>
                        <th className="num">Temperatura</th>
                        <th>Firma</th>
                      </tr>
                    </thead>
                    <tbody>
                      {(lote?.historial ?? []).map(l => (
                        <tr key={l.secuencia}>
                          <td className="mono">{l.secuencia}</td>
                          <td className="mono">{hora(l.fecha)}</td>
                          <td className={`num ${l.temperatura < estado.limites.minima || l.temperatura > estado.limites.maxima ? 'alerta' : ''}`}>{decimal(l.temperatura, 1)} °C</td>
                          <td className="mono tenue" title={l.firma}>
                            {corto(l.firma, 8, 6)}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                  {!lote?.historial.length && <p className="tenue vacio">Sin lecturas para este lote</p>}
                </div>
              </section>

              <section className="ficha" aria-label="Qué va dentro y fuera de la cadena">
                <dl>
                  <div>
                    <dt>Dentro de la cadena</dt>
                    <dd>{FICHA.dentro}</dd>
                  </div>
                  <div>
                    <dt>Fuera de la cadena</dt>
                    <dd>{FICHA.fuera}</dd>
                  </div>
                  <div>
                    <dt>Límite</dt>
                    <dd>{FICHA.limite}</dd>
                  </div>
                </dl>
                <p className="mono tenue">
                  Contrato {corto(estado.contrato)} · sonda {corto(estado.sonda)} · diseño guiado por unslop de Damir Sokolovsky
                </p>
              </section>
            </div>
          </div>
        )}
      </main>
    </div>
  )
}
