import { useState, type FormEvent } from 'react'
import { corto, encabezadoSalida, useCaso, type Actor } from '../comun/caso'
import { FICHAS } from '../comun/fichas'
import { Bitacora, Guia } from '../comun/guia'
import { eth } from '../format'
import { Dialogo } from '../ui'

interface Proceso {
  id: number
  titulo: string
  opciones: string[]
  abierto: boolean
  votos: number
  presupuestoWei: string
  resultados: number[]
  marcas: { marca: string; opcion: number; txHash: string }[]
}
interface Estado {
  contrato: string
  actores: Actor[]
  raiz: string
  custodiaWei: string
  recompensaWei: string
  censo: { indice: number; nombre: string; enCenso: boolean }[]
  procesos: Proceso[]
}

const FICHA = FICHAS.find(f => f.id === 'votacion')!

export function App() {
  const { estado, error, salida, bitacora, ocupado, ejecutar, reiniciar, recargar } = useCaso<Estado>('voto')
  const [elegido, setElegido] = useState(1)
  const [votante, setVotante] = useState('0')
  const [opcion, setOpcion] = useState(0)
  const [quienCierra, setQuienCierra] = useState('organizador')
  const [quienCrea, setQuienCrea] = useState('organizador')
  const [titulo, setTitulo] = useState('')
  const [opciones, setOpciones] = useState('Sí, No')
  const [confirmando, setConfirmando] = useState(false)
  const [presupuesto, setPresupuesto] = useState('0,01')
  const [aporte, setAporte] = useState('0,005')

  const proceso = estado?.procesos.find(p => p.id === elegido) ?? estado?.procesos[0]
  const seleccion = proceso && opcion < proceso.opciones.length ? opcion : 0

  const votar = (prueba: 'normal' | 'alterada') =>
    proceso &&
    ejecutar<{ txHash: string; marca: string }>('votar', { idProceso: proceso.id, votante: Number(votante), opcion: seleccion, prueba }, 'Voto verificado y contado', r => ({
      detalle: `Marca contra repetición: ${corto(r.marca, 10, 8)}`,
    }))

  const crear = async (e: FormEvent) => {
    e.preventDefault()
    const id = Math.max(0, ...(estado?.procesos.map(p => p.id) ?? [])) + 1
    const lista = opciones.split(',').map(o => o.trim()).filter(Boolean)
    const r = await ejecutar('crear', { idProceso: id, titulo, opciones: lista, presupuestoEth: presupuesto, actor: quienCrea }, `Proceso ${id} creado y financiado`)
    if (r) {
      setElegido(id)
      setOpcion(0)
      setTitulo('')
    }
  }

  const quien = (id: string, valor: string, onCambio: (v: string) => void) => (
    <label className="campo" htmlFor={id}>
      Quién llama
      <select id={id} value={valor} onChange={e => onCambio(e.target.value)}>
        {estado?.actores.map(a => (
          <option key={a.clave} value={a.clave}>
            {a.nombre}
          </option>
        ))}
      </select>
    </label>
  )

  const debe = (clave: string) => BigInt(estado?.actores.find(a => a.clave === clave)?.pendienteWei ?? '0')
  const pasos = [
    { texto: 'Votar', detalle: 'Elige persona y opción', hecho: !!proceso?.votos },
    { texto: 'Intentar votar dos veces', detalle: 'Repite con la misma persona', hecho: bitacora.some(r => r.revert === 'YaVoto') },
    { texto: 'Probar con alguien fuera del censo', detalle: 'El contrato debe rechazarlo', hecho: bitacora.some(r => r.revert === 'NoPerteneceAlGrupo') },
    { texto: 'Cerrar el proceso', detalle: 'Solo el organizador', hecho: !!proceso && !proceso.abierto },
    { texto: 'Cobrar', detalle: 'Organizador y observador pulsan Retirar', hecho: !!proceso && !proceso.abierto && debe('organizador') === 0n && debe('observador') === 0n },
  ]

  return (
    <>
      <header className="barra">
        <a className="marca" href="/">
          Cadena Clara
        </a>
        <nav aria-label="Casos">
          {FICHAS.map(f => (
            <a key={f.id} href={f.ruta} aria-current={f.id === 'votacion' ? 'page' : undefined}>
              {f.nombre}
            </a>
          ))}
        </nav>
      </header>

      <main>
        <div className="titulo">
          <div>
            <h1>Votación</h1>
            <p>{FICHA.regla}</p>
          </div>
          <button className="boton claro" type="button" disabled={ocupado} onClick={() => setConfirmando(true)}>
            Reiniciar caso
          </button>
        </div>

        {error && !estado && (
          <p className="aviso mal" role="alert">
            No pudimos cargar los datos. {error}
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
              {salida.tx && <code>Tx {corto(salida.tx, 10, 8)}</code>}
            </div>
          )}
        </div>

        {estado && proceso && (
          <>
            <div className="pestanas" role="group" aria-label="Procesos">
              {estado.procesos.map(p => (
                <button key={p.id} type="button" aria-pressed={p.id === proceso.id} onClick={() => { setElegido(p.id); setOpcion(0) }}>
                  Proceso {p.id}
                </button>
              ))}
            </div>

            <div className="mesa">
              <section className="papeleta">
                <p className="sello-estado">{proceso.abierto ? 'Urna abierta' : 'Urna cerrada'}</p>
                <h2>{proceso.titulo}</h2>
                <label className="campo" htmlFor="votante">
                  Persona votante
                  <select id="votante" value={votante} onChange={e => setVotante(e.target.value)}>
                    {estado.censo.map(c => (
                      <option key={c.indice} value={c.indice}>
                        {c.nombre}
                      </option>
                    ))}
                  </select>
                </label>
                <fieldset>
                  <legend>Marca una casilla</legend>
                  {proceso.opciones.map((o, i) => (
                    <label key={`${o}-${i}`} className="casilla">
                      <input type="radio" name="opcion" value={i} checked={seleccion === i} onChange={() => setOpcion(i)} />
                      <span className="cuadro" aria-hidden="true" />
                      {o}
                    </label>
                  ))}
                </fieldset>
                <button className="boton primario" type="button" disabled={ocupado} onClick={() => void votar('normal')}>
                  Firmar y depositar el voto
                </button>
                <button className="boton" type="button" disabled={ocupado} onClick={() => void votar('alterada')}>
                  Alterar el voto tras firmar
                </button>
              </section>

              <div className="columna">
                <Guia pasos={pasos} titulo="Jornada electoral" />
                <section className="hoja escrutinio">
                  <h2>Escrutinio</h2>
                  <p>
                    {proceso.votos} {proceso.votos === 1 ? 'voto contado' : 'votos contados'} · presupuesto {eth(proceso.presupuestoWei)} · {eth(estado.recompensaWei)} por entrega. Quien vota no paga
                  </p>
                  <dl>
                    {proceso.opciones.map((nombre, i) => (
                      <div key={`${nombre}-${i}`}>
                        <dt>{nombre}</dt>
                        <dd>
                          <span className="palotes" aria-hidden="true">
                            {Array.from({ length: Math.ceil(proceso.resultados[i] / 5) }, (_, g) => {
                              const enGrupo = Math.min(5, proceso.resultados[i] - g * 5)
                              return (
                                <span key={g} className={`grupo ${enGrupo === 5 ? 'lleno' : ''}`}>
                                  {Array.from({ length: Math.min(4, enGrupo) }, (_, k) => (
                                    <i key={k} />
                                  ))}
                                </span>
                              )
                            })}
                          </span>
                          <strong>{proceso.resultados[i]}</strong>
                        </dd>
                      </div>
                    ))}
                  </dl>
                </section>
              </div>
            </div>

            <div className="dos">
              <section className="hoja">
                <h2>Pagos en ETH</h2>
                <p>Dentro del contrato: {eth(estado.custodiaWei)}</p>
                <ul className="pagos">
                  {estado.actores.map(a => (
                    <li key={a.clave}>
                      <span>
                        <b>{a.nombre}</b>
                        <small>En cartera {eth(a.balanceWei)}</small>
                      </span>
                      <span>Por cobrar {eth(a.pendienteWei)}</span>
                      <button
                        className="boton"
                        type="button"
                        disabled={ocupado}
                        aria-label={`Retirar el pago de ${a.nombre}`}
                        onClick={() => void ejecutar<{ txHash: string; montoWei: string }>('retirar', { actor: a.clave }, 'Pago retirado', r => ({ titulo: `${a.nombre} retiró ${eth(r.montoWei)}` }))}
                      >
                        Retirar
                      </button>
                    </li>
                  ))}
                </ul>
              </section>

              <section className="hoja">
                <h2>Marcas contra repetición</h2>
                {proceso.marcas.length === 0 ? (
                  <p>Aún no hay votos. Cada voto deja una marca única, sin nombre ni dirección de la persona</p>
                ) : (
                  <ul className="marcas">
                    {proceso.marcas.map(m => (
                      <li key={m.marca}>
                        <code title={m.marca}>{corto(m.marca, 14, 10)}</code>
                        <span>{proceso.opciones[m.opcion]}</span>
                      </li>
                    ))}
                  </ul>
                )}
              </section>

              <section className="hoja">
                <h2>Financiar o cerrar</h2>
                <label className="campo" htmlFor="aporte">
                  Aporte al presupuesto (ETH)
                  <input id="aporte" inputMode="decimal" value={aporte} onChange={e => setAporte(e.target.value)} />
                </label>
                {quien('quien-cierra', quienCierra, setQuienCierra)}
                <button className="boton" type="button" disabled={ocupado} onClick={() => void ejecutar('financiar', { idProceso: proceso.id, montoEth: aporte, actor: quienCierra }, `Proceso ${proceso.id} financiado con ${aporte} ETH`)}>
                  Financiar proceso {proceso.id}
                </button>
                <button className="boton peligro" type="button" disabled={ocupado} onClick={() => void ejecutar('cerrar', { idProceso: proceso.id, actor: quienCierra }, `Proceso ${proceso.id} cerrado`)}>
                  Cerrar proceso {proceso.id}
                </button>
              </section>

              <form className="hoja" onSubmit={e => void crear(e)}>
                <h2>Crear otro proceso</h2>
                <label className="campo" htmlFor="titulo">
                  Título
                  <input id="titulo" value={titulo} maxLength={80} required onChange={e => setTitulo(e.target.value)} />
                </label>
                <label className="campo" htmlFor="opciones">
                  Opciones separadas por comas (2 a 5)
                  <input id="opciones" value={opciones} required onChange={e => setOpciones(e.target.value)} />
                </label>
                <label className="campo" htmlFor="presupuesto">
                  Presupuesto en ETH
                  <input id="presupuesto" inputMode="decimal" value={presupuesto} required onChange={e => setPresupuesto(e.target.value)} />
                </label>
                {quien('quien-crea', quienCrea, setQuienCrea)}
                <button className="boton" type="submit" disabled={ocupado}>
                  Crear proceso
                </button>
              </form>
            </div>

            <Bitacora registros={bitacora} />

            <section className="acta" aria-label="Qué va dentro y fuera de la cadena">
              <div>
                <h3>Dentro de la cadena</h3>
                <p>{FICHA.dentro}</p>
                <code>Raíz del grupo {corto(estado.raiz, 10, 8)}</code>
                <code>Contrato {corto(estado.contrato)}</code>
              </div>
              <div>
                <h3>Fuera de la cadena</h3>
                <p>{FICHA.fuera}</p>
                <p>{estado.censo.map(c => c.nombre).join(', ')}</p>
              </div>
              <div>
                <h3>Límite</h3>
                <p>{FICHA.limite}</p>
                <p>Esta práctica no es de conocimiento cero: quien administre las llaves del censo podría relacionar cada marca con una persona</p>
              </div>
            </section>
          </>
        )}
      </main>

      <Dialogo
        abierto={confirmando}
        titulo="¿Reiniciar la votación?"
        confirmar="Reiniciar"
        peligro
        onConfirmar={() => {
          setConfirmando(false)
          setElegido(1)
          setOpcion(0)
          void reiniciar()
        }}
        onCancelar={() => setConfirmando(false)}
      >
        <p>Se despliega un contrato nuevo, se generan llaves nuevas para el censo y se borran los votos.</p>
      </Dialogo>
    </>
  )
}
