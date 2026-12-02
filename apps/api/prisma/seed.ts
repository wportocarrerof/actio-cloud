import 'dotenv/config';
import { readFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  CanalOrigenCotizacionEnum,
  CategoriaServicioEnum,
  CombustibleEnum,
  EstadoCotizacionEnum,
  EstadoUnidadEnum,
  EstadoValorizacionEnum,
  ModalidadOperativaEnum,
  ModalidadServicioEnum,
  MonedaEnum,
  PrismaClient,
  RolUsuarioEnum,
  TipoConceptoEnum,
  TipoContactoEnum,
  TipoCuentaBancariaEnum,
  TipoDocumentoUnidadEnum,
  TipoValorizacionEnum,
  UnidadCobroTarifaEnum,
  UnidadMedidaEnum,
  VinculoUnidadEnum,
} from '@prisma/client';

const prisma = new PrismaClient();
const currentDir = dirname(fileURLToPath(import.meta.url));

interface UbigeoSeedRecord {
  ubigeoDistInei: string;
  ubigeoDistReniec: string | null;
  ubigeoProvInei: string;
  ubigeoDeptInei: string;
  departamentoRegion: string;
  provincia: string;
  distrito: string;
}

async function main(): Promise<void> {
  console.log('Iniciando seed de Actio Cloud (actio_dev)...');

  // 1. Catálogo Ubigeo oficial INEI/RENIEC 2026 (25 departamentos, 196 provincias, 280 distritos)
  const ubigeosPath = resolve(currentDir, 'data/ubigeos_peru_2026.json');
  const ubigeos = JSON.parse(readFileSync(ubigeosPath, 'utf-8')) as UbigeoSeedRecord[];

  await prisma.$transaction(
    ubigeos.map((u) =>
      prisma.ubigeo.upsert({
        where: { ubigeoDistInei: u.ubigeoDistInei },
        create: u,
        update: {
          ubigeoDistReniec: u.ubigeoDistReniec,
          ubigeoProvInei: u.ubigeoProvInei,
          ubigeoDeptInei: u.ubigeoDeptInei,
          departamentoRegion: u.departamentoRegion,
          provincia: u.provincia,
          distrito: u.distrito,
        },
      }),
    ),
  );
  console.log(`Catálogo Ubigeo sincronizado: ${ubigeos.length} distritos.`);

  // 2. Usuarios base por rol (idempotente por email activo)
  const usuariosBase = [
    {
      nombreCompleto: 'Rosario Comercial',
      email: 'comercial@actioperu.local',
      rol: RolUsuarioEnum.COMERCIAL,
    },
    {
      nombreCompleto: 'Bryan Operaciones',
      email: 'operaciones@actioperu.local',
      rol: RolUsuarioEnum.OPERACIONES,
    },
    {
      nombreCompleto: 'Grace Administracion',
      email: 'administracion@actioperu.local',
      rol: RolUsuarioEnum.ADMINISTRACION,
    },
    {
      nombreCompleto: 'Direccion Actio',
      email: 'gerencia@actioperu.local',
      rol: RolUsuarioEnum.GERENCIA,
    },
  ];

  const usuariosMap = new Map<RolUsuarioEnum, string>();
  for (const u of usuariosBase) {
    const existing = await prisma.usuario.findFirst({
      where: { email: u.email, eliminadoEn: null },
    });
    const record =
      existing ??
      (await prisma.usuario.create({
        data: u,
      }));
    usuariosMap.set(u.rol, record.idUsuario);
  }

  const adminId = usuariosMap.get(RolUsuarioEnum.ADMINISTRACION) ?? null;

  // 2.5 Configuración de la Empresa Emisora (idempotente — registro único activo)
  const existingEmpresa = await prisma.empresaConfiguracion.findFirst({
    where: { eliminadoEn: null },
  });
  if (!existingEmpresa) {
    await prisma.empresaConfiguracion.create({
      data: {
        ruc: '20609398974',
        razonSocial: 'ACTIO PERÚ C&M E.I.R.L.',
        nombreComercial: 'ACTIO PERÚ',
        coberturaTexto: 'Arequipa, Lima y operaciones a nivel nacional',
        correoFacturacion: 'informes@actioperu.com',
        telefono: '(+51) 993 403 610',
        sitioWeb: 'https://actioperu.com/',
        direccion: 'Juan Manuel Polar 513 M.M.',
        ubigeoDistInei: '040109', // Arequipa / Arequipa / Mariano Melgar
        codigoPostal: '04002',
        cuentaDetraccionBn: null,
        condicionesCotizacion:
          'Incluye monitoreo GPS, SOAT vigente, póliza de seguro y mantenimiento preventivo cada 5,000 km. No incluye correctivos, siniestros ni desgastes prematuros imputables a la operación.',
        pieDocumento: 'Área Comercial — Documento emitido desde Actio Cloud',
        idCreadoPor: adminId,
        idActualizadoPor: adminId,
      },
    });
  }

  // 3. Servicios maestros (catálogo único con reglas de comportamiento)
  const catalogoServicios = [
    {
      codigo: 'ALQ-REG',
      nombreServicio: 'Alquiler Unidad Regular',
      categoria: CategoriaServicioEnum.FLOTA,
      unidadMedida: UnidadMedidaEnum.MES,
      vinculoUnidad: VinculoUnidadEnum.OBLIGATORIA,
      requiereKm: true,
      aplicaModalidad: true,
      esTercerizable: true,
      descripcion: 'Alquiler mensual continuo de unidad vehicular bajo contrato regular.',
    },
    {
      codigo: 'ALQ-SPOT',
      nombreServicio: 'Alquiler Unidad Spot',
      categoria: CategoriaServicioEnum.FLOTA,
      unidadMedida: UnidadMedidaEnum.DIA,
      vinculoUnidad: VinculoUnidadEnum.OBLIGATORIA,
      requiereKm: true,
      aplicaModalidad: true,
      esTercerizable: true,
      descripcion: 'Alquiler puntual por días o ruta específica.',
    },
    {
      codigo: 'TRANS-PERS',
      nombreServicio: 'Transporte de Personal',
      categoria: CategoriaServicioEnum.FLOTA,
      unidadMedida: UnidadMedidaEnum.MES,
      vinculoUnidad: VinculoUnidadEnum.OBLIGATORIA,
      requiereKm: true,
      aplicaModalidad: true,
      esTercerizable: true,
      descripcion: 'Servicio de traslado de personal con unidad operada o todo costo.',
    },
    {
      codigo: 'EXC-KM',
      nombreServicio: 'Exceso de Kilometraje',
      categoria: CategoriaServicioEnum.FLOTA,
      unidadMedida: UnidadMedidaEnum.KM,
      vinculoUnidad: VinculoUnidadEnum.OBLIGATORIA,
      requiereKm: true,
      aplicaModalidad: false,
      esTercerizable: false,
      descripcion: 'Kilómetros recorridos por encima del límite contratado.',
    },
    {
      codigo: 'RETEN',
      nombreServicio: 'Unidad Retén',
      categoria: CategoriaServicioEnum.FLOTA,
      unidadMedida: UnidadMedidaEnum.DIA,
      vinculoUnidad: VinculoUnidadEnum.OBLIGATORIA,
      requiereKm: true,
      aplicaModalidad: false,
      esTercerizable: true,
      descripcion: 'Unidad de respaldo asignada durante mantenimiento o reparación de unidad titular.',
    },
    {
      codigo: 'COND',
      nombreServicio: 'Conductor',
      categoria: CategoriaServicioEnum.PERSONAL,
      unidadMedida: UnidadMedidaEnum.DIA,
      vinculoUnidad: VinculoUnidadEnum.OPCIONAL,
      requiereKm: false,
      aplicaModalidad: false,
      esTercerizable: true,
      descripcion: 'Asignación de conductor / relevo para unidad vehicular.',
    },
    {
      codigo: 'LAV',
      nombreServicio: 'Lavado de Unidad',
      categoria: CategoriaServicioEnum.ADICIONAL,
      unidadMedida: UnidadMedidaEnum.SERVICIO,
      vinculoUnidad: VinculoUnidadEnum.OPCIONAL,
      requiereKm: false,
      aplicaModalidad: false,
      esTercerizable: true,
      descripcion: 'Lavado general o especial de unidad vehicular.',
    },
    {
      codigo: 'COMB',
      nombreServicio: 'Reposición de Combustible',
      categoria: CategoriaServicioEnum.ADICIONAL,
      unidadMedida: UnidadMedidaEnum.SERVICIO,
      vinculoUnidad: VinculoUnidadEnum.OPCIONAL,
      requiereKm: false,
      aplicaModalidad: false,
      esTercerizable: true,
      descripcion: 'Abastecimiento o reposición de combustible al cierre de servicio.',
    },
    {
      codigo: 'CORR',
      nombreServicio: 'Mantenimiento Correctivo / Incidencia',
      categoria: CategoriaServicioEnum.CORRECTIVO,
      unidadMedida: UnidadMedidaEnum.SERVICIO,
      vinculoUnidad: VinculoUnidadEnum.OPCIONAL,
      requiereKm: false,
      aplicaModalidad: false,
      esTercerizable: true,
      descripcion: 'Reparación en taller o reposición de implementos por incidencia.',
    },
    {
      codigo: 'IMPL',
      nombreServicio: 'Implementos y Equipamiento',
      categoria: CategoriaServicioEnum.ADICIONAL,
      unidadMedida: UnidadMedidaEnum.UNIDAD,
      vinculoUnidad: VinculoUnidadEnum.OPCIONAL,
      requiereKm: false,
      aplicaModalidad: false,
      esTercerizable: true,
      descripcion:
        'Suministro, instalación o reposición de implementos de seguridad y equipamiento vehicular.',
    },
    {
      codigo: 'HOSP',
      nombreServicio: 'Hospedaje',
      categoria: CategoriaServicioEnum.VIATICOS,
      unidadMedida: UnidadMedidaEnum.DIA,
      vinculoUnidad: VinculoUnidadEnum.NO_APLICA,
      requiereKm: false,
      aplicaModalidad: false,
      esTercerizable: true,
      descripcion: 'Alojamiento de conductores o personal operativo en ruta.',
    },
    {
      codigo: 'ALIM',
      nombreServicio: 'Alimentación',
      categoria: CategoriaServicioEnum.VIATICOS,
      unidadMedida: UnidadMedidaEnum.DIA,
      vinculoUnidad: VinculoUnidadEnum.NO_APLICA,
      requiereKm: false,
      aplicaModalidad: false,
      esTercerizable: true,
      descripcion: 'Viáticos de alimentación para personal en operación.',
    },
    {
      codigo: 'PEAJE',
      nombreServicio: 'Peaje',
      categoria: CategoriaServicioEnum.ADICIONAL,
      unidadMedida: UnidadMedidaEnum.SERVICIO,
      vinculoUnidad: VinculoUnidadEnum.OPCIONAL,
      requiereKm: false,
      aplicaModalidad: false,
      esTercerizable: false,
      descripcion: 'Reembolso de peajes incurridos en ruta.',
    },
    {
      codigo: 'PARK',
      nombreServicio: 'Parking / Cochera',
      categoria: CategoriaServicioEnum.ADICIONAL,
      unidadMedida: UnidadMedidaEnum.DIA,
      vinculoUnidad: VinculoUnidadEnum.OPCIONAL,
      requiereKm: false,
      aplicaModalidad: false,
      esTercerizable: true,
      descripcion: 'Estacionamiento o cochera temporal para unidad.',
    },
    {
      codigo: 'SERV-GEN',
      nombreServicio: 'Servicios Generales',
      categoria: CategoriaServicioEnum.GENERAL,
      unidadMedida: UnidadMedidaEnum.SERVICIO,
      vinculoUnidad: VinculoUnidadEnum.NO_APLICA,
      requiereKm: false,
      aplicaModalidad: false,
      esTercerizable: true,
      descripcion:
        'Servicios generales, administrativos o de soporte no vinculados directamente a una unidad vehicular.',
    },
  ];

  const serviciosMap = new Map<string, string>();
  const serviciosPorCodigo = new Map<string, string>();
  for (const srv of catalogoServicios) {
    const existing = await prisma.servicio.findFirst({
      where: {
        OR: [{ codigo: srv.codigo }, { nombreServicio: srv.nombreServicio }],
        eliminadoEn: null,
      },
    });
    const record = existing
      ? await prisma.servicio.update({
          where: { idServicio: existing.idServicio },
          data: {
            codigo: srv.codigo,
            nombreServicio: srv.nombreServicio,
            categoria: srv.categoria,
            unidadMedida: srv.unidadMedida,
            vinculoUnidad: srv.vinculoUnidad,
            requiereKm: srv.requiereKm,
            aplicaModalidad: srv.aplicaModalidad,
            esTercerizable: srv.esTercerizable,
            descripcion: srv.descripcion,
            idActualizadoPor: adminId,
          },
        })
      : await prisma.servicio.create({
          data: {
            ...srv,
            idCreadoPor: adminId,
            idActualizadoPor: adminId,
          },
        });
    serviciosMap.set(srv.nombreServicio, record.idServicio);
    serviciosPorCodigo.set(srv.codigo, record.idServicio);
  }

  // 4. Clientes + Operaciones/Sedes + Contactos
  const upsertCliente = async (input: {
    rucDni: string;
    codigoPrefijo: string;
    ubigeoDistInei: string;
    razonSocial: string;
    direccion: string;
  }) => {
    const existing = await prisma.cliente.findFirst({
      where: { rucDni: input.rucDni, eliminadoEn: null },
    });
    if (existing) return existing;
    return prisma.cliente.create({
      data: {
        ...input,
        idCreadoPor: adminId,
        idActualizadoPor: adminId,
      },
    });
  };

  const clienteG4s = await upsertCliente({
    rucDni: '20100181167',
    codigoPrefijo: 'G4S',
    ubigeoDistInei: '150101',
    razonSocial: 'G4S PERU S.A.C.',
    direccion: 'Av. El Derby 254, Lima',
  });

  const clienteSdla = await upsertCliente({
    rucDni: '20601234567',
    codigoPrefijo: 'SDLA',
    ubigeoDistInei: '040101',
    razonSocial: 'SERVICIOS DE LOGISTICA ANDINA S.A.C.',
    direccion: 'Av. Ejército 710, Arequipa',
  });

  const clienteSpot = await upsertCliente({
    rucDni: '20609876543',
    codigoPrefijo: 'SPOT',
    ubigeoDistInei: '040126',
    razonSocial: 'CLIENTES EVENTUALES SPOT DEMO',
    direccion: 'Yanahuara, Arequipa',
  });

  const upsertOperacion = async (input: {
    idCliente: string;
    ubigeoDistInei: string;
    nombreOperacion: string;
    ciudadSede: string;
    diaCorteMensual: number;
    requiereOc: boolean;
    requiereHes: boolean;
    requiereOs: boolean;
    requiereFirmaVal: boolean;
  }) => {
    const existing = await prisma.operacionCliente.findFirst({
      where: {
        idCliente: input.idCliente,
        nombreOperacion: input.nombreOperacion,
        eliminadoEn: null,
      },
    });
    if (existing) return existing;
    return prisma.operacionCliente.create({
      data: {
        ...input,
        idCreadoPor: adminId,
        idActualizadoPor: adminId,
      },
    });
  };

  const opG4sTalma = await upsertOperacion({
    idCliente: clienteG4s.idCliente,
    ubigeoDistInei: '070101',
    nombreOperacion: 'TALMA LIMA',
    ciudadSede: 'Callao',
    diaCorteMensual: 28,
    requiereOc: true,
    requiereHes: true,
    requiereOs: false,
    requiereFirmaVal: false,
  });

  await upsertOperacion({
    idCliente: clienteG4s.idCliente,
    ubigeoDistInei: '040101',
    nombreOperacion: 'SEDE AREQUIPA',
    ciudadSede: 'Arequipa',
    diaCorteMensual: 27,
    requiereOc: true,
    requiereHes: true,
    requiereOs: false,
    requiereFirmaVal: false,
  });

  const opSdlaSur = await upsertOperacion({
    idCliente: clienteSdla.idCliente,
    ubigeoDistInei: '040101',
    nombreOperacion: 'OPERACION SUR',
    ciudadSede: 'Arequipa',
    diaCorteMensual: 30,
    requiereOc: false,
    requiereHes: false,
    requiereOs: true,
    requiereFirmaVal: true,
  });

  const existingContactoG4s = await prisma.contactoCliente.findFirst({
    where: {
      idCliente: clienteG4s.idCliente,
      idOperacion: opG4sTalma.idOperacion,
      tipoContacto: TipoContactoEnum.VAL,
      eliminadoEn: null,
    },
  });
  if (!existingContactoG4s) {
    await prisma.contactoCliente.create({
      data: {
        idCliente: clienteG4s.idCliente,
        idOperacion: opG4sTalma.idOperacion,
        tipoContacto: TipoContactoEnum.VAL,
        nombre: 'Coordinación Valorizaciones G4S Talma',
        telefono: '+51 999 111 222',
        email: 'valorizaciones.talma@g4s-demo.local',
        idCreadoPor: adminId,
        idActualizadoPor: adminId,
      },
    });
  }

  // 5. Proveedores + Cuentas Bancarias
  const upsertProveedor = async (input: {
    nomProveedor: string;
    docProveedor: string;
    dirProveedor: string;
    nomContacto: string;
    telefProveedor: string;
    emailProveedor: string;
    ubigeoDistInei: string;
  }) => {
    const existing = await prisma.proveedor.findFirst({
      where: { docProveedor: input.docProveedor, eliminadoEn: null },
    });
    if (existing) return existing;
    return prisma.proveedor.create({
      data: {
        ...input,
        idCreadoPor: adminId,
        idActualizadoPor: adminId,
      },
    });
  };

  const provFlota = await upsertProveedor({
    nomProveedor: 'RENTA CAR DEL SUR S.A.C.',
    docProveedor: '20558123456',
    dirProveedor: 'Av. Aviación 450, Cerro Colorado, Arequipa',
    nomContacto: 'Carlos Paredes',
    telefProveedor: '+51 959 222 333',
    emailProveedor: 'operaciones@rentacarsur.local',
    ubigeoDistInei: '040104',
  });

  const provTaller = await upsertProveedor({
    nomProveedor: 'TALLER MECANICO AREQUIPA E.I.R.L.',
    docProveedor: '20604455667',
    dirProveedor: 'Parque Industrial Mz. D Lt. 8, Arequipa',
    nomContacto: 'Jorge Quispe',
    telefProveedor: '+51 958 444 555',
    emailProveedor: 'taller@mecanicarequipa.local',
    ubigeoDistInei: '040101',
  });

  const cuentasSeed = [
    {
      idProveedor: provFlota.idProveedor,
      banco: 'BCP',
      tipoCuenta: TipoCuentaBancariaEnum.CORRIENTE,
      moneda: MonedaEnum.USD,
      numeroCuenta: '215-9001234-1-88',
      cci: '002-215-009001234188-21',
      titular: 'RENTA CAR DEL SUR S.A.C.',
      esPrincipal: true,
    },
    {
      idProveedor: provFlota.idProveedor,
      banco: 'Banco de la Nación',
      tipoCuenta: TipoCuentaBancariaEnum.DETRACCION_BN,
      moneda: MonedaEnum.PEN,
      numeroCuenta: '00-101-998877',
      cci: null,
      titular: 'RENTA CAR DEL SUR S.A.C.',
      esPrincipal: false,
    },
    {
      idProveedor: provTaller.idProveedor,
      banco: 'BBVA',
      tipoCuenta: TipoCuentaBancariaEnum.CORRIENTE,
      moneda: MonedaEnum.PEN,
      numeroCuenta: '0011-0234-0100056789',
      cci: '011-234-000100056789-45',
      titular: 'TALLER MECANICO AREQUIPA E.I.R.L.',
      esPrincipal: true,
    },
  ];

  for (const cuenta of cuentasSeed) {
    const existing = await prisma.cuentaBancariaProveedor.findFirst({
      where: {
        idProveedor: cuenta.idProveedor,
        numeroCuenta: cuenta.numeroCuenta,
        eliminadoEn: null,
      },
    });
    if (!existing) {
      await prisma.cuentaBancariaProveedor.create({
        data: {
          ...cuenta,
          idCreadoPor: adminId,
          idActualizadoPor: adminId,
        },
      });
    }
  }

  // 5b. Tarifas de compra por proveedor (N variantes por proveedor y servicio)
  const provServiciosSeed: Array<{
    idProveedor: string;
    codigoServicio: string;
    descripcionTarifa: string;
    moneda: MonedaEnum | null;
    costoReferencial: string | null;
    unidadMedida: UnidadMedidaEnum | null;
    observaciones: string;
  }> = [
    {
      idProveedor: provFlota.idProveedor,
      codigoServicio: 'ALQ-REG',
      descripcionTarifa: 'Subarriendo camioneta Pickup 4x4 (diario)',
      moneda: MonedaEnum.USD,
      costoReferencial: '95.0000',
      unidadMedida: UnidadMedidaEnum.DIA,
      observaciones: 'Tarifa referencial subarriendo camioneta pickup 4x4.',
    },
    {
      idProveedor: provFlota.idProveedor,
      codigoServicio: 'ALQ-REG',
      descripcionTarifa: 'Subarriendo camioneta Pickup 4x4 (mensual)',
      moneda: MonedaEnum.USD,
      costoReferencial: '1750.0000',
      unidadMedida: UnidadMedidaEnum.MES,
      observaciones: 'Tarifa mensual pactada para alquiler regular.',
    },
    {
      idProveedor: provFlota.idProveedor,
      codigoServicio: 'ALQ-SPOT',
      descripcionTarifa: 'Alquiler Spot Máquina Seca Arequipa/Sur',
      moneda: MonedaEnum.PEN,
      costoReferencial: '320.0000',
      unidadMedida: UnidadMedidaEnum.DIA,
      observaciones: 'Tarifa spot máquina seca Arequipa/Sur.',
    },
    {
      idProveedor: provFlota.idProveedor,
      codigoServicio: 'RETEN',
      descripcionTarifa: 'Unidad retén de contingencia',
      moneda: MonedaEnum.USD,
      costoReferencial: '85.0000',
      unidadMedida: UnidadMedidaEnum.DIA,
      observaciones: 'Tarifa unidad retén de contingencia.',
    },
    {
      idProveedor: provTaller.idProveedor,
      codigoServicio: 'CORR',
      descripcionTarifa: 'Correctivo según informe técnico de evento',
      moneda: MonedaEnum.PEN,
      costoReferencial: null,
      unidadMedida: UnidadMedidaEnum.SERVICIO,
      observaciones: 'Cotización según informe técnico de evento.',
    },
    {
      idProveedor: provTaller.idProveedor,
      codigoServicio: 'LAV',
      descripcionTarifa: 'Lavado completo salón y chasis',
      moneda: MonedaEnum.PEN,
      costoReferencial: '35.0000',
      unidadMedida: UnidadMedidaEnum.SERVICIO,
      observaciones: 'Lavado completo salón y chasis.',
    },
  ];

  for (const ps of provServiciosSeed) {
    const idServicio = serviciosPorCodigo.get(ps.codigoServicio);
    if (!idServicio) continue;
    const existing = await prisma.proveedorServicio.findFirst({
      where: {
        idProveedor: ps.idProveedor,
        idServicio,
        descripcionTarifa: { equals: ps.descripcionTarifa, mode: 'insensitive' },
        eliminadoEn: null,
      },
    });
    if (!existing) {
      await prisma.proveedorServicio.create({
        data: {
          idProveedor: ps.idProveedor,
          idServicio,
          descripcionTarifa: ps.descripcionTarifa,
          moneda: ps.moneda,
          costoReferencial: ps.costoReferencial,
          unidadMedida: ps.unidadMedida,
          observaciones: ps.observaciones,
          idCreadoPor: adminId,
          idActualizadoPor: adminId,
        },
      });
    }
  }

  // 6. Unidades (Flota propia y de proveedor)
  const upsertUnidad = async (input: {
    idProveedor: string | null;
    placa: string;
    marca: string;
    modelo: string;
    tipoUnidad: string;
    combustible: CombustibleEnum;
    color: string;
    anio: number;
    kilometraje: number;
    intervaloMantKm: number;
    estado: EstadoUnidadEnum;
  }) => {
    const existing = await prisma.unidad.findFirst({
      where: { placa: input.placa, eliminadoEn: null },
    });
    if (existing) {
      return prisma.unidad.update({
        where: { idUnidad: existing.idUnidad },
        data: {
          anio: existing.anio ?? input.anio,
          intervaloMantKm: input.intervaloMantKm,
          idActualizadoPor: adminId,
        },
      });
    }
    return prisma.unidad.create({
      data: {
        ...input,
        idCreadoPor: adminId,
        idActualizadoPor: adminId,
      },
    });
  };

  const unidadTitular = await upsertUnidad({
    idProveedor: null,
    placa: 'VFA-707',
    marca: 'Toyota',
    modelo: 'Hilux 4x4',
    tipoUnidad: 'Camioneta Pickup',
    combustible: CombustibleEnum.DIESEL,
    color: 'Blanco',
    anio: 2024,
    kilometraje: 42500,
    intervaloMantKm: 5000,
    estado: EstadoUnidadEnum.EN_SERVICIO,
  });

  const unidadReten = await upsertUnidad({
    idProveedor: provFlota.idProveedor,
    placa: 'VEV-840',
    marca: 'Toyota',
    modelo: 'Hilux 4x4',
    tipoUnidad: 'Camioneta Pickup',
    combustible: CombustibleEnum.DIESEL,
    color: 'Plata',
    anio: 2023,
    kilometraje: 19800,
    intervaloMantKm: 5000,
    estado: EstadoUnidadEnum.DISPONIBLE,
  });

  const unidadCkr = await upsertUnidad({
    idProveedor: provFlota.idProveedor,
    placa: 'CKR-296',
    marca: 'Kia',
    modelo: 'Sportage',
    tipoUnidad: 'SUV',
    combustible: CombustibleEnum.GASOLINA,
    color: 'Gris',
    anio: 2022,
    kilometraje: 28100,
    intervaloMantKm: 5000,
    estado: EstadoUnidadEnum.DISPONIBLE,
  });

  // 6b. Documentos vehiculares semilla (Vigente, Por vencer y Vencido)
  const addDaysUtc = (days: number): Date => {
    const now = new Date();
    return new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate() + days));
  };

  const docsSeed: Array<{
    idUnidad: string;
    tipoDocumento: TipoDocumentoUnidadEnum;
    numeroDocumento: string;
    entidadEmisora: string;
    fechaEmision: Date;
    fechaVencimiento: Date;
    observaciones: string;
  }> = [
    {
      idUnidad: unidadTitular.idUnidad,
      tipoDocumento: TipoDocumentoUnidadEnum.SOAT,
      numeroDocumento: 'SOAT-2026-VFA707',
      entidadEmisora: 'Rímac Seguros',
      fechaEmision: addDaysUtc(-120),
      fechaVencimiento: addDaysUtc(245),
      observaciones: 'Póliza SOAT electrónica vigente para operación minera.',
    },
    {
      idUnidad: unidadTitular.idUnidad,
      tipoDocumento: TipoDocumentoUnidadEnum.REVISION_TECNICA,
      numeroDocumento: 'CITV-AQP-44812',
      entidadEmisora: 'Farenet Arequipa',
      fechaEmision: addDaysUtc(-350),
      fechaVencimiento: addDaysUtc(15),
      observaciones: 'Próxima a renovar en 15 días.',
    },
    {
      idUnidad: unidadReten.idUnidad,
      tipoDocumento: TipoDocumentoUnidadEnum.POLIZA,
      numeroDocumento: 'POL-VEH-889201',
      entidadEmisora: 'Pacífico Seguros',
      fechaEmision: addDaysUtc(-60),
      fechaVencimiento: addDaysUtc(305),
      observaciones: 'Cobertura todo riesgo con ausencia de control.',
    },
    {
      idUnidad: unidadCkr.idUnidad,
      tipoDocumento: TipoDocumentoUnidadEnum.SOAT,
      numeroDocumento: 'SOAT-2025-CKR296',
      entidadEmisora: 'La Positiva',
      fechaEmision: addDaysUtc(-370),
      fechaVencimiento: addDaysUtc(-5),
      observaciones: 'Renovación urgente pendiente con proveedor.',
    },
  ];

  for (const doc of docsSeed) {
    const existing = await prisma.unidadDocumento.findFirst({
      where: {
        idUnidad: doc.idUnidad,
        tipoDocumento: doc.tipoDocumento,
        numeroDocumento: doc.numeroDocumento,
        eliminadoEn: null,
      },
    });
    if (!existing) {
      await prisma.unidadDocumento.create({
        data: {
          ...doc,
          idCreadoPor: adminId,
          idActualizadoPor: adminId,
        },
      });
    }
  }

  // 6.5. Tarifario Único de Venta (flota, traslados, implementos, correctivos y servicios generales)
  const tarifarioServiciosSeed: Array<{
    codigo: string;
    codigoServicio: string;
    descripcion: string;
    unidadCobro: UnidadCobroTarifaEnum;
    moneda: MonedaEnum;
    tarifaBase: string;
    monedaCosto?: MonedaEnum | null;
    costoReferencial?: string | null;
    margenMarkupPct?: string | null;
    tipoUnidad?: string | null;
    modalidadServicio?: ModalidadServicioEnum | null;
    modalidadOperativa?: ModalidadOperativaEnum | null;
    ciudadRuta?: string | null;
    kmIncluido?: number | null;
    tarifaKmAdicional?: string | null;
    vigenteDesde: Date;
    vigenteHasta: Date | null;
    observaciones: string;
  }> = [
    {
      codigo: 'TAR-REG-PKP-AQP',
      codigoServicio: 'ALQ-REG',
      descripcion: 'Camioneta Pickup 4x4 — Máquina Seca (Arequipa Metropolitana)',
      tipoUnidad: 'Camioneta Pickup',
      modalidadServicio: ModalidadServicioEnum.REGULAR,
      modalidadOperativa: ModalidadOperativaEnum.MAQUINA_SECA,
      unidadCobro: UnidadCobroTarifaEnum.MENSUAL,
      ciudadRuta: 'Arequipa Metropolitana',
      kmIncluido: 4500,
      moneda: MonedaEnum.USD,
      tarifaBase: '2200.00',
      tarifaKmAdicional: '0.4500',
      vigenteDesde: new Date('2026-01-01'),
      vigenteHasta: null,
      observaciones: 'Tarifa base mensual 4x4 sin conductor para operaciones mineras y logísticas.',
    },
    {
      codigo: 'TAR-REG-MIN-LIM',
      codigoServicio: 'TRANS-PERS',
      descripcion: 'Minibús / Bus — Todo Costo (Lima / Callao Aeropuerto)',
      tipoUnidad: 'Minibús / Bus',
      modalidadServicio: ModalidadServicioEnum.REGULAR,
      modalidadOperativa: ModalidadOperativaEnum.TODO_COSTO,
      unidadCobro: UnidadCobroTarifaEnum.MENSUAL,
      ciudadRuta: 'Lima / Callao (Aeropuerto)',
      kmIncluido: 5000,
      moneda: MonedaEnum.USD,
      tarifaBase: '3450.00',
      tarifaKmAdicional: '0.6500',
      vigenteDesde: new Date('2026-01-01'),
      vigenteHasta: null,
      observaciones: 'Incluye conductor habilitado, combustible y peajes urbanos.',
    },
    {
      codigo: 'TAR-SPOT-VAN-AQP',
      codigoServicio: 'ALQ-SPOT',
      descripcion: 'Van — Todo Costo (Arequipa - Matarani / Mollendo)',
      tipoUnidad: 'Van',
      modalidadServicio: ModalidadServicioEnum.SPOT,
      modalidadOperativa: ModalidadOperativaEnum.TODO_COSTO,
      unidadCobro: UnidadCobroTarifaEnum.DIARIO,
      ciudadRuta: 'Arequipa - Matarani / Mollendo',
      kmIncluido: 250,
      moneda: MonedaEnum.PEN,
      tarifaBase: '620.00',
      tarifaKmAdicional: '2.2000',
      vigenteDesde: new Date('2026-01-01'),
      vigenteHasta: new Date('2026-12-31'),
      observaciones: 'Servicio puntual diario con traslado de personal técnico.',
    },
    {
      codigo: 'TAR-SPOT-SUV-CUS',
      codigoServicio: 'ALQ-SPOT',
      descripcion: 'SUV — Máquina Seca (Arequipa - Cusco Ida y Vuelta)',
      tipoUnidad: 'SUV',
      modalidadServicio: ModalidadServicioEnum.SPOT,
      modalidadOperativa: ModalidadOperativaEnum.MAQUINA_SECA,
      unidadCobro: UnidadCobroTarifaEnum.RUTA,
      ciudadRuta: 'Arequipa - Cusco (Ida y Vuelta)',
      kmIncluido: 1100,
      moneda: MonedaEnum.PEN,
      tarifaBase: '1850.00',
      tarifaKmAdicional: '1.8000',
      vigenteDesde: new Date('2026-03-01'),
      vigenteHasta: null,
      observaciones: 'Tarifa cerrada por ruta interprovincial.',
    },
    {
      codigo: 'IMP-BOT-01',
      codigoServicio: 'IMPL',
      descripcion: 'Botiquín de primeros auxilios normado MTC',
      unidadCobro: UnidadCobroTarifaEnum.UNIDAD,
      moneda: MonedaEnum.PEN,
      tarifaBase: '81.25',
      monedaCosto: MonedaEnum.PEN,
      costoReferencial: '65.00',
      margenMarkupPct: '125.00',
      vigenteDesde: new Date('2026-01-01'),
      vigenteHasta: null,
      observaciones: 'Reposición por pérdida o vencimiento de insumos.',
    },
    {
      codigo: 'IMP-EXT-06',
      codigoServicio: 'IMPL',
      descripcion: 'Extintor PQS 6 kg con soporte y certificado vigente',
      unidadCobro: UnidadCobroTarifaEnum.UNIDAD,
      moneda: MonedaEnum.PEN,
      tarifaBase: '137.50',
      monedaCosto: MonedaEnum.PEN,
      costoReferencial: '110.00',
      margenMarkupPct: '125.00',
      vigenteDesde: new Date('2026-01-01'),
      vigenteHasta: null,
      observaciones: 'Incluye recarga o reposición completa según acta.',
    },
    {
      codigo: 'IMP-FAR-PIR',
      codigoServicio: 'IMPL',
      descripcion: 'Faro pirata LED magnético / neblinero de techo',
      unidadCobro: UnidadCobroTarifaEnum.UNIDAD,
      moneda: MonedaEnum.PEN,
      tarifaBase: '175.00',
      monedaCosto: MonedaEnum.PEN,
      costoReferencial: '140.00',
      margenMarkupPct: '125.00',
      vigenteDesde: new Date('2026-01-01'),
      vigenteHasta: null,
      observaciones: 'Requerido para operaciones mineras y nocturnas.',
    },
    {
      codigo: 'REP-PAR-4X4',
      codigoServicio: 'CORR',
      descripcion: 'Planchado y pintura de paño / parachoques',
      unidadCobro: UnidadCobroTarifaEnum.SERVICIO,
      moneda: MonedaEnum.USD,
      tarifaBase: '225.00',
      monedaCosto: MonedaEnum.USD,
      costoReferencial: '180.00',
      margenMarkupPct: '125.00',
      vigenteDesde: new Date('2026-01-01'),
      vigenteHasta: null,
      observaciones: 'Costo referencial por paño según cotización de taller homologado.',
    },
    {
      codigo: 'ADI-CON-SEG',
      codigoServicio: 'IMPL',
      descripcion: 'Kit de 2 conos de seguridad reflectivos 28" + tacos',
      unidadCobro: UnidadCobroTarifaEnum.UNIDAD,
      moneda: MonedaEnum.PEN,
      tarifaBase: '118.75',
      monedaCosto: MonedaEnum.PEN,
      costoReferencial: '95.00',
      margenMarkupPct: '125.00',
      vigenteDesde: new Date('2026-01-01'),
      vigenteHasta: null,
      observaciones: 'Implementos de seguridad vial estándar.',
    },
  ];

  const tarifariosPorCodigo = new Map<string, string>();
  for (const tar of tarifarioServiciosSeed) {
    const idServicio = serviciosPorCodigo.get(tar.codigoServicio);
    if (!idServicio) continue;
    const existing = await prisma.tarifarioServicio.findFirst({
      where: { codigo: tar.codigo, eliminadoEn: null },
    });
    const record =
      existing ??
      (await prisma.tarifarioServicio.create({
        data: {
          codigo: tar.codigo,
          idServicio,
          descripcion: tar.descripcion,
          unidadCobro: tar.unidadCobro,
          moneda: tar.moneda,
          tarifaBase: tar.tarifaBase,
          monedaCosto: tar.monedaCosto ?? null,
          costoReferencial: tar.costoReferencial ?? null,
          margenMarkupPct: tar.margenMarkupPct ?? null,
          tipoUnidad: tar.tipoUnidad ?? null,
          modalidadServicio: tar.modalidadServicio ?? null,
          modalidadOperativa: tar.modalidadOperativa ?? null,
          ciudadRuta: tar.ciudadRuta ?? null,
          kmIncluido: tar.kmIncluido ?? null,
          tarifaKmAdicional: tar.tarifaKmAdicional ?? null,
          vigenteDesde: tar.vigenteDesde,
          vigenteHasta: tar.vigenteHasta,
          observaciones: tar.observaciones,
          idCreadoPor: adminId,
          idActualizadoPor: adminId,
        },
      }));
    tarifariosPorCodigo.set(tar.codigo, record.idTarifaServicio);
  }

  // 6.8. Cotizaciones Comerciales semilla (Módulo 2 — Planes Regulares y Spot, PEN y USD)
  const comercialId = usuariosMap.get(RolUsuarioEnum.COMERCIAL) ?? adminId;

  const cotizacionG4sCode = '2026-G4S-COT-0001';
  let cotG4s = await prisma.cotizacion.findFirst({
    where: { codigoCotizacion: cotizacionG4sCode, eliminadoEn: null },
  });
  if (!cotG4s) {
    cotG4s = await prisma.cotizacion.create({
      data: {
        codigoCotizacion: cotizacionG4sCode,
        idCliente: clienteG4s.idCliente,
        idOperacion: opG4sTalma.idOperacion,
        atencionNombre: 'Coordinación Operaciones G4S — Talma Lima',
        canalOrigen: CanalOrigenCotizacionEnum.CORREO,
        modalidadServicio: ModalidadServicioEnum.REGULAR,
        modalidadOperativa: ModalidadOperativaEnum.MAQUINA_SECA,
        moneda: MonedaEnum.USD,
        estado: EstadoCotizacionEnum.APROBADA,
        fechaEmision: new Date('2026-10-15'),
        fechaVigencia: new Date('2026-10-30'),
        fechaAprobacion: new Date('2026-10-20'),
        periodoServicio: 'NOVIEMBRE 2026 A ABRIL 2027 — SEDE TALMA LIMA',
        condicionesPago:
          'Emisión de OC al iniciar el servicio. Plazo de aprobación de valorización: 48 h. Crédito 30 días. Precios no incluyen IGV.',
        diasCredito: 30,
        subtotalEstimado: '4400.00',
        igvEstimado: '792.00',
        totalEstimado: '5192.00',
        observaciones: 'Acuerdo marco para 2 camionetas Pickup 4x4 homologadas para aeropuerto.',
        idCreadoPor: comercialId,
        idActualizadoPor: comercialId,
        items: {
          create: [
            {
              orden: 1,
              idTarifaServicio: tarifariosPorCodigo.get('TAR-REG-PKP-AQP') ?? null,
              idServicio: serviciosPorCodigo.get('ALQ-REG') ?? null,
              idProveedorAsignado: provFlota.idProveedor,
              tipoUnidad: 'Camioneta Pickup',
              descripcion: 'Alquiler mensual Toyota Hilux 4x4 — Máquina Seca (4,500 km libres)',
              cantidadUnidades: 2,
              cantidadPeriodos: '1.00',
              unidadCobro: UnidadCobroTarifaEnum.MENSUAL,
              tarifaPactada: '2200.00',
              kmLibreIncluido: 4500,
              tarifaKmExcedente: '0.4500',
              tarifaProveedorPactada: '1750.00',
              rutaOSede: 'Lima / Callao — Talma',
              subtotalLinea: '4400.00',
              idCreadoPor: comercialId,
              idActualizadoPor: comercialId,
            },
          ],
        },
      },
    });
  }

  const cotizacionSdlaCode = '2026-SDLA-COT-0001';
  const existingCotSdla = await prisma.cotizacion.findFirst({
    where: { codigoCotizacion: cotizacionSdlaCode, eliminadoEn: null },
  });
  if (!existingCotSdla) {
    await prisma.cotizacion.create({
      data: {
        codigoCotizacion: cotizacionSdlaCode,
        idCliente: clienteSdla.idCliente,
        idOperacion: opSdlaSur.idOperacion,
        atencionNombre: 'Srta. Fiorella Peña — Adm. Senior de Contratos',
        canalOrigen: CanalOrigenCotizacionEnum.WHATSAPP,
        modalidadServicio: ModalidadServicioEnum.REGULAR,
        modalidadOperativa: ModalidadOperativaEnum.TODO_COSTO,
        moneda: MonedaEnum.PEN,
        estado: EstadoCotizacionEnum.ENVIADA,
        fechaEmision: new Date('2026-11-20'),
        fechaVigencia: new Date('2026-12-15'),
        periodoServicio: 'DICIEMBRE 2026 A MAYO 2027 — OPERACIÓN SUR AREQUIPA',
        condicionesPago:
          'Emisión de OS al iniciar. Aprobación de valorización en 48 h culminado el mes. Crédito 30 días rígido. Tarifa en PEN no incluye IGV.',
        diasCredito: 30,
        subtotalEstimado: '17260.00',
        igvEstimado: '3106.80',
        totalEstimado: '20366.80',
        observaciones: 'Incluye unidad 4x4 full equipo más paquete de conductor relevo y viáticos.',
        idCreadoPor: comercialId,
        idActualizadoPor: comercialId,
        items: {
          create: [
            {
              orden: 1,
              idServicio: serviciosPorCodigo.get('ALQ-REG') ?? null,
              idProveedorAsignado: provFlota.idProveedor,
              tipoUnidad: 'Camioneta Pickup',
              descripcion: 'Alquiler de Unidad Toyota Hilux 4x4 2026 — 5,000 km mensuales',
              cantidadUnidades: 1,
              cantidadPeriodos: '1.00',
              unidadCobro: UnidadCobroTarifaEnum.MENSUAL,
              tarifaPactada: '7200.00',
              kmLibreIncluido: 5000,
              tarifaKmExcedente: '1.2000',
              tarifaProveedorPactada: '5600.00',
              rutaOSede: 'Arequipa — Operación Sur',
              subtotalLinea: '7200.00',
              idCreadoPor: comercialId,
              idActualizadoPor: comercialId,
            },
            {
              orden: 2,
              idServicio: serviciosPorCodigo.get('TRANS-PERS') ?? null,
              tipoUnidad: 'Camioneta Pickup',
              descripcion: 'Conductor relevo + hospedaje + alimentación + combustible (hasta 3,000 km)',
              cantidadUnidades: 1,
              cantidadPeriodos: '1.00',
              unidadCobro: UnidadCobroTarifaEnum.MENSUAL,
              tarifaPactada: '10060.00',
              kmLibreIncluido: 3000,
              tarifaKmExcedente: '1.2000',
              tarifaProveedorPactada: '7900.00',
              rutaOSede: 'Arequipa — Operación Sur',
              subtotalLinea: '10060.00',
              idCreadoPor: comercialId,
              idActualizadoPor: comercialId,
            },
          ],
        },
      },
    });
  }

  const cotizacionSpotCode = '2026-SPOT-COT-0001';
  const existingCotSpot = await prisma.cotizacion.findFirst({
    where: { codigoCotizacion: cotizacionSpotCode, eliminadoEn: null },
  });
  if (!existingCotSpot) {
    await prisma.cotizacion.create({
      data: {
        codigoCotizacion: cotizacionSpotCode,
        idCliente: clienteSpot.idCliente,
        atencionNombre: 'Ing. Carlos Paredes — Solicitud Portal Web',
        canalOrigen: CanalOrigenCotizacionEnum.WEB,
        modalidadServicio: ModalidadServicioEnum.SPOT,
        modalidadOperativa: ModalidadOperativaEnum.TODO_COSTO,
        moneda: MonedaEnum.PEN,
        estado: EstadoCotizacionEnum.BORRADOR,
        fechaEmision: new Date('2026-11-29'),
        fechaVigencia: new Date('2026-12-06'),
        periodoServicio: 'DEL 02 AL 04 DE DICIEMBRE 2026 (3 DÍAS) — RUTA MATARANI',
        condicionesPago: 'Pago 50% adelanto para reserva de unidad y 50% contra conformidad.',
        diasCredito: 0,
        subtotalEstimado: '1860.00',
        igvEstimado: '334.80',
        totalEstimado: '2194.80',
        observaciones: 'Solicitud ingresada por formulario web para visita técnica en puerto.',
        idCreadoPor: comercialId,
        idActualizadoPor: comercialId,
        items: {
          create: [
            {
              orden: 1,
              idTarifaServicio: tarifariosPorCodigo.get('TAR-SPOT-VAN-AQP') ?? null,
              idServicio: serviciosPorCodigo.get('ALQ-SPOT') ?? null,
              tipoUnidad: 'Van',
              descripcion: 'Servicio Spot Van con conductor — Ruta Arequipa / Matarani (3 días)',
              cantidadUnidades: 1,
              cantidadPeriodos: '3.00',
              unidadCobro: UnidadCobroTarifaEnum.DIARIO,
              tarifaPactada: '620.00',
              kmLibreIncluido: 250,
              tarifaKmExcedente: '2.2000',
              tarifaProveedorPactada: '450.00',
              rutaOSede: 'Arequipa - Matarani / Mollendo',
              subtotalLinea: '1860.00',
              idCreadoPor: comercialId,
              idActualizadoPor: comercialId,
            },
          ],
        },
      },
    });
  }

  // 7. Valorización de ejemplo (USD, IGV 18%, con ítem cobrable y unidad retén asumida por Actio)
  const codigoDemo = '2026-VAL01-G4S';
  const existingVal = await prisma.valorizacion.findFirst({
    where: { codigoValorizacion: codigoDemo, eliminadoEn: null },
  });

  if (!existingVal) {
    const srvAlquiler = serviciosMap.get('Alquiler Unidad Regular') ?? null;
    const srvReten = serviciosMap.get('Unidad Retén') ?? null;

    await prisma.valorizacion.create({
      data: {
        codigoValorizacion: codigoDemo,
        idOperacion: opG4sTalma.idOperacion,
        idCotizacion: cotG4s.idCotizacion,
        periodoInicio: new Date('2026-10-29'),
        periodoFin: new Date('2026-11-28'),
        tipoValorizacion: TipoValorizacionEnum.REG,
        moneda: MonedaEnum.USD,
        subtotal: '2200.00',
        igv: '396.00',
        total: '2596.00',
        estado: EstadoValorizacionEnum.BORR,
        idCreadoPor: adminId,
        idActualizadoPor: adminId,
        items: {
          create: [
            {
              idUnidad: unidadTitular.idUnidad,
              idServicio: srvAlquiler,
              tipoConcepto: TipoConceptoEnum.REG,
              fechaInicio: new Date('2026-10-29'),
              fechaFin: new Date('2026-11-28'),
              cantidad: '1.0000',
              precioUnit: '2200.0000',
              adicional: '0.00',
              totalLinea: '2200.00',
              esCobrado: true,
              idCreadoPor: adminId,
              idActualizadoPor: adminId,
            },
            {
              idUnidad: unidadReten.idUnidad,
              idProveedor: provFlota.idProveedor,
              idServicio: srvReten,
              tipoConcepto: TipoConceptoEnum.RETEN,
              fechaInicio: new Date('2026-11-12'),
              fechaFin: new Date('2026-11-14'),
              cantidad: '3.0000',
              precioUnit: '0.0000',
              adicional: '0.00',
              totalLinea: '0.00',
              esCobrado: false,
              idCreadoPor: adminId,
              idActualizadoPor: adminId,
            },
          ],
        },
      },
    });
  }

  console.log('Seed completado correctamente en actio_dev.');
}

main()
  .catch((error) => {
    console.error('Error ejecutando seed:', error);
    process.exitCode = 1;
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
