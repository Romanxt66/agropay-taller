import { useCallback, useEffect, useRef, useState } from 'react'
import { api, ErrorApi } from '../api'
import type { Registro } from './guia'

export interface Actor {
  clave: string
  nombre: string
  direccion: string
  balanceWei: string
  pendienteWei: string
}

/** Resultado de una llamada a un contrato: confirmada o revertida con el nombre del error. */
export interface Salida {
  ok: boolean
  titulo: string
  detalle?: string
  revert?: string
  tx?: string
}

export const corto = (v: string, inicio = 6, fin = 4) => (v.length > inicio + fin + 1 ? `${v.slice(0, inicio)}…${v.slice(-fin)}` : v)

export const decimal = (n: number, maximo = 2) => new Intl.NumberFormat('es-CO', { maximumFractionDigits: maximo }).format(n)

export const hora = (iso: string) =>
  new Intl.DateTimeFormat('es-CO', { timeZone: 'America/Bogota', hour: '2-digit', minute: '2-digit', second: '2-digit' }).format(new Date(iso))

/** Estado de un caso y las llamadas a su contrato. */
export function useCaso<T>(caso: 'frio' | 'miel' | 'voto') {
  const [estado, setEstado] = useState<T | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [salida, setSalida] = useState<Salida | null>(null)
  const [bitacora, setBitacora] = useState<Registro[]>([])
  const contador = useRef(0)

  /** Muestra el resultado y lo anota en la bitácora (las últimas doce llamadas). */
  const anotar = useCallback((s: Salida) => {
    setSalida(s)
    contador.current += 1
    const registro = { ...s, n: contador.current, hora: hora(new Date().toISOString()) }
    setBitacora(b => [registro, ...b].slice(0, 12))
  }, [])
  const [ocupado, setOcupado] = useState(false)

  const recargar = useCallback(async () => {
    try {
      setEstado(await api<T>(`/casos/${caso}`))
      setError(null)
    } catch (e) {
      setError(e instanceof Error ? e.message : 'No pudimos cargar los datos.')
    }
  }, [caso])

  useEffect(() => {
    void recargar()
  }, [recargar])

  const ejecutar = useCallback(
    async <R extends { txHash?: string }>(accion: string, cuerpo: unknown, titulo: string, alTerminar?: (r: R) => Partial<Salida>) => {
      setOcupado(true)
      try {
        const r = await api<R>(`/casos/${caso}/${accion}`, cuerpo)
        anotar({ ok: true, titulo, tx: r.txHash, ...alTerminar?.(r) })
        return r
      } catch (e) {
        anotar({
          ok: false,
          titulo,
          detalle: e instanceof Error ? e.message : 'No pudimos completar la acción.',
          revert: e instanceof ErrorApi ? e.revert : undefined,
        })
        return null
      } finally {
        await recargar()
        setOcupado(false)
      }
    },
    [caso, recargar, anotar],
  )

  const reiniciar = useCallback(
    () => ejecutar('reiniciar', {}, 'Caso reiniciado: contrato nuevo y datos en cero'),
    [ejecutar],
  )

  return { estado, error, salida, bitacora, ocupado, recargar, ejecutar, reiniciar }
}

export const encabezadoSalida = (s: Salida) =>
  s.ok || !s.detalle ? s.titulo : s.revert ? `El contrato revirtió: ${s.revert}` : `No se pudo completar: ${s.titulo}`
