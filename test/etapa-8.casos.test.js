// Etapa 8: los tres casos (cadena de frío, miel y votación) a través de la API y contra los contratos.
const { expect } = require('chai');
const { ethers } = require('hardhat');
const { crearServicio } = require('../servidor/servicio');
const { crearApp } = require('../servidor/app');

describe('Etapa 8 · Cadena de frío, miel y votación', () => {
  let servidor;
  let base;
  const json = { 'Content-Type': 'application/json' };
  const accion = async (caso, nombre, cuerpo = {}) => {
    const r = await fetch(`${base}/api/casos/${caso}/${nombre}`, { method: 'POST', headers: json, body: JSON.stringify(cuerpo) });
    return { estado: r.status, ...(await r.json()) };
  };
  const ver = async caso => (await fetch(`${base}/api/casos/${caso}`)).json();
  const bien = async (...args) => {
    const r = await accion(...args);
    expect(r.estado, r.error).to.equal(201);
    return r;
  };
  const revierte = async (nombre, ...args) => {
    const r = await accion(...args);
    expect(r, r.error).to.include({ estado: 409, revert: nombre });
  };

  beforeEach(async () => {
    const servicio = await crearServicio({ ethers });
    servidor = crearApp(servicio, { limiteReinicios: 100 }).listen(0);
    base = `http://127.0.0.1:${servidor.address().port}`;
  });
  afterEach(() => servidor.close());

  describe('cadena de frío', () => {
    const lectura = (temperatura, extra = {}) => ({ idLote: 1, temperatura, ...extra });

    it('recorre laboratorio, transporte y hospital con lecturas en rango', async () => {
      await bien('frio', 'registrar', { idLote: 1 });
      await revierte('SinLecturas', 'frio', 'despachar', { idLote: 1 });
      await bien('frio', 'lectura', lectura(5));
      await revierte('PagoPendiente', 'frio', 'despachar', { idLote: 1 });
      await bien('frio', 'pagar', { idLote: 1 });
      await revierte('EstadoInvalido', 'frio', 'recibir', { idLote: 1 });
      await bien('frio', 'despachar', { idLote: 1 });
      await bien('frio', 'lectura', lectura(6.5));
      await bien('frio', 'recibir', { idLote: 1 });
      const [lote] = (await ver('frio')).lotes;
      expect(lote).to.include({ estadoNombre: 'Recibido', lecturas: 2, ultimaTemperatura: 6.5 });
      await revierte('EstadoInvalido', 'frio', 'lectura', lectura(5));
    });

    for (const [temperatura, cuarentena] of [[2, false], [8, false], [1.9, true], [8.1, true], [-5, true]]) {
      it(`${temperatura} grados ${cuarentena ? 'activa' : 'no activa'} la cuarentena`, async () => {
        await bien('frio', 'registrar', { idLote: 1 });
        expect((await bien('frio', 'lectura', lectura(temperatura))).cuarentena).to.equal(cuarentena);
        expect((await ver('frio')).lotes[0].estado).to.equal(cuarentena ? 4 : 1);
      });
    }

    it('la cuarentena no se levanta y el lote no sale', async () => {
      await bien('frio', 'registrar', { idLote: 1 });
      await bien('frio', 'lectura', lectura(12));
      await bien('frio', 'lectura', lectura(4));
      await revierte('LoteEnCuarentena', 'frio', 'despachar', { idLote: 1 });
      const e = await ver('frio');
      expect(e.lotes[0].estado).to.equal(4);
      expect(e.alertas).to.have.length(1);
      expect(e.lotes[0].historial).to.have.length(2);
    });

    it('también se activa en tránsito y el hospital no puede recibirlo', async () => {
      await bien('frio', 'registrar', { idLote: 1 });
      await bien('frio', 'lectura', lectura(5));
      await bien('frio', 'pagar', { idLote: 1 });
      await bien('frio', 'despachar', { idLote: 1 });
      await bien('frio', 'lectura', lectura(9));
      await revierte('LoteEnCuarentena', 'frio', 'recibir', { idLote: 1 });
      // Se sabe que la cuarentena ocurrió ya en tránsito
      expect((await ver('frio')).lotes[0]).to.include({ estado: 4, despachado: true });
    });

    it('rechaza lecturas repetidas, alteradas y actores sin permiso', async () => {
      await revierte('SoloLaboratorio', 'frio', 'registrar', { idLote: 1, actor: 'hospital' });
      await bien('frio', 'registrar', { idLote: 1 });
      await revierte('LoteYaRegistrado', 'frio', 'registrar', { idLote: 1 });
      await bien('frio', 'lectura', lectura(5));
      await revierte('SecuenciaInvalida', 'frio', 'lectura', lectura(5, { prueba: 'repetida' }));
      await revierte('FirmaNoEsDeLaSonda', 'frio', 'lectura', lectura(12, { prueba: 'alterada' }));
      await revierte('SoloTransportista', 'frio', 'despachar', { idLote: 1, actor: 'laboratorio' });
      expect((await ver('frio')).lotes[0].lecturas).to.equal(1);
    });

    it('una firma hecha para otro contrato no sirve', async () => {
      const [, , , , , , , , , , lab, trans, hosp, sonda] = await ethers.getSigners();
      const f = await ethers.getContractFactory('CadenaFrio');
      const a = await f.deploy(lab.address, trans.address, hosp.address, sonda.address);
      const b = await f.deploy(lab.address, trans.address, hosp.address, sonda.address);
      await a.connect(lab).registrarLote(1, 100, 10);
      await b.connect(lab).registrarLote(1, 100, 10);
      const firma = await sonda.signMessage(ethers.getBytes(await a.resumenLectura(1, 50, 1)));
      await expect(b.registrarLectura(1, 50, 1, firma)).to.be.revertedWithCustomError(b, 'FirmaNoEsDeLaSonda');
      await expect(b.registrarLectura(1, 50, 1, '0x1234')).to.be.reverted;
      await a.registrarLectura(1, 50, 1, firma);
    });
  });

  describe('miel', () => {
    const buena = { idLote: 1, humedad: 18, hmf: 20, delta: -26 };

    it('aprueba justo en los límites y permite adquirir una sola vez', async () => {
      await bien('miel', 'registrar', { idLote: 1 });
      await bien('miel', 'dictaminar', { idLote: 1, humedad: 20, hmf: 40, delta: -24.5 });
      expect((await ver('miel')).lotes[0]).to.include({ aprobado: true });
      await revierte('SoloComprador', 'miel', 'adquirir', { idLote: 1, actor: 'cooperativa' });
      await bien('miel', 'adquirir', { idLote: 1 });
      await revierte('CertificadoYaAdquirido', 'miel', 'adquirir', { idLote: 1 });
    });

    for (const [nombre, cambio, regla] of [
      ['humedad', { humedad: 20.01 }, 'Humedad'],
      ['HMF', { hmf: 40.1 }, 'HMF'],
      ['delta de carbono', { delta: -24.49 }, 'Delta de carbono'],
    ]) {
      it(`rechaza por ${nombre} apenas fuera del límite`, async () => {
        await bien('miel', 'registrar', { idLote: 1 });
        await bien('miel', 'dictaminar', { ...buena, ...cambio });
        const [lote] = (await ver('miel')).lotes;
        expect(lote.aprobado).to.equal(false);
        expect(lote.incumplimientos).to.deep.equal([regla]);
        await revierte('CertificadoNoAprobado', 'miel', 'adquirir', { idLote: 1 });
      });
    }

    it('un solo dictamen, solo del laboratorio, y la huella delata un informe alterado', async () => {
      await revierte('LoteInexistente', 'miel', 'dictaminar', buena);
      await revierte('SoloCooperativa', 'miel', 'registrar', { idLote: 1, actor: 'comprador' });
      await bien('miel', 'registrar', { idLote: 1 });
      await revierte('SoloLaboratorio', 'miel', 'dictaminar', { ...buena, actor: 'cooperativa' });
      await bien('miel', 'dictaminar', buena);
      await revierte('LoteYaDictaminado', 'miel', 'dictaminar', { ...buena, humedad: 30 });
      expect((await bien('miel', 'verificar', { idLote: 1 })).coincide).to.equal(true);
      expect((await bien('miel', 'verificar', { idLote: 1, alterar: true })).coincide).to.equal(false);
    });

    it('valida decimales y rangos antes de llegar a la cadena', async () => {
      await bien('miel', 'registrar', { idLote: 1 });
      expect((await accion('miel', 'dictaminar', { ...buena, humedad: 20.001 })).estado).to.equal(400);
      expect((await accion('miel', 'dictaminar', { ...buena, delta: '-26' })).estado).to.equal(400);
      expect((await accion('miel', 'dictaminar', { ...buena, hmf: -1 })).estado).to.equal(400);
    });
  });

  describe('votación', () => {
    const voto = (votante, opcion, extra = {}) => ({ idProceso: 1, votante, opcion, ...extra });

    it('cuenta un voto por identidad y proceso, para las seis personas del censo', async () => {
      for (let v = 0; v < 6; v += 1) await bien('voto', 'votar', voto(v, v % 3));
      await revierte('YaVoto', 'voto', 'votar', voto(0, 1));
      const [p] = (await ver('voto')).procesos;
      expect(p.resultados).to.deep.equal([2, 2, 2]);
      expect(new Set(p.marcas.map(m => m.marca)).size).to.equal(6);
      await bien('voto', 'crear', { idProceso: 2, titulo: 'Otro', opciones: ['A', 'B'] });
      await bien('voto', 'votar', { idProceso: 2, votante: 0, opcion: 1 });
    });

    it('rechaza a quien no pertenece y un voto alterado después de firmar', async () => {
      await revierte('NoPerteneceAlGrupo', 'voto', 'votar', voto(6, 0));
      await revierte('NoPerteneceAlGrupo', 'voto', 'votar', voto(1, 0, { prueba: 'alterada' }));
      expect((await ver('voto')).procesos[0].votos).to.equal(0);
    });

    it('solo el organizador crea y cierra; cerrado no admite votos', async () => {
      await revierte('SoloOrganizador', 'voto', 'cerrar', { idProceso: 1, actor: 'observador' });
      await revierte('SoloOrganizador', 'voto', 'crear', { idProceso: 3, titulo: 'x', opciones: ['a', 'b'], actor: 'observador' });
      await revierte('ProcesoYaExiste', 'voto', 'crear', { idProceso: 1, titulo: 'x', opciones: ['a', 'b'] });
      await revierte('OpcionInvalida', 'voto', 'votar', voto(0, 7));
      await bien('voto', 'cerrar', { idProceso: 1 });
      await revierte('ProcesoCerrado', 'voto', 'votar', voto(0, 0));
    });

    it('el estado público no expone llaves ni direcciones de votantes', async () => {
      await bien('voto', 'votar', voto(0, 0));
      const texto = JSON.stringify(await ver('voto'));
      expect(texto).to.not.match(/privateKey|llave|mnemonic/i);
      const censo = (await ver('voto')).censo;
      expect(censo.every(c => Object.keys(c).sort().join() === 'enCenso,indice,nombre')).to.equal(true);
    });
  });

  describe('pagos en ETH', () => {
    const eth = v => ethers.parseEther(v);
    const actor = async (caso, clave) => (await ver(caso)).actores.find(a => a.clave === clave);
    const saldo = async (caso, clave) => BigInt((await actor(caso, clave)).balanceWei);
    const pendiente = async (caso, clave) => BigInt((await actor(caso, clave)).pendienteWei);
    const custodia = async caso => BigInt((await ver(caso)).custodiaWei);
    /** El contrato guarda exactamente lo que debe: nada se crea ni se pierde. */
    const cobra = async (caso, clave, monto) => {
      expect(await pendiente(caso, clave)).to.equal(monto);
      const antes = await saldo(caso, clave);
      const r = await bien(caso, 'retirar', { actor: clave });
      expect(BigInt(r.montoWei)).to.equal(monto);
      const recibo = await ethers.provider.getTransactionReceipt(r.txHash);
      expect((await saldo(caso, clave)) - antes).to.equal(monto - recibo.fee);
      await revierte('SinSaldoPendiente', caso, 'retirar', { actor: clave });
    };

    it('frío: la custodia se libera al laboratorio y al transportista cuando el hospital recibe', async () => {
      await bien('frio', 'registrar', { idLote: 1, precioEth: '2', fleteEth: '0.5' });
      await bien('frio', 'lectura', { idLote: 1, temperatura: 5 });
      await revierte('MontoIncorrecto', 'frio', 'pagar', { idLote: 1, montoEth: '2' });
      await revierte('SoloHospital', 'frio', 'pagar', { idLote: 1, actor: 'transportista' });
      await bien('frio', 'pagar', { idLote: 1 });
      await revierte('LoteYaPagado', 'frio', 'pagar', { idLote: 1 });
      expect(await custodia('frio')).to.equal(eth('2.5'));
      expect(await pendiente('frio', 'laboratorio')).to.equal(0n);
      await bien('frio', 'despachar', { idLote: 1 });
      await bien('frio', 'recibir', { idLote: 1 });
      await cobra('frio', 'laboratorio', eth('2'));
      await cobra('frio', 'transportista', eth('0.5'));
      expect(await custodia('frio')).to.equal(0n);
    });

    it('frío: la cuarentena reembolsa una sola vez al hospital, y sin custodia no se puede pagar después', async () => {
      await bien('frio', 'registrar', { idLote: 1 });
      await bien('frio', 'pagar', { idLote: 1 });
      await bien('frio', 'lectura', { idLote: 1, temperatura: 12 });
      await bien('frio', 'lectura', { idLote: 1, temperatura: 13 });
      expect((await ver('frio')).lotes[0].pagoNombre).to.equal('Reembolsado');
      await cobra('frio', 'hospital', eth('1.1'));
      expect(await pendiente('frio', 'laboratorio')).to.equal(0n);

      await bien('frio', 'registrar', { idLote: 2 });
      await bien('frio', 'lectura', { idLote: 2, temperatura: 0 });
      await revierte('LoteEnCuarentena', 'frio', 'pagar', { idLote: 2 });
      await revierte('MontoInvalido', 'frio', 'registrar', { idLote: 3, precioEth: '0' });
      expect(await custodia('frio')).to.equal(0n);
    });

    it('miel: la tarifa va al laboratorio y el precio a la cooperativa', async () => {
      await revierte('MontoIncorrecto', 'miel', 'registrar', { idLote: 1, tarifaEth: '0.01' });
      await bien('miel', 'registrar', { idLote: 1, precioEth: '0.8' });
      expect(await custodia('miel')).to.equal(eth('0.05'));
      await bien('miel', 'dictaminar', { idLote: 1, humedad: 18, hmf: 20, delta: -26 });
      await revierte('MontoIncorrecto', 'miel', 'adquirir', { idLote: 1, montoEth: '0.7' });
      await bien('miel', 'adquirir', { idLote: 1 });
      await revierte('CertificadoYaAdquirido', 'miel', 'adquirir', { idLote: 1 });
      await cobra('miel', 'laboratorio', eth('0.05'));
      await cobra('miel', 'cooperativa', eth('0.8'));
      expect(await custodia('miel')).to.equal(0n);
    });

    it('miel: el laboratorio cobra aunque rechace; cancelar devuelve la tarifa y bloquea el dictamen', async () => {
      await bien('miel', 'registrar', { idLote: 1 });
      await bien('miel', 'dictaminar', { idLote: 1, humedad: 25, hmf: 20, delta: -26 });
      await revierte('CertificadoNoAprobado', 'miel', 'adquirir', { idLote: 1 });
      await revierte('LoteYaDictaminado', 'miel', 'cancelar', { idLote: 1 });
      await bien('miel', 'registrar', { idLote: 2 });
      await bien('miel', 'cancelar', { idLote: 2 });
      await revierte('AnalisisCancelado', 'miel', 'cancelar', { idLote: 2 });
      await revierte('AnalisisCancelado', 'miel', 'dictaminar', { idLote: 2, humedad: 18, hmf: 20, delta: -26 });
      await cobra('miel', 'laboratorio', eth('0.05'));
      await cobra('miel', 'cooperativa', eth('0.05'));
      expect(await custodia('miel')).to.equal(0n);
    });

    it('votación: paga el organizador por cada entrega y recupera el sobrante al cerrar', async () => {
      await revierte('MontoIncorrecto', 'voto', 'crear', { idProceso: 2, titulo: 'x', opciones: ['a', 'b'], presupuestoEth: '0' });
      await bien('voto', 'crear', { idProceso: 2, titulo: 'x', opciones: ['a', 'b'], presupuestoEth: '0.002' });
      await bien('voto', 'votar', { idProceso: 2, votante: 0, opcion: 0 });
      await bien('voto', 'votar', { idProceso: 2, votante: 1, opcion: 1 });
      await revierte('SinPresupuesto', 'voto', 'votar', { idProceso: 2, votante: 2, opcion: 0 });
      // Sin presupuesto no se gasta la identidad: puede votar cuando haya fondos
      await revierte('SoloOrganizador', 'voto', 'financiar', { idProceso: 2, montoEth: '1', actor: 'observador' });
      await bien('voto', 'financiar', { idProceso: 2, montoEth: '0.005' });
      await bien('voto', 'votar', { idProceso: 2, votante: 2, opcion: 0 });
      await revierte('YaVoto', 'voto', 'votar', { idProceso: 2, votante: 2, opcion: 1 });
      await bien('voto', 'cerrar', { idProceso: 2 });
      await cobra('voto', 'observador', eth('0.003'));
      await cobra('voto', 'organizador', eth('0.004'));
      // Solo queda lo reservado para el proceso 1, que sigue abierto
      expect(await custodia('voto')).to.equal(eth('0.01'));
    });

    it('un cobrador que reentra en retirar solo cobra una vez', async () => {
      const firmantes = await ethers.getSigners();
      const [lab, hospital, sonda, quien] = [firmantes[10], firmantes[12], firmantes[13], firmantes[5]];
      // El atacante necesita la dirección del contrato antes de que exista
      const nonce = await ethers.provider.getTransactionCount(quien.address);
      const futura = ethers.getCreateAddress({ from: quien.address, nonce: nonce + 1 });
      const atacante = await (await ethers.getContractFactory('AtacanteRetiro', quien)).deploy(futura);
      const direccion = await atacante.getAddress();
      const frio = await (await ethers.getContractFactory('CadenaFrio', quien)).deploy(lab.address, direccion, hospital.address, sonda.address);
      expect(await frio.getAddress()).to.equal(futura);
      await frio.connect(lab).registrarLote(1, eth('1'), eth('0.5'));
      await frio.registrarLectura(1, 50, 1, await sonda.signMessage(ethers.getBytes(await frio.resumenLectura(1, 50, 1))));
      await frio.connect(hospital).pagar(1, { value: eth('1.5') });
      await ethers.provider.send('hardhat_impersonateAccount', [direccion]);
      await ethers.provider.send('hardhat_setBalance', [direccion, '0xde0b6b3a7640000']);
      await frio.connect(await ethers.getSigner(direccion)).despachar(1);
      await ethers.provider.send('hardhat_stopImpersonatingAccount', [direccion]);
      await frio.connect(hospital).recibir(1);
      const antes = await ethers.provider.getBalance(direccion);
      await atacante.atacar();
      expect((await ethers.provider.getBalance(direccion)) - antes).to.equal(eth('0.5'));
      expect(await atacante.intentosReentrada()).to.equal(1n);
      expect(await atacante.reentradaExitosa()).to.equal(false);
      expect(await ethers.provider.getBalance(futura)).to.equal(eth('1'));
    });
  });

  describe('común', () => {
    it('casos y acciones que no existen dan 404', async () => {
      expect((await fetch(`${base}/api/casos/nada`)).status).to.equal(404);
      expect((await fetch(`${base}/api/casos/constructor`)).status).to.equal(404);
      expect((await accion('frio', 'toString')).estado).to.equal(404);
      expect((await accion('frio', '__proto__')).estado).to.equal(404);
    });

    it('reiniciar un caso no toca los demás; reiniciar las cuentas borra todos', async () => {
      await bien('frio', 'registrar', { idLote: 1 });
      await bien('miel', 'registrar', { idLote: 1 });
      await bien('frio', 'reiniciar');
      expect((await ver('frio')).lotes).to.have.length(0);
      expect((await ver('miel')).lotes).to.have.length(1);
      const r = await fetch(`${base}/api/reiniciar-cuentas`, { method: 'POST', headers: json, body: '{}' });
      expect(r.status).to.equal(201);
      expect((await ver('miel')).lotes).to.have.length(0);
      await bien('voto', 'votar', { idProceso: 1, votante: 0, opcion: 0 });
    });
  });
});
