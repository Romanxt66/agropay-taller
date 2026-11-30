# Cadena Clara: taller de dinero programable

Cuatro casos con contratos inteligentes sobre una red local de práctica. Cada página tiene un diseño propio.

| Página | Contrato | Diseño propio |
|---|---|---|
| `/` | Portada con la ficha de cada caso | Una cadena de bloques |
| `/frio/` | `CadenaFrio`: lecturas firmadas por la sonda; fuera de 2 a 8 °C el lote queda en cuarentena | Equipo de refrigeración: pantalla digital y termómetro |
| `/miel/` | `CertificadoMiel`: humedad, HMF y delta de carbono; certificado y huella del informe | La colmena: celdas hexagonales y sello de lacre |
| `/votacion/` | `Votacion`: prueba de pertenencia (Merkle y firma), un voto por identidad y proceso | Mesa electoral: papeleta, casillas y palotes |
| `/agropay/` | `GarantiaAgroPay`: garantía y pago a productores (taller original) | La parcela |

Cada caso tiene una guía paso a paso y una bitácora de las llamadas aceptadas y rechazadas.

## Pagos en ETH (red de práctica)

| Caso | Quién paga | Quién cobra |
|---|---|---|
| Cadena de frío | El hospital deja precio y flete en custodia | Laboratorio y transportista al recibir; en cuarentena se reembolsa al hospital |
| Miel | La cooperativa paga el análisis (0,05 ETH) y el comprador el certificado | Laboratorio y cooperativa |
| Votación | El organizador financia cada proceso | Quien entrega cada voto (0,001 ETH); el sobrante vuelve al organizador. Quien vota no paga |
| AgroPay | El comprador deposita la garantía | El productor |

Todos cobran por retiro (`retirar`), con el saldo puesto en cero antes de transferir. No se usa Ethereum real.

**Límites que importan:** la cadena de frío no prueba que la sonda estuviera bien ubicada; los umbrales de la miel
no certifican un alimento; la votación **no es de conocimiento cero** (quien administre las llaves del censo puede
relacionar marcas con personas) y no resuelve la coerción. Las llaves de actores y votantes viven en el servidor
porque es una demostración.

## La web de AgroPay

- **Resumen:** garantía disponible, saldos pendientes, depósito de garantía y retiros, y un botón para reiniciar todas las cuentas (las 10 vuelven a 10.000 ETH y se despliega un contrato nuevo).
- **Lectura de lote:** el oráculo firma una lectura de temperatura y acidez, el servicio verifica firma y
  nonce, evalúa las reglas y, solo si cumple, autoriza el pago en el contrato. Incluye dos pruebas de
  seguridad: repetir una lectura y alterar un dato después de firmar.
- **Funciones del contrato:** `depositarGarantia`, `autorizarPago`, `retirar` y las consultas `oraculo`,
  `garantiaDisponible`, `saldoPendiente` y `loteAutorizado`, llamadas desde cualquiera de las 10 cuentas.
  Cuando el contrato revierte se muestra el error exacto de Solidity (`SoloOraculo`, `MontoInvalido`,
  `DireccionInvalida`, `LoteYaAutorizado`, `FondosInsuficientes`, `SinSaldoPendiente`, `FalloTransferencia`).
- **Laboratorio:** los contratos de `contracts/practica` en vivo (receptor que rechaza y ataque de
  reentrada) y el constructor con otra cuenta como oráculo o con la dirección cero.
- **Registro:** eventos del contrato proyectados en una tabla que se puede reconstruir desde la cadena.

La red es una red local de Hardhat que vive dentro del servidor: **los fondos no tienen valor monetario** y
todo se reinicia cuando el servidor arranca. Las cuentas de práctica son las que genera Hardhat por defecto
(sus claves son públicas), por eso nunca deben usarse en una red real.

## Cómo se arranca

```bash
npm install
npm run web:compilar   # compila el frontend en web/dist
npm run web            # http://localhost:8080
```

Para desarrollar el frontend con recarga: `npm run web` en una terminal y `cd web && npm run dev` en otra.

## Pruebas

```bash
npm test          # todas las etapas del taller, incluida la etapa 7 (API de la web)
npm run etapa:7   # solo la API de AgroPay
npm run etapa:8   # los tres casos nuevos
```

## Variables de entorno

| Nombre | Para qué |
|---|---|
| `PORT` | Puerto del servidor (por defecto 8080) |
| `WEB_DIR` | Carpeta del frontend compilado (opcional) |

## Notas

- `hardhat.config.js` configura dos compiladores: 0.8.34 (contratos principales) y 0.8.24 (`contracts/practica`).
- Las fuentes (Syne, Nunito Sans, Barlow, Fraunces, Archivo y Outfit, con licencia OFL) se sirven desde el mismo sitio.
