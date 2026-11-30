// La ficha de cada caso, tal como la plantea el ejercicio.
export interface Ficha {
  id: 'agropay' | 'frio' | 'miel' | 'votacion'
  ruta: string
  nombre: string
  contrato: string
  actores: string
  regla: string
  dentro: string
  fuera: string
  limite: string
}

export const FICHAS: Ficha[] = [
  {
    id: 'frio',
    ruta: '/frio/',
    nombre: 'Cadena de frío',
    contrato: 'CadenaFrio',
    actores: 'Laboratorio, transportista y hospital',
    regla: 'Temperatura del lote. Fuera de 2 a 8 °C, el lote entra en cuarentena y no sale',
    dentro: 'Estado del lote y lecturas firmadas',
    fuera: 'Historial detallado, reportes y alertas',
    limite: 'No sustituye la vigilancia sanitaria ni prueba que la sonda estaba bien ubicada.',
  },
  {
    id: 'miel',
    ruta: '/miel/',
    nombre: 'Miel',
    contrato: 'CertificadoMiel',
    actores: 'Cooperativa, laboratorio y comprador',
    regla: 'Humedad hasta 20 %, HMF hasta 40 mg/kg y delta de carbono igual o menor que −24,5 ‰',
    dentro: 'Dictamen y certificado del lote',
    fuera: 'Informe completo del laboratorio',
    limite: 'Los umbrales del ejercicio no certifican la calidad de un alimento.',
  },
  {
    id: 'votacion',
    ruta: '/votacion/',
    nombre: 'Votación',
    contrato: 'Votacion',
    actores: 'Organizador, votantes y observadores',
    regla: 'Pertenencia al grupo de votantes. Una prueba válida por identidad y por proceso',
    dentro: 'Prueba verificada, marca contra repetición y conteo',
    fuera: 'Censo y datos personales de los votantes',
    limite: 'No resuelve la coerción ni todos los requisitos de una elección pública.',
  },
  {
    id: 'agropay',
    ruta: '/agropay/',
    nombre: 'AgroPay',
    contrato: 'GarantiaAgroPay',
    actores: 'Comprador, oráculo y productores',
    regla: 'Temperatura máxima 4 °C y acidez de 14 a 18. Solo un lote conforme libera el pago',
    dentro: 'Garantía, saldos y lotes pagados',
    fuera: 'Lecturas firmadas y proyección de eventos',
    limite: 'Red de práctica: los fondos no tienen valor monetario.',
  },
]
