import { useState, type FormEvent } from 'react'
import { corto, decimal, encabezadoSalida, useCaso, type Actor } from '../comun/caso'
import { FICHAS } from '../comun/fichas'
import { eth } from '../format'
import { Dialogo } from '../ui'

interface Informe {
  lote: number
  humedadPorcentaje: number
  hmfMgPorKg: number
  delta13cPorMil: number
  laboratorio: string
  fecha: string
}
interface Lote {
  id: number
  dictaminado: boolean
  aprobado: boolean
  incumplimientos: string[]
  huella: string | null
  comprador: string | null
  informe: Informe | null
  precioWei: string
  cancelado: boolean
}
interface Estado {
  contrato: string
  actores: Actor[]
  custodiaWei: string
  tarifaWei: string
  limites: { humedadMaxima: number; hmfMaximo: number; deltaMaximo: number }
  lotes: Lote[]
}

const FICHA = FICHAS.find(f => f.id === 'miel')!

function Quien({ id, actores, valor, onCambio }: { id: string; actores: Actor[]; valor: string; onCambio: (v: string) => void }) {
  return (
    <div className="campo">
      <label htmlFor={id}>Quién llama</label>
      <select id={id} value={valor} onChange={e => onCambio(e.target.value)}>
        {actores.map(a => (
          <option key={a.clave} value={a.clave}>
            {a.nombre}
          </option>
        ))}
      </select>
    </div>
  )
}

/** Una medida frente a su límite: cumple si queda en la zona verde. */
function Medida({ nombre, valor, unidad, minimo, maximo, limite }: { nombre: string; valor: number; unidad: string; minimo: number; maximo: number; limite: number }) {
  const pct = (v: number) => Math.min(100, Math.max(0, ((v - minimo) / (maximo - minimo)) * 100))
  const ok = valor <= limite
  return (
    <div className="banda-fila">
      <div className="banda-cab">
        <strong>{nombre}</strong>
        <span className={`etiqueta ${ok ? 'si' : 'no'}`}>
          {decimal(valor)} {unidad} · {ok ? 'cumple' : 'no cumple'}
        </span>
      </div>
      <div className="pista" role="img" aria-label={`${nombre}: ${decimal(valor)} ${unidad}, límite ${decimal(limite)}. ${ok ? 'Cumple' : 'No cumple'}`}>
        <div className="zona" style={{ left: 0, width: `${pct(limite)}%` }} />
        <div className={`marca ${ok ? 'ok' : 'fuera'}`} style={{ left: `${pct(valor)}%` }} />
      </div>
      <div className="escala">
        <span>{decimal(minimo)}</span>
        <span>
          máximo {decimal(limite)} {unidad}
        </span>
        <span>{decimal(maximo)}</span>
      </div>
    </div>
  )
}

