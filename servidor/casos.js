// Los tres casos del ejercicio (cadena de frío, miel y votación) sobre la misma red local.
// En cada caso, lo que la tabla del ejercicio deja «fuera de la cadena» vive aquí, en memoria.

const MAX_REGISTROS = 20;
const ESTADOS_FRIO = ['Sin registrar', 'En laboratorio', 'En tránsito', 'Recibido', 'En cuarentena'];
const REGLAS_MIEL = ['Humedad', 'HMF', 'Delta de carbono'];
const VOTANTES = 6;

function crearCasos({ ethers, cuentas, fabrica, ErrorServicio }) {
  const [labFrio, transportista, hospital, sonda, cooperativa, labMiel, comprador, organizador, externo] = cuentas;
  const ahora = () => new Date().toISOString();

  const falla = (mensaje, estado = 400) => new ErrorServicio(estado, mensaje);

  function entero(valor, nombre, min, max) {
    if (!Number.isInteger(valor) || valor < min || valor > max) throw falla(`${nombre} debe ser un entero entre ${min} y ${max}.`);
    return valor;
  }

  /** Número con un máximo de decimales, convertido al entero que usa el contrato. */
  function escalado(valor, nombre, min, max, decimales) {
    const factor = 10 ** decimales;
    if (typeof valor !== 'number' || !Number.isFinite(valor) || valor < min || valor > max) {
      throw falla(`${nombre} debe ser un número entre ${min} y ${max}.`);
    }
    if (Math.abs(valor * factor - Math.round(valor * factor)) > 1e-6) throw falla(`${nombre} admite hasta ${decimales} decimales.`);
    return Math.round(valor * factor);
  }

  function actorDe(mapa, clave) {
    if (!Object.hasOwn(mapa, clave)) throw falla('Elige quién hace la llamada.');
    return mapa[clave].cuenta;
  }

  const describirActores = mapa =>
    Object.entries(mapa).map(([clave, a]) => ({ clave, nombre: a.nombre, direccion: a.cuenta.address }));

  const enviar = async promesa => (await (await promesa).wait()).hash;

  // =================================================================================== Cadena de frío
  const actoresFrio = {
    laboratorio: { nombre: 'Laboratorio', cuenta: labFrio },
    transportista: { nombre: 'Transportista', cuenta: transportista },
    hospital: { nombre: 'Hospital', cuenta: hospital },
  };
  let frio;

  async function desplegarFrio() {
    const contrato = await (await fabrica('CadenaFrio')).deploy(labFrio.address, transportista.address, hospital.address, sonda.address);
    await contrato.waitForDeployment();
    frio = { contrato, lotes: new Map(), alertas: [] };
  }

  const loteFrio = id => {
    const lote = frio.lotes.get(id);
    if (!lote) throw falla(`El lote ${id} no está registrado.`, 409);
    return lote;
  };

  const accionesFrio = {
    async registrar({ idLote, actor = 'laboratorio' }) {
      const id = entero(idLote, 'El número de lote', 1, 1_000_000_000);
      if (frio.lotes.size >= MAX_REGISTROS && !frio.lotes.has(id)) throw falla('Se alcanzó el máximo de lotes. Reinicia el caso.', 409);
      const txHash = await enviar(frio.contrato.connect(actorDe(actoresFrio, actor)).registrarLote(id));
      frio.lotes.set(id, { id, historial: [], ultimoPaquete: null, despachado: false });
      return { txHash };
    },

    async lectura({ idLote, temperatura, prueba = 'normal' }) {
      const id = entero(idLote, 'El número de lote', 1, 1_000_000_000);
      const decimas = escalado(temperatura, 'La temperatura', -40, 60, 1);
      if (!['normal', 'repetida', 'alterada'].includes(prueba)) throw falla('La prueba solicitada no existe.');
      const lote = loteFrio(id);

      let paquete;
      if (prueba === 'repetida') {
        if (!lote.ultimoPaquete) throw falla('Todavía no hay una lectura anterior de este lote que repetir.', 409);
        paquete = lote.ultimoPaquete;
      } else {
        const secuencia = Number((await frio.contrato.lotes(id)).lecturas) + 1;
        const firma = await sonda.signMessage(ethers.getBytes(await frio.contrato.resumenLectura(id, decimas, secuencia)));
        // «Alterada»: se firma una temperatura y se entrega otra
        const entregada = prueba === 'alterada' ? (decimas === 50 ? 40 : 50) : decimas;
        paquete = { id, temperatura: entregada, secuencia, firma };
      }

      const antes = Number((await frio.contrato.lotes(id)).estado);
      const txHash = await enviar(
        frio.contrato.connect(externo).registrarLectura(paquete.id, paquete.temperatura, paquete.secuencia, paquete.firma),
      );
      lote.ultimoPaquete = paquete;
      const despues = Number((await frio.contrato.lotes(id)).estado);
      const grados = paquete.temperatura / 10;
      lote.historial.push({ secuencia: paquete.secuencia, temperatura: grados, firma: paquete.firma, txHash, fecha: ahora() });
      const cuarentena = antes !== 4 && despues === 4;
      if (cuarentena) {
        frio.alertas.unshift({ idLote: id, texto: `Lote ${id} en cuarentena por una lectura de ${String(grados).replace('.', ',')} °C`, fecha: ahora() });
      }
      return { txHash, cuarentena };
    },

    async despachar({ idLote, actor = 'transportista' }) {
      const id = entero(idLote, 'El número de lote', 1, 1_000_000_000);
      const txHash = await enviar(frio.contrato.connect(actorDe(actoresFrio, actor)).despachar(id));
      // Se recuerda para mostrar dónde estaba el lote si entra en cuarentena
      loteFrio(id).despachado = true;
      return { txHash };
    },

    async recibir({ idLote, actor = 'hospital' }) {
      const id = entero(idLote, 'El número de lote', 1, 1_000_000_000);
      return { txHash: await enviar(frio.contrato.connect(actorDe(actoresFrio, actor)).recibir(id)) };
    },
  };

  async function estadoFrio() {
    const lotes = await Promise.all(
      [...frio.lotes.values()].map(async l => {
        const c = await frio.contrato.lotes(l.id);
        return {
          id: l.id,
          estado: Number(c.estado),
          estadoNombre: ESTADOS_FRIO[Number(c.estado)],
          lecturas: Number(c.lecturas),
          ultimaTemperatura: Number(c.lecturas) ? Number(c.ultimaTemperatura) / 10 : null,
          historial: l.historial,
          despachado: l.despachado,
        };
      }),
    );
    return {
      contrato: await frio.contrato.getAddress(),
      actores: describirActores(actoresFrio),
      sonda: sonda.address,
      limites: { minima: 2, maxima: 8 },
      lotes,
      alertas: frio.alertas,
    };
  }

  // =================================================================================== Miel
  const actoresMiel = {
    cooperativa: { nombre: 'Cooperativa', cuenta: cooperativa },
    laboratorio: { nombre: 'Laboratorio', cuenta: labMiel },
    comprador: { nombre: 'Comprador', cuenta: comprador },
  };
  let miel;

  async function desplegarMiel() {
    const contrato = await (await fabrica('CertificadoMiel')).deploy(cooperativa.address, labMiel.address, comprador.address);
    await contrato.waitForDeployment();
    miel = { contrato, lotes: new Map() };
  }

  const huellaDe = informe => ethers.keccak256(ethers.toUtf8Bytes(JSON.stringify(informe)));

  const accionesMiel = {
    async registrar({ idLote, actor = 'cooperativa' }) {
      const id = entero(idLote, 'El número de lote', 1, 1_000_000_000);
      if (miel.lotes.size >= MAX_REGISTROS && !miel.lotes.has(id)) throw falla('Se alcanzó el máximo de lotes. Reinicia el caso.', 409);
      const txHash = await enviar(miel.contrato.connect(actorDe(actoresMiel, actor)).registrarLote(id));
      miel.lotes.set(id, { id, informe: null });
      return { txHash };
    },

    async dictaminar({ idLote, humedad, hmf, delta, actor = 'laboratorio' }) {
      const id = entero(idLote, 'El número de lote', 1, 1_000_000_000);
      const h = escalado(humedad, 'La humedad', 0, 100, 2);
      const m = escalado(hmf, 'El HMF', 0, 1000, 1);
      const d = escalado(delta, 'El delta de carbono', -40, 0, 2);
      const informe = {
        lote: id,
        humedadPorcentaje: humedad,
        hmfMgPorKg: hmf,
        delta13cPorMil: delta,
        laboratorio: 'Laboratorio del ejercicio',
        fecha: ahora(),
      };
      const huella = huellaDe(informe);
      const txHash = await enviar(miel.contrato.connect(actorDe(actoresMiel, actor)).dictaminar(id, h, m, d, huella));
      miel.lotes.get(id).informe = informe;
      return { txHash };
    },

    async adquirir({ idLote, actor = 'comprador' }) {
      const id = entero(idLote, 'El número de lote', 1, 1_000_000_000);
      return { txHash: await enviar(miel.contrato.connect(actorDe(actoresMiel, actor)).adquirir(id)) };
    },

    async verificar({ idLote, alterar = false }) {
      const id = entero(idLote, 'El número de lote', 1, 1_000_000_000);
      const informe = miel.lotes.get(id)?.informe;
      if (!informe) throw falla('Ese lote todavía no tiene informe de laboratorio.', 409);
      const copia = alterar ? { ...informe, humedadPorcentaje: Math.round((informe.humedadPorcentaje - 0.5) * 100) / 100 } : informe;
      const huella = huellaDe(copia);
      return { coincide: await miel.contrato.verificarInforme(id, huella), huella, informe: copia };
    },
  };

  async function estadoMiel() {
    const lotes = await Promise.all(
      [...miel.lotes.values()].map(async l => {
        const c = await miel.contrato.lotes(l.id);
        const bits = Number(c.incumplimientos);
        return {
          id: l.id,
          dictaminado: c.dictaminado,
          aprobado: c.aprobado,
          incumplimientos: REGLAS_MIEL.filter((_, i) => bits & (1 << i)),
          huella: c.dictaminado ? c.huellaInforme : null,
          comprador: c.comprador === ethers.ZeroAddress ? null : c.comprador,
          informe: l.informe,
        };
      }),
    );
    return {
      contrato: await miel.contrato.getAddress(),
      actores: describirActores(actoresMiel),
      limites: { humedadMaxima: 20, hmfMaximo: 40, deltaMaximo: -24.5 },
      lotes,
    };
  }

  // =================================================================================== Votación
  const actoresVoto = {
    organizador: { nombre: 'Organizador', cuenta: organizador },
    observador: { nombre: 'Observador', cuenta: externo },
  };
  let voto;

  const hojaDe = direccion => ethers.keccak256(ethers.keccak256(ethers.AbiCoder.defaultAbiCoder().encode(['address'], [direccion])));
  const parDe = (a, b) => ethers.keccak256(ethers.concat(BigInt(a) < BigInt(b) ? [a, b] : [b, a]));

  /** Árbol de Merkle: devuelve la raíz y la prueba de cada hoja. */
  function arbolDe(hojas) {
    const pruebas = hojas.map(() => []);
    let nivel = hojas.map((h, i) => ({ hash: h, miembros: [i] }));
    while (nivel.length > 1) {
      const siguiente = [];
      for (let i = 0; i < nivel.length; i += 2) {
        const a = nivel[i];
        const b = nivel[i + 1];
        if (!b) {
          siguiente.push(a);
          continue;
        }
        a.miembros.forEach(m => pruebas[m].push(b.hash));
        b.miembros.forEach(m => pruebas[m].push(a.hash));
        siguiente.push({ hash: parDe(a.hash, b.hash), miembros: [...a.miembros, ...b.miembros] });
      }
      nivel = siguiente;
    }
    return { raiz: nivel[0].hash, pruebas };
  }

  async function desplegarVoto() {
    const contrato = await (await fabrica('Votacion')).deploy(organizador.address);
    await contrato.waitForDeployment();
    // Llaves del censo: nuevas en cada despliegue y nunca salen del servidor
    const llaves = Array.from({ length: VOTANTES + 1 }, () => ethers.Wallet.createRandom());
    const arbol = arbolDe(llaves.slice(0, VOTANTES).map(l => hojaDe(l.address)));
    voto = { contrato, llaves, arbol, procesos: new Map() };
    await crearProceso(1, 'Cambiar el horario de la asamblea', ['Sí', 'No', 'En blanco'], organizador);
  }

  async function crearProceso(id, titulo, opciones, cuenta) {
    const txHash = await enviar(voto.contrato.connect(cuenta).crearProceso(id, voto.arbol.raiz, opciones.length));
    voto.procesos.set(id, { id, titulo, opciones, marcas: [] });
    return txHash;
  }

  const texto = (valor, nombre, max) => {
    const limpio = typeof valor === 'string' ? valor.replace(/[\u0000-\u001f\u007f‎‏‪-‮⁦-⁩]/g, '').trim() : '';
    if (!limpio || limpio.length > max) throw falla(`${nombre} es obligatorio y admite hasta ${max} caracteres.`);
    return limpio;
  };

  const accionesVoto = {
    async crear({ idProceso, titulo, opciones, actor = 'organizador' }) {
      const id = entero(idProceso, 'El número de proceso', 1, 1_000_000_000);
      if (voto.procesos.size >= MAX_REGISTROS && !voto.procesos.has(id)) throw falla('Se alcanzó el máximo de procesos. Reinicia el caso.', 409);
      const nombre = texto(titulo, 'El título', 80);
      if (!Array.isArray(opciones) || opciones.length < 2 || opciones.length > 5) throw falla('Escribe entre 2 y 5 opciones.');
      const lista = opciones.map(o => texto(o, 'Cada opción', 40));
      return { txHash: await crearProceso(id, nombre, lista, actorDe(actoresVoto, actor)) };
    },

    async votar({ idProceso, votante, opcion, prueba = 'normal' }) {
      const id = entero(idProceso, 'El número de proceso', 1, 1_000_000_000);
      const quien = entero(votante, 'La persona votante', 0, VOTANTES);
      const eleccion = entero(opcion, 'La opción', 0, 9);
      if (!['normal', 'alterada'].includes(prueba)) throw falla('La prueba solicitada no existe.');
      const proceso = voto.procesos.get(id);
      if (!proceso) throw falla(`El proceso ${id} no existe.`, 409);

      const firma = await voto.llaves[quien].signMessage(ethers.getBytes(await voto.contrato.resumenVoto(id, eleccion)));
      const entregada = prueba === 'alterada' ? (eleccion + 1) % proceso.opciones.length : eleccion;
      // Quien está fuera del censo solo puede presentar la prueba de otra persona
      const merkle = voto.arbol.pruebas[quien < VOTANTES ? quien : 0];
      const recibo = await (await voto.contrato.connect(externo).votar(id, entregada, merkle, firma)).wait();
      const evento = recibo.logs.map(l => voto.contrato.interface.parseLog(l)).find(e => e?.name === 'VotoContado');
      proceso.marcas.push({ marca: evento.args.marca, opcion: Number(evento.args.opcion), txHash: recibo.hash });
      return { txHash: recibo.hash, marca: evento.args.marca };
    },

    async cerrar({ idProceso, actor = 'organizador' }) {
      const id = entero(idProceso, 'El número de proceso', 1, 1_000_000_000);
      return { txHash: await enviar(voto.contrato.connect(actorDe(actoresVoto, actor)).cerrar(id)) };
    },
  };

  async function estadoVoto() {
    const procesos = await Promise.all(
      [...voto.procesos.values()].map(async p => {
        const c = await voto.contrato.procesos(p.id);
        return {
          ...p,
          abierto: c.abierto,
          votos: Number(c.votos),
          resultados: (await voto.contrato.resultados(p.id)).map(Number),
        };
      }),
    );
    return {
      contrato: await voto.contrato.getAddress(),
      actores: describirActores(actoresVoto),
      raiz: voto.arbol.raiz,
      // Fuera de la cadena: nombres de ejemplo. La cadena solo conoce la raíz
      censo: [
        ...Array.from({ length: VOTANTES }, (_, i) => ({ indice: i, nombre: `Votante ${i + 1}`, enCenso: true })),
        { indice: VOTANTES, nombre: 'Persona fuera del censo', enCenso: false },
      ],
      procesos,
    };
  }

  // =================================================================================== Común
  const casos = {
    frio: { desplegar: desplegarFrio, estado: estadoFrio, acciones: accionesFrio, contrato: () => frio.contrato },
    miel: { desplegar: desplegarMiel, estado: estadoMiel, acciones: accionesMiel, contrato: () => miel.contrato },
    voto: { desplegar: desplegarVoto, estado: estadoVoto, acciones: accionesVoto, contrato: () => voto.contrato },
  };

  const MENSAJES = {
    SoloLaboratorio: 'Solo el laboratorio puede hacer esta llamada.',
    SoloTransportista: 'Solo el transportista puede despachar el lote.',
    SoloHospital: 'Solo el hospital puede recibir el lote.',
    SoloCooperativa: 'Solo la cooperativa puede registrar lotes.',
    SoloComprador: 'Solo el comprador puede adquirir el certificado.',
    SoloOrganizador: 'Solo el organizador puede hacer esta llamada.',
    LoteYaRegistrado: 'Ese lote ya está registrado.',
    LoteInexistente: 'Ese lote no está registrado.',
    LoteEnCuarentena: 'El lote está en cuarentena y no puede salir.',
    EstadoInvalido: 'El lote no está en el estado que exige esta acción.',
    SecuenciaInvalida: 'La lectura no sigue la secuencia: es repetida o falta una anterior.',
    SinLecturas: 'El lote necesita al menos una lectura antes de despacharse.',
    FirmaNoEsDeLaSonda: 'La firma no corresponde a la sonda o el dato cambió después de firmar.',
    FirmaInvalida: 'La firma no es válida.',
    LoteYaDictaminado: 'Ese lote ya tiene dictamen y no se puede cambiar.',
    HuellaInvalida: 'Falta la huella del informe.',
    CertificadoNoAprobado: 'El lote no tiene un certificado aprobado.',
    CertificadoYaAdquirido: 'Ese certificado ya fue adquirido.',
    ProcesoYaExiste: 'Ya existe un proceso con ese número.',
    ProcesoInexistente: 'Ese proceso no existe.',
    ProcesoCerrado: 'El proceso está cerrado y no admite más cambios.',
    OpcionInvalida: 'Esa opción no existe en el proceso.',
    OpcionesInvalidas: 'El proceso necesita entre 2 y 10 opciones.',
    NoPerteneceAlGrupo: 'La prueba no demuestra pertenencia al grupo de votantes (o el voto cambió después de firmar).',
    YaVoto: 'Esa identidad ya votó en este proceso.',
  };

  function buscar(caso) {
    if (!Object.hasOwn(casos, caso)) throw falla('Ese caso no existe.', 404);
    return casos[caso];
  }

  return {
    async desplegarTodo() {
      await desplegarFrio();
      await desplegarMiel();
      await desplegarVoto();
    },
    estado: async caso => buscar(caso).estado(),
    reiniciar: async caso => {
      await buscar(caso).desplegar();
      return { contrato: await buscar(caso).contrato().getAddress() };
    },
    async ejecutar(caso, accion, cuerpo) {
      const { acciones, contrato } = buscar(caso);
      if (!Object.hasOwn(acciones, accion)) throw falla('Esa acción no existe.', 404);
      try {
        return await acciones[accion](cuerpo);
      } catch (error) {
        // Reversión del contrato: se traduce con la interfaz del contrato que la lanzó
        const datos = error?.data ?? error?.info?.error?.data;
        let nombre = error?.revert?.name;
        if (!nombre && typeof datos === 'string') {
          try {
            nombre = contrato().interface.parseError(datos)?.name;
          } catch {
            nombre = undefined;
          }
        }
        if (nombre && Object.hasOwn(MENSAJES, nombre)) throw new ErrorServicio(409, MENSAJES[nombre], nombre, nombre);
        throw error;
      }
    },
  };
}

module.exports = { crearCasos };
