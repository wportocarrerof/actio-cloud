import 'dotenv/config';
import {
  CombustibleEnum,
  EstadoUnidadEnum,
  EstadoValorizacionEnum,
  MonedaEnum,
  PrismaClient,
  RolUsuarioEnum,
  TipoConceptoEnum,
  TipoContactoEnum,
  TipoCuentaBancariaEnum,
  TipoValorizacionEnum,
} from '@prisma/client';

const prisma = new PrismaClient();

async function main(): Promise<void> {
  console.log('Iniciando seed de Actio Cloud (actio_dev)...');

  // 1. Catálogo Ubigeo base (Arequipa, Lima, Callao, Cusco)
  const ubigeos = [
    {
      ubigeoDistInei: '040101',
      ubigeoDistReniec: '040101',
      ubigeoProvInei: '0401',
      ubigeoDeptInei: '04',
      departamentoRegion: 'AREQUIPA',
      provincia: 'AREQUIPA',
      distrito: 'AREQUIPA',
    },
    {
      ubigeoDistInei: '040126',
      ubigeoDistReniec: '040126',
      ubigeoProvInei: '0401',
      ubigeoDeptInei: '04',
      departamentoRegion: 'AREQUIPA',
      provincia: 'AREQUIPA',
      distrito: 'YANAHUARA',
    },
    {
      ubigeoDistInei: '040104',
      ubigeoDistReniec: '040104',
      ubigeoProvInei: '0401',
      ubigeoDeptInei: '04',
      departamentoRegion: 'AREQUIPA',
      provincia: 'AREQUIPA',
      distrito: 'CERRO COLORADO',
    },
    {
      ubigeoDistInei: '150101',
      ubigeoDistReniec: '140101',
      ubigeoProvInei: '1501',
      ubigeoDeptInei: '15',
      departamentoRegion: 'LIMA',
      provincia: 'LIMA',
      distrito: 'LIMA',
    },
    {
      ubigeoDistInei: '070101',
      ubigeoDistReniec: '240101',
      ubigeoProvInei: '0701',
      ubigeoDeptInei: '07',
      departamentoRegion: 'CALLAO',
      provincia: 'CALLAO',
      distrito: 'CALLAO',
    },
    {
      ubigeoDistInei: '080101',
      ubigeoDistReniec: '070101',
      ubigeoProvInei: '0801',
      ubigeoDeptInei: '08',
      departamentoRegion: 'CUSCO',
      provincia: 'CUSCO',
      distrito: 'CUSCO',
    },
  ];

  for (const u of ubigeos) {
    await prisma.ubigeo.upsert({
      where: { ubigeoDistInei: u.ubigeoDistInei },
      update: {},
      create: u,
    });
  }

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

  // 3. Servicios maestros
  const nombresServicios = [
    'Alquiler Unidad Regular',
    'Alquiler Unidad Spot',
    'Exceso de Kilometraje',
    'Unidad Retén',
    'Lavado de Unidad',
    'Reposición de Combustible',
    'Mantenimiento Correctivo / Incidencia',
  ];

  const serviciosMap = new Map<string, string>();
  for (const nombreServicio of nombresServicios) {
    const existing = await prisma.servicio.findFirst({
      where: { nombreServicio, eliminadoEn: null },
    });
    const record =
      existing ??
      (await prisma.servicio.create({
        data: {
          nombreServicio,
          idCreadoPor: adminId,
          idActualizadoPor: adminId,
        },
      }));
    serviciosMap.set(nombreServicio, record.idServicio);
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

  await upsertCliente({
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

  await upsertOperacion({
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

  // 6. Unidades (Flota propia y de proveedor)
  const upsertUnidad = async (input: {
    idProveedor: string | null;
    placa: string;
    marca: string;
    modelo: string;
    tipoUnidad: string;
    combustible: CombustibleEnum;
    color: string;
    kilometraje: number;
    estado: EstadoUnidadEnum;
  }) => {
    const existing = await prisma.unidad.findFirst({
      where: { placa: input.placa, eliminadoEn: null },
    });
    if (existing) return existing;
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
    kilometraje: 42500,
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
    kilometraje: 19800,
    estado: EstadoUnidadEnum.DISPONIBLE,
  });

  await upsertUnidad({
    idProveedor: provFlota.idProveedor,
    placa: 'CKR-296',
    marca: 'Kia',
    modelo: 'Sportage',
    tipoUnidad: 'SUV',
    combustible: CombustibleEnum.GASOLINA,
    color: 'Gris',
    kilometraje: 28100,
    estado: EstadoUnidadEnum.DISPONIBLE,
  });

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