export function App() {
  const { estado, error, salida, ocupado, ejecutar, reiniciar, recargar } = useCaso<Estado>('miel')
  const [elegido, setElegido] = useState<number | null>(null)
  const [nuevo, setNuevo] = useState('201')
  const [humedad, setHumedad] = useState(18)
  const [hmf, setHmf] = useState(22)
  const [delta, setDelta] = useState(-25.8)
  const [quienRegistra, setQuienRegistra] = useState('cooperativa')
  const [quienDictamina, setQuienDictamina] = useState('laboratorio')
  const [quienCompra, setQuienCompra] = useState('comprador')
  const [verificacion, setVerificacion] = useState<{ id: number; coincide: boolean; alterado: boolean; informe: Informe } | null>(null)
  const [confirmando, setConfirmando] = useState(false)
  const [precio, setPrecio] = useState('0,5')
  const [monto, setMonto] = useState('')

  const lote = estado?.lotes.find(l => l.id === elegido) ?? estado?.lotes.at(-1)
  const rechazado = !!lote?.dictaminado && !lote.aprobado
  // Un lote rechazado se detiene en el dictamen
  const paso = !lote ? 0 : !lote.dictaminado ? 1 : rechazado ? 1 : !lote.comprador ? 2 : 3

  const registrar = async (e: FormEvent) => {
    e.preventDefault()
    const id = Number(nuevo)
    const r = await ejecutar('registrar', { idLote: id, precioEth: precio, actor: quienRegistra }, `Lote ${id} registrado`)
    if (r) {
      setElegido(id)
      setNuevo(String(id + 1))
    }
  }

  const verificar = async (alterar: boolean) => {
    if (!lote) return
    const r = await ejecutar<{ txHash?: string; coincide: boolean; informe: Informe }>('verificar', { idLote: lote.id, alterar }, 'Informe comparado con la huella', r => ({
      ok: r.coincide,
      titulo: r.coincide ? 'El informe coincide con la huella guardada' : 'El informe no coincide: fue alterado',
    }))
    if (r) setVerificacion({ id: lote.id, coincide: r.coincide, alterado: alterar, informe: r.informe })
  }

  return (
    <>
      <header className="barra">
        <a className="logo" href="/">
          Cadena<em>Clara</em>
        </a>
        <nav className="menu-pildoras" aria-label="Casos">
          {FICHAS.map(f => (
            <a key={f.id} href={f.ruta} aria-current={f.id === 'miel' ? 'page' : undefined}>
              {f.nombre}
            </a>
          ))}
        </nav>
      </header>

      <main className="zona-trabajo miel">
        <div className="cabecera">
          <div>
            <span className="antetitulo">Contrato CertificadoMiel</span>
            <h1>
              Miel con <em className="destaque">dictamen</em>
            </h1>
            <p>{FICHA.regla}</p>
          </div>
          <button className="btn btn-peligro btn-chico" type="button" disabled={ocupado} onClick={() => setConfirmando(true)}>
            Reiniciar caso
          </button>
        </div>

        {error && !estado && (
          <div className="aviso mal" role="alert">
            <span>{error}</span>
            <span>
              <button className="btn btn-chico" type="button" onClick={() => void recargar()}>
                Reintentar
              </button>
            </span>
          </div>
        )}
        <div role="status" aria-live="polite">
          {salida && (
            <div className={`aviso ${salida.ok ? '' : salida.revert ? 'alerta' : 'mal'}`}>
              <span>{encabezadoSalida(salida)}</span>
              {salida.detalle && <span className="detalle">{salida.detalle}</span>}
              {salida.tx && <span className="codigo">Tx {corto(salida.tx, 10, 8)}</span>}
            </div>
          )}
        </div>

        {estado && (
          <>
            <ol className="ruta" aria-label="Recorrido del lote seleccionado">
              {['Cooperativa registra', 'Laboratorio dictamina', 'Comprador adquiere'].map((t, i) => (
                <li key={t} className={rechazado && i === 1 ? 'fallo' : i < paso ? 'hecha' : i === paso ? 'actual' : ''}>
                  <span aria-hidden="true">{rechazado && i === 1 ? '✕' : i < paso ? '✓' : i + 1}</span>
                  <b>{rechazado && i === 1 ? 'Lote rechazado' : t}</b>
                </li>
              ))}
            </ol>

            <div className="rejilla-3 lotes-fila">
              <form className="tarjeta color-1" onSubmit={e => void registrar(e)}>
                <h3>1. Registrar lote</h3>
                <div className="campo">
                  <label htmlFor="nuevo">Número de lote</label>
                  <input id="nuevo" type="number" min={1} value={nuevo} onChange={e => setNuevo(e.target.value)} />
                </div>
                <div className="campo">
                  <label htmlFor="precio">Precio del certificado (ETH)</label>
                  <input id="precio" inputMode="decimal" value={precio} onChange={e => setPrecio(e.target.value)} />
                </div>
                <Quien id="quien-registra" actores={estado.actores} valor={quienRegistra} onCambio={setQuienRegistra} />
                <button className="btn btn-lleno" type="submit" disabled={ocupado}>
                  Registrar y pagar {eth(estado.tarifaWei)}
                </button>
                <p className="meta">La tarifa del análisis queda en custodia para el laboratorio</p>
              </form>

              <section className="tarjeta color-2">
                <h3>2. Dictaminar</h3>
                <div className="campo">
                  <label htmlFor="humedad">Humedad (%)</label>
                  <input id="humedad" type="number" step="0.01" min={0} max={100} value={humedad} onChange={e => setHumedad(Number(e.target.value))} />
                </div>
                <div className="campo">
                  <label htmlFor="hmf">HMF (mg/kg)</label>
                  <input id="hmf" type="number" step="0.1" min={0} max={1000} value={hmf} onChange={e => setHmf(Number(e.target.value))} />
                </div>
                <div className="campo">
                  <label htmlFor="delta">Delta de carbono (‰)</label>
                  <input id="delta" type="number" step="0.01" min={-40} max={0} value={delta} onChange={e => setDelta(Number(e.target.value))} />
                </div>
                <Quien id="quien-dictamina" actores={estado.actores} valor={quienDictamina} onCambio={setQuienDictamina} />
                <button className="btn btn-lleno" type="button" disabled={ocupado || !lote} onClick={() => lote && void ejecutar('dictaminar', { idLote: lote.id, humedad, hmf, delta, actor: quienDictamina }, `Dictamen del lote ${lote.id} emitido`)}>
                  Emitir dictamen
                </button>
                <button className="btn btn-chico" type="button" disabled={ocupado || !lote} onClick={() => lote && void ejecutar('cancelar', { idLote: lote.id, actor: quienRegistra }, `Análisis del lote ${lote.id} cancelado, tarifa por devolver`)}>
                  Cancelar análisis
                </button>
              </section>

              <section className="tarjeta color-4">
                <h3>3. Adquirir</h3>
                <p>El comprador solo puede adquirir un certificado aprobado, y una sola vez</p>
                <div className="campo">
                  <label htmlFor="monto">Pago (ETH)</label>
                  <input id="monto" inputMode="decimal" value={monto} placeholder={lote ? `Exacto: ${eth(lote.precioWei)}` : ''} onChange={e => setMonto(e.target.value)} />
                </div>
                <Quien id="quien-compra" actores={estado.actores} valor={quienCompra} onCambio={setQuienCompra} />
                <button className="btn btn-lleno" type="button" disabled={ocupado || !lote} onClick={() => lote && void ejecutar('adquirir', { idLote: lote.id, montoEth: monto.trim() || undefined, actor: quienCompra }, `Certificado del lote ${lote.id} pagado y adquirido`)}>
                  Pagar y adquirir
                </button>
              </section>
            </div>

            <section className="tarjeta">
              <h2>Medidas del formulario frente a los límites</h2>
              <div className="banda">
                <Medida nombre="Humedad" valor={humedad} unidad="%" minimo={10} maximo={30} limite={estado.limites.humedadMaxima} />
                <Medida nombre="HMF" valor={hmf} unidad="mg/kg" minimo={0} maximo={80} limite={estado.limites.hmfMaximo} />
                <Medida nombre="Delta de carbono" valor={delta} unidad="‰" minimo={-30} maximo={-20} limite={estado.limites.deltaMaximo} />
              </div>
            </section>

            <div className="rejilla-2">
              <section className="tarjeta">
                <h2>Lotes</h2>
                {estado.lotes.length === 0 && <p className="vacio">Aún no hay lotes. Registra el primero.</p>}
                <div className="filtros">
                  {estado.lotes.map(l => (
                    <button key={l.id} type="button" aria-pressed={l.id === lote?.id} onClick={() => setElegido(l.id)}>
                      Lote {l.id} · {l.cancelado ? 'cancelado' : !l.dictaminado ? 'sin dictamen' : l.aprobado ? 'aprobado' : 'rechazado'}
                    </button>
                  ))}
                </div>
              </section>

              <section className="tarjeta certificado" aria-live="polite">
                {lote?.dictaminado && <span key={`${lote.id}-${lote.aprobado}`} className={`sello ${lote.aprobado ? '' : 'rechazado'}`}>{lote.aprobado ? 'Aprobado' : 'Rechazado'}</span>}
                <h2>{lote ? `Certificado ${lote.id}` : 'Certificado'}</h2>
                {!lote?.dictaminado && <p className="intro">{lote?.cancelado ? 'El análisis fue cancelado' : 'Todavía no hay dictamen para este lote'}</p>}
                {lote && <p className="meta">Precio del certificado: {eth(lote.precioWei)}</p>}
                {lote?.dictaminado && (
                  <>
                    {lote.aprobado ? <p>Cumple las tres reglas del ejercicio</p> : <p>No cumple: {lote.incumplimientos.join(', ')}</p>}
                    <p className="meta">{lote.comprador ? `Adquirido por el comprador ${corto(lote.comprador)}` : 'Sin comprador'}</p>
                    <div className="copiable">
                      <span className="meta">Huella en la cadena</span>
                      <code className="codigo">{lote.huella}</code>
                    </div>
                  </>
                )}
              </section>
            </div>

            <section className="tarjeta">
              <h2>Pagos en ETH</h2>
              <p className="intro">Dentro del contrato: {eth(estado.custodiaWei)}. Cada actor retira lo que le deben.</p>
              <div className="rejilla-3">
                {estado.actores.map((a, i) => (
                  <article key={a.clave} className={`paso-ficha pago-ficha ${['color-1', 'color-2', 'color-4'][i]}`}>
                    <h3>{a.nombre}</h3>
                    <span className="rotulo">Por cobrar</span>
                    <strong className="monto">{eth(a.pendienteWei)}</strong>
                    <span className="meta">En cartera {eth(a.balanceWei)}</span>
                    <button
                      className="btn btn-chico"
                      type="button"
                      disabled={ocupado}
                      aria-label={`Retirar el pago de ${a.nombre}`}
                      onClick={() => void ejecutar<{ txHash: string; montoWei: string }>('retirar', { actor: a.clave }, 'Pago retirado', r => ({ titulo: `${a.nombre} retiró ${eth(r.montoWei)}` }))}
                    >
                      Retirar
                    </button>
                  </article>
                ))}
              </div>
            </section>

            <section className="tarjeta">
              <h2>Informe completo</h2>
              <p className="intro">Fuera de la cadena. La cadena solo guarda su huella, así cualquier cambio se nota.</p>
              {lote?.informe ? (
                <>
                  <pre className="informe">{JSON.stringify(verificacion?.id === lote.id ? verificacion.informe : lote.informe, null, 2)}</pre>
                  <div className="fila">
                    <button className="btn btn-chico" type="button" disabled={ocupado} onClick={() => void verificar(false)}>
                      Verificar informe original
                    </button>
                    <button className="btn btn-chico" type="button" disabled={ocupado} onClick={() => void verificar(true)}>
                      Verificar una copia alterada
                    </button>
                    {verificacion?.id === lote.id && <span className={`etiqueta ${verificacion.coincide ? 'si' : 'no'}`}>{verificacion.coincide ? 'Coincide' : 'No coincide'}</span>}
                  </div>
                </>
              ) : (
                <p className="vacio">El informe aparece cuando el laboratorio dictamina el lote.</p>
              )}
            </section>

            <div className="rejilla-3">
              <article className="paso-ficha color-4">
                <h3>Dentro</h3>
                <p>{FICHA.dentro}</p>
              </article>
              <article className="paso-ficha color-2">
                <h3>Fuera</h3>
                <p>{FICHA.fuera}</p>
              </article>
              <article className="paso-ficha color-3">
                <h3>Límite</h3>
                <p>{FICHA.limite}</p>
              </article>
            </div>
            <p className="meta">Contrato {corto(estado.contrato)} en la red de práctica</p>
          </>
        )}
      </main>

      <Dialogo
        abierto={confirmando}
        titulo="¿Reiniciar el caso de la miel?"
        confirmar="Reiniciar"
        peligro
        onConfirmar={() => {
          setConfirmando(false)
          setElegido(null)
          setVerificacion(null)
          void reiniciar()
        }}
        onCancelar={() => setConfirmando(false)}
      >
        <p className="meta">Se despliega un contrato nuevo y se borran los lotes e informes.</p>
      </Dialogo>
    </>
  )
}
