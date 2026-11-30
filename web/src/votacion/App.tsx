import { useState, type FormEvent } from 'react'
import { corto, encabezadoSalida, useCaso, type Actor } from '../comun/caso'
import { FICHAS } from '../comun/fichas'
import { eth } from '../format'
import { Backdrop, Button, Card, Glass, Input, PageTitle } from './design/components'
import { ConfirmDialog } from './design/Confirm'
import { Select } from './design/Select'
import { useTheme } from './design/theme'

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
  const { estado, error, salida, ocupado, ejecutar, reiniciar, recargar } = useCaso<Estado>('voto')
  const { choice, cycle } = useTheme()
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
  const mayor = Math.max(1, ...(proceso?.resultados ?? []))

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
    <Select id={id} label="Quién llama" value={valor} onChange={e => onCambio(e.target.value)}>
      {estado?.actores.map(a => (
        <option key={a.clave} value={a.clave}>
          {a.nombre}
        </option>
      ))}
    </Select>
  )

  return (
    <Backdrop>
      <div className="cr-shell">
        <Glass as="header" className="cr-topbar urna-barra">
          <a className="cr-brand" href="/">
            Cadena Clara
          </a>
          <nav className="urna-nav" aria-label="Casos">
            {FICHAS.map(f => (
              <a key={f.id} href={f.ruta} aria-current={f.id === 'votacion' ? 'page' : undefined}>
                {f.nombre}
              </a>
            ))}
          </nav>
          <span className="cr-spacer" />
          <Button
            variant="ghost"
            icon={choice === 'dark' ? 'moon' : 'sun'}
            onClick={cycle}
            aria-label={`Tema: ${choice === 'system' ? 'automático' : choice === 'light' ? 'claro' : 'oscuro'}. Toca para cambiarlo`}
          />
        </Glass>

        <main className="cr-main">
          <div className="cr-page-head">
            <PageTitle title="Votación" headline="Un voto por *identidad* y proceso." />
            <Button variant="danger" disabled={ocupado} onClick={() => setConfirmando(true)}>
              Reiniciar caso
            </Button>
          </div>

          {error && !estado && (
            <Glass padded className="cr-load-error">
              <p>No pudimos cargar los datos. {error}</p>
              <Button variant="primary" onClick={() => void recargar()}>
                Reintentar
              </Button>
            </Glass>
          )}
          <div role="status" aria-live="polite">
            {salida && (
              <Glass padded size="md" className={`urna-salida ${salida.ok ? '' : 'mal'}`}>
                <strong>{encabezadoSalida(salida)}</strong>
                {salida.detalle && <span className="cr-muted">{salida.detalle}</span>}
                {salida.tx && <span className="urna-mono">Tx {corto(salida.tx, 10, 8)}</span>}
              </Glass>
            )}
          </div>

          {estado && proceso && (
            <>
              <div className="urna-procesos" role="group" aria-label="Procesos">
                {estado.procesos.map(p => (
                  <Button key={p.id} variant={p.id === proceso.id ? 'primary' : 'glass'} aria-pressed={p.id === proceso.id} onClick={() => { setElegido(p.id); setOpcion(0) }}>
                    Proceso {p.id}
                  </Button>
                ))}
              </div>

              <div className="cr-grid-cols">
                <Card title={proceso.titulo} action={<span className="cr-badge">{proceso.abierto ? 'Abierto' : 'Cerrado'}</span>}>
                  <p className="cr-muted body">
                    {proceso.votos} {proceso.votos === 1 ? 'voto contado' : 'votos contados'} en la cadena
                  </p>
                  <p className="caption cr-muted">
                    Presupuesto {eth(proceso.presupuestoWei)} · {eth(estado.recompensaWei)} por cada voto entregado. Quien vota no paga
                  </p>
                  <div className="urna-barras">
                    {proceso.opciones.map((nombre, i) => (
                      <div key={`${proceso.id}-${nombre}-${i}`} className="urna-barra-fila">
                        <div className="cr-budget-head">
                          <span className="body">{nombre}</span>
                          <span className="amount-sm">{proceso.resultados[i]}</span>
                        </div>
                        <div className="cr-track" role="progressbar" aria-label={`Votos por ${nombre}`} aria-valuemin={0} aria-valuemax={mayor} aria-valuenow={proceso.resultados[i]}>
                          <div className="cr-fill" style={{ transform: `scaleX(${proceso.resultados[i] / mayor})` }} />
                        </div>
                      </div>
                    ))}
                  </div>
                </Card>

                <Card title="Votar">
                  <div className="urna-form">
                    <Select id="votante" label="Persona votante" value={votante} onChange={e => setVotante(e.target.value)}>
                      {estado.censo.map(c => (
                        <option key={c.indice} value={c.indice}>
                          {c.nombre}
                        </option>
                      ))}
                    </Select>
                    <Select id="opcion" label="Opción" value={String(seleccion)} onChange={e => setOpcion(Number(e.target.value))}>
                      {proceso.opciones.map((o, i) => (
                        <option key={`${o}-${i}`} value={i}>
                          {o}
                        </option>
                      ))}
                    </Select>
                    <Button variant="primary" icon="check" disabled={ocupado} onClick={() => void votar('normal')}>
                      Firmar y votar
                    </Button>
                    <p className="caption cr-muted">Pruebas: vota dos veces con la misma persona, elige a quien está fuera del censo o cambia el voto después de firmarlo</p>
                    <Button disabled={ocupado} onClick={() => void votar('alterada')}>
                      Alterar el voto tras firmar
                    </Button>
                  </div>
                </Card>
              </div>

              <Card title="Pagos en ETH" action={<span className="cr-badge">{eth(estado.custodiaWei)} en el contrato</span>}>
                <div role="list" aria-label="Pagos por actor">
                  {estado.actores.map(a => (
                    <div key={a.clave} role="listitem" className="cr-row-split">
                      <div>
                        <div className="body">{a.nombre}</div>
                        <div className="caption cr-muted">En cartera {eth(a.balanceWei)}</div>
                      </div>
                      <span className="amount-sm">Por cobrar {eth(a.pendienteWei)}</span>
                      <Button
                        disabled={ocupado}
                        aria-label={`Retirar el pago de ${a.nombre}`}
                        onClick={() => void ejecutar<{ txHash: string; montoWei: string }>('retirar', { actor: a.clave }, 'Pago retirado', r => ({ titulo: `${a.nombre} retiró ${eth(r.montoWei)}` }))}
                      >
                        Retirar
                      </Button>
                    </div>
                  ))}
                </div>
              </Card>

              <Card title="Marcas contra repetición">
                {proceso.marcas.length === 0 ? (
                  <p className="cr-empty">Aún no hay votos. Cada voto deja una marca única, sin nombre ni dirección de la persona.</p>
                ) : (
                  <div role="list" aria-label="Marcas de este proceso">
                    {proceso.marcas.map(m => (
                      <div key={m.marca} role="listitem" className="cr-row-split">
                        <span className="urna-mono" title={m.marca}>
                          {corto(m.marca, 14, 10)}
                        </span>
                        <span className="cr-badge">{proceso.opciones[m.opcion]}</span>
                      </div>
                    ))}
                  </div>
                )}
              </Card>

              <div className="cr-grid-cols">
                <Card title="Financiar o cerrar">
                  <div className="urna-form">
                    <Input label="Aporte al presupuesto (ETH)" value={aporte} inputMode="decimal" onChange={e => setAporte(e.target.value)} />
                    <Button disabled={ocupado} onClick={() => void ejecutar('financiar', { idProceso: proceso.id, montoEth: aporte, actor: quienCierra }, `Proceso ${proceso.id} financiado con ${aporte} ETH`)}>
                      Financiar proceso {proceso.id}
                    </Button>
                    {quien('quien-cierra', quienCierra, setQuienCierra)}
                    <Button disabled={ocupado} onClick={() => void ejecutar('cerrar', { idProceso: proceso.id, actor: quienCierra }, `Proceso ${proceso.id} cerrado`)}>
                      Cerrar proceso {proceso.id}
                    </Button>
                  </div>
                </Card>
                <Card title="Crear otro proceso">
                  <form className="urna-form" onSubmit={e => void crear(e)}>
                    <Input label="Título" value={titulo} maxLength={80} required onChange={e => setTitulo(e.target.value)} />
                    <Input label="Opciones separadas por comas (2 a 5)" value={opciones} required onChange={e => setOpciones(e.target.value)} />
                    <Input label="Presupuesto en ETH" value={presupuesto} inputMode="decimal" required onChange={e => setPresupuesto(e.target.value)} />
                    {quien('quien-crea', quienCrea, setQuienCrea)}
                    <Button type="submit" icon="plus" disabled={ocupado}>
                      Crear proceso
                    </Button>
                  </form>
                </Card>
              </div>

              <div className="cr-grid-cols">
                <Card title="Dentro de la cadena">
                  <p className="body">{FICHA.dentro}</p>
                  <p className="caption cr-muted urna-mono">Raíz del grupo {corto(estado.raiz, 10, 8)}</p>
                  <p className="caption cr-muted urna-mono">Contrato {corto(estado.contrato)}</p>
                </Card>
                <Card title="Fuera de la cadena">
                  <p className="body">{FICHA.fuera}</p>
                  <ul className="urna-censo">
                    {estado.censo.map(c => (
                      <li key={c.indice} className="caption cr-muted">
                        {c.nombre}
                      </li>
                    ))}
                  </ul>
                </Card>
                <Card title="Límites">
                  <p className="body">{FICHA.limite}</p>
                  <p className="caption cr-muted">Esta práctica no es de conocimiento cero: quien administre las llaves del censo podría relacionar cada marca con una persona.</p>
                </Card>
              </div>
            </>
          )}
        </main>
      </div>

      <ConfirmDialog
        open={confirmando}
        title="¿Reiniciar la votación?"
        confirmLabel="Reiniciar"
        onConfirm={() => {
          setConfirmando(false)
          setElegido(1)
          setOpcion(0)
          void reiniciar()
        }}
        onCancel={() => setConfirmando(false)}
      >
        Se despliega un contrato nuevo, se generan llaves nuevas para el censo y se borran los votos.
      </ConfirmDialog>
    </Backdrop>
  )
}
