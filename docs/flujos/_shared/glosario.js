/**
 * Actio Cloud — Diccionario Central de Procesos y Términos de Negocio
 * Lenguaje claro orientado a usuarios de ACTIO Perú (sin tecnicismos).
 *
 * Nota: Estos procesos y definiciones pueden ajustarse conforme avance
 * la validación con el cliente.
 */
window.ACTIO_MODULES = [
  { id: 'index', label: 'Mapa General', href: 'index.html', status: 'activo' },
  { id: 'm1', label: '1. Maestros', href: '01-maestros.html', status: 'listo' },
  { id: 'm2', label: '2. Cotizaciones', href: '02-cotizaciones.html', status: 'listo' },
  { id: 'm4', label: '4.1 Valorizaciones', href: '04-valorizaciones.html', status: 'validacion' },
];

window.ACTIO_GLOSSARY = [
  {
    id: 'cliente-sede',
    term: 'Cliente y Operaciones / Sedes',
    areas: ['Comercial', 'Administración'],
    summary:
      'Cada cliente corporativo puede tener varias sedes u operaciones (proyectos o ciudades). En cada sede se configuran su día de corte mensual y qué documentos pide para pagar (OC, HES, OS o firma).',
    page: '01-maestros.html',
    nodeId: 'm1-clientes',
    pageLabel: 'M1 · Maestros',
  },
  {
    id: 'proveedores',
    term: 'Proveedores y Cuentas Bancarias',
    areas: ['Operaciones', 'Administración'],
    summary:
      'Empresas o personas que subarriendan vehículos, brindan servicios o operan talleres. Se guardan sus datos de contacto, cuentas bancarias (incluyendo detracción), tarifas vinculadas y unidades con vista previa fotográfica.',
    page: '01-maestros.html',
    nodeId: 'm1-proveedores',
    pageLabel: 'M1 · Maestros',
  },
  {
    id: 'flota-propia-tercero',
    term: 'Flota Propia vs. Flota de Terceros',
    areas: ['Operaciones'],
    summary:
      'En el sistema conviven las unidades propias de ACTIO Perú y las unidades subarrendadas a proveedores. Cada placa tiene su registro fotográfico, historial de kilometraje, mantenimiento y documentos al día.',
    page: '01-maestros.html',
    nodeId: 'm1-flota',
    pageLabel: 'M1 · Maestros',
  },
  {
    id: 'docs-vehiculares',
    term: 'Documentos Vehiculares y Alertas',
    areas: ['Operaciones'],
    summary:
      'Control de vencimientos de SOAT, Revisión Técnica, Póliza de Seguro, Homologación y Tarjeta de Propiedad. El sistema avisa automáticamente cuando un documento está por vencer o vencido.',
    page: '01-maestros.html',
    nodeId: 'm1-docs-flota',
    pageLabel: 'M1 · Maestros',
  },
  {
    id: 'tarifario-base',
    term: 'Tarifario Base y Catálogo de Servicios',
    areas: ['Comercial', 'Gerencia'],
    summary:
      'Lista oficial de precios referenciales por tipo de vehículo, ruta/ciudad, modalidad (Regular o Spot) y moneda (Soles o Dólares). Acelera la creación de cotizaciones y evita errores de tarifa.',
    page: '01-maestros.html',
    nodeId: 'm1-tarifarios',
    pageLabel: 'M1 · Maestros',
  },
  {
    id: 'datos-empresa',
    term: 'Datos de ACTIO Perú (Membrete y Cuentas)',
    areas: ['Administración', 'Gerencia'],
    summary:
      'Configuración del logo, RUC, dirección, cuentas bancarias y condiciones comerciales de ACTIO Perú que salen automáticamente en las cotizaciones y documentos en PDF.',
    page: '01-maestros.html',
    nodeId: 'm1-empresa',
    pageLabel: 'M1 · Maestros',
  },
  {
    id: 'plan-regular-spot',
    term: 'Plan Regular vs. Servicio Spot',
    areas: ['Comercial', 'Operaciones'],
    summary:
      'Plan Regular corresponde a alquileres recurrentes o mensuales bajo contrato. Servicio Spot corresponde a requerimientos puntuales por días, viajes o traslados específicos.',
    page: '02-cotizaciones.html',
    nodeId: 'm1-modalidad',
    pageLabel: 'M2 · Cotizaciones',
  },
  {
    id: 'km-libre-excedente',
    term: 'Kilometraje Libre y KM Excedente',
    areas: ['Comercial', 'Operaciones'],
    summary:
      'Cantidad de kilómetros incluidos dentro de la tarifa pactada. Si la unidad supera ese límite durante el servicio, la diferencia se cobra usando la tarifa de KM adicional acordada.',
    page: '02-cotizaciones.html',
    nodeId: 'c-items',
    pageLabel: 'M2 · Cotizaciones',
  },
  {
    id: 'margen-interno',
    term: 'Costo de Proveedor y Margen Interno',
    areas: ['Comercial', 'Gerencia'],
    summary:
      'Cuando se cotiza una unidad subarrendada, el equipo puede registrar cuánto nos cobra el proveedor para ver la ganancia estimada. Esta información es privada y jamás aparece en el PDF del cliente.',
    page: '02-cotizaciones.html',
    nodeId: 'c-items',
    pageLabel: 'M2 · Cotizaciones',
  },
  {
    id: 'vigencia-cotizacion',
    term: 'Vigencia de Cotización',
    areas: ['Comercial', 'Cliente'],
    summary:
      'Fecha límite en que se mantienen las tarifas ofrecidas al cliente. Si la fecha pasa sin respuesta, el sistema muestra una alerta y permite marcarla como Vencida o reabrirla con nueva vigencia.',
    page: '02-cotizaciones.html',
    nodeId: 'c-enviada',
    pageLabel: 'M2 · Cotizaciones',
  },
  {
    id: 'duplicar-cotizacion',
    term: 'Duplicar Cotización (+15 días)',
    areas: ['Comercial'],
    summary:
      'Si una cotización ya fue aprobada (y quedó protegida contra cambios) pero el cliente pide una modificación o renovación, se duplica para crear un nuevo Borrador con código nuevo y 15 días de vigencia.',
    page: '02-cotizaciones.html',
    nodeId: 's-duplicar',
    pageLabel: 'M2 · Cotizaciones',
  },
  {
    id: 'moneda-dual',
    term: 'Moneda Dual (Soles y Dólares)',
    areas: ['Comercial', 'Administración', 'Gerencia'],
    summary:
      'El sistema trabaja tanto en Soles (PEN) como en Dólares (USD), pero nunca mezcla monedas distintas en una misma suma ni en una misma cotización o valorización.',
    page: '02-cotizaciones.html',
    nodeId: 'm1-reglas',
    pageLabel: 'M2 · Cotizaciones',
  },
  {
    id: 'borrado-seguro',
    term: 'Historial de Cambios y Borrado Seguro',
    areas: ['Administración', 'Gerencia'],
    summary:
      'El sistema registra quién creó o modificó cada dato y en qué fecha. Cuando se elimina un registro, se archiva de forma segura sin perder el historial contable ni operativo.',
    page: '01-maestros.html',
    nodeId: 'm1-base',
    pageLabel: 'M1 · Maestros',
  },
  {
    id: 'reten-reemplazo',
    term: 'Retén / Reemplazo de Unidad',
    areas: ['Operaciones'],
    summary:
      'Vehículo de respaldo que sustituye temporalmente a una unidad en mantenimiento o incidente, diferenciando si el reemplazo es asumido por ACTIO o cobrable al cliente.',
    page: 'index.html',
    nodeId: 'm3-retenes',
    pageLabel: 'Mapa General',
  },
  {
    id: 'incidencias-markup',
    term: 'Incidencias, Talleres y Recargo (Markup)',
    areas: ['Operaciones', 'Administración'],
    summary:
      'Registro de reparaciones o daños en taller con su informe, tipo de cambio y porcentaje de recargo automático cuando corresponde trasladar el cobro al cliente.',
    page: 'index.html',
    nodeId: 'm3-incidencias',
    pageLabel: 'Mapa General',
  },
  {
    id: 'valorizacion-cliente',
    term: 'Valorización a Clientes',
    areas: ['Administración', 'Comercial'],
    summary:
      'Resumen económico periódico (Alquiler Regular, Spot, Exceso de KM, Retén y Correctivos/Adicionales + IGV 18%) que se genera manualmente o desde una cotización aprobada y se envía al cliente para su conformidad.',
    page: '04-valorizaciones.html',
    nodeId: 'v-cabecera',
    pageLabel: 'M4.1 · Valorizaciones',
  },
  {
    id: 'importacion-excel-correctivos',
    term: 'Importación Excel de Correctivos',
    areas: ['Administración', 'Operaciones'],
    summary:
      'Permite cargar en lote desde una hoja de Excel los ítems de mantenimientos correctivos o adicionales dentro de una valorización, evitando digitación manual línea por línea.',
    page: '04-valorizaciones.html',
    nodeId: 'v-items',
    pageLabel: 'M4.1 · Valorizaciones',
  },
  {
    id: 'valorizacion-proveedor-48h',
    term: 'Valorización a Proveedores (Plazo 48 h)',
    areas: ['Administración', 'Operaciones'],
    summary:
      'Cruce entre los días realmente trabajados y la tarifa pactada con el proveedor. Se controla un plazo objetivo de 48 horas para habilitarle la emisión de su factura.',
    page: 'index.html',
    nodeId: 'm4-proveedores',
    pageLabel: 'Mapa General',
  },
  {
    id: 'oc-hes-conformidad',
    term: 'OC, HES, OS y Conformidad',
    areas: ['Administración', 'Cliente'],
    summary:
      'Documentos de respaldo que exige cada cliente para aprobar una valorización: Orden de Compra (OC), Hoja de Entrada de Servicio (HES), Orden de Servicio (OS) y firma de conformidad.',
    page: 'index.html',
    nodeId: 'm5-seguimiento',
    pageLabel: 'Mapa General',
  },
];
