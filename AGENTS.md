# Reglas del Proyecto — Actio Cloud

Este archivo define las reglas operativas, arquitectónicas y de control de cambios que todo agente (incluido Antigravity) debe cumplir en este repositorio.

## 1. Contexto y Alcance (Fase 1)

- **Cliente:** ACTIO Perú C&M E.I.R.L. (Arequipa, Perú — renta de vehículos corporativa y servicios spot).
- **Alcance de la Fase 1:**
  1. Módulo 1: Maestros de Negocio y Tarifarios (Clientes, Operaciones/Sedes, Proveedores, Flota/Unidades, Tarifarios).
  2. Módulo 2: Gestión de Cotizaciones (Planes Regulares y Spot).
  3. Módulo 3: Operaciones, Control de Flota, Reemplazos/Retenes, Kilometraje e Incidencias/Reparaciones.
  4. Módulo 4: Generación de Valorizaciones (Clientes y Proveedores, con control de plazo de 48 h).
  5. Módulo 5: Seguimiento de Valorizaciones (ciclo de estados, fechas de corte, OC/HES/OS/Conformidad y entregables).
  6. Módulo 6: Tablero de Control y Reportes Exportables.
- **Fuera de alcance en Fase 1 (NO implementar sin aprobación explícita):** Emisión de Facturación Electrónica SUNAT, Notas de Crédito, Cobranzas/SPOT/Factoring y Conciliación Bancaria (previstos para Fase 2).

## 2. Desarrollo Progresivo y Control de Cambios

- **Nunca construir todo el sistema de un solo golpe.** Trabajar estrictamente módulo por módulo y submódulo por submódulo.
- Antes de iniciar un nuevo módulo o cambio estructural, presentar un plan breve (archivos a tocar, impacto en esquema de BD y pruebas) y esperar confirmación del usuario.
- **Estrategia Git (local por ahora):**
  - `main`: rama estable con código verificado.
  - `feature/<modulo>`: una rama por módulo o cambio acotado (ej. `feature/modulo-1-maestros`).
  - No mezclar cambios de módulos distintos en el mismo commit.
  - Usar commits claros y descriptivos (`feat(maestros): ...`, `fix(valorizaciones): ...`, `chore(setup): ...`).
- **Artefactos de referencia:** La carpeta `artefactos/` contiene documentación y archivos pesados locales; nunca modificar ni borrar archivos dentro de `artefactos/` y mantenerla excluida en `.gitignore`.

## 3. Arquitectura y Portabilidad (Opción A — Híbrida Portable)

- **Monorepo `pnpm` con TypeScript estricto de punta a punta:**
  - `apps/web`: Frontend SPA en **React + Vite + TypeScript**.
  - `apps/api`: Backend REST en **Fastify + Prisma + TypeScript**.
  - `packages/shared`: Tipos de dominio, constantes y contratos compartidos (`@actio/shared`).
- **Aislamiento Backend / Frontend:**
  - Toda regla de negocio (cálculo de días, excesos de KM, tipo de cambio, markup en incidencias, IGV 18%, plazos de 48 h, transiciones de estado de valorizaciones) vive en `apps/api` y se prueba con **Vitest**.
  - El frontend (`apps/web`) solo consume la API HTTP y presenta validaciones de UX; nunca duplica lógica crítica ni accede directamente a la base de datos.
- **Portabilidad obligatoria (Firebase ↔ Hostinger):**
  - Usar **PostgreSQL estándar** a través de Prisma y migraciones versionadas.
  - Prohibido acoplar reglas de negocio o consultas a SDKs propietarios de nube (sin Firestore ni Firebase SQL Connect). Cualquier integración futura (Auth, Storage) debe ir detrás de una interfaz/adaptador intercambiable.
- **Entorno actual:** 100% local usando PostgreSQL 19 local (`actio_dev`). Todo lo relacionado a despliegue en nube (Firebase, Cloud Run, Staging, GitHub Actions) queda pospuesto hasta completar y validar el Módulo 1 en local.

## 4. Base de Datos y Reglas de Dominio Críticas

- **Base de datos local:** PostgreSQL 19 (`actio_dev`). Todo cambio de esquema se gestiona vía migraciones versionadas en `apps/api/prisma` (nunca cambios manuales sin migración).
- **Auditoría y borrado lógico:** Respetar los criterios de auditoría y _soft delete_ definidos en el diseño de BD (`artefactos/bd/sql_auditoria_soft_delete.sql`).
- **Moneda dual (`PEN` / `USD`):** Jamás sumar montos de monedas distintas sin separación explícita por moneda. Usar tipos decimales precisos para dinero (nunca aritmética binaria flotante sin redondeo controlado).
- **Secretos y configuración:** Nunca subir archivos `.env` ni credenciales reales al repositorio; documentar toda variable requerida en `.env.example`.

## 5. Estándares de Código y Verificación

- TypeScript con `strict: true` y `noUncheckedIndexedAccess: true`; evitar `any` salvo justificación explícita.
- Para tareas de UI/HTML/CSS en `apps/web`, aplicar las mejores prácticas modernas del navegador (usar la skill `modern-web-guidance` cuando se construyan componentes visuales, formularios, tablas o diálogos).
- Antes de dar por terminada cualquier tarea o módulo:
  1. Ejecutar `pnpm typecheck`, `pnpm lint` y `pnpm build`.
  2. Ejecutar las pruebas unitarias de backend (`Vitest`) cuando estén configuradas en Etapa 3.
  3. Reportar claramente archivos modificados, pruebas ejecutadas y cualquier riesgo o decisión pendiente.

## 6. Diseño UI/UX, Consistencia Visual y Responsividad

- **Patrón maestro obligatorio (consistente con 1.1 Clientes y Sedes):**
  1. **Vista de directorio (grilla):** Toda entidad principal presenta primero cabecera (`.page-intro` con botón primario de creación), resumen KPI (`.kpi-grid`), panel con barra de búsqueda y filtros (`.toolbar`), tabla semántica ordenable (`.data-table` en `.table-wrapper`) y paginación (`.table-footer`).
  2. **Creación y edición separadas de la grilla:** Los formularios de nuevo registro o edición se muestran **siempre** en un modal nativo reutilizando `apps/web/src/components/ModalDialog.tsx` (`<dialog>` + `showModal()`) o en una página/vista dedicada. **Prohibido** incrustar formularios de creación/edición inline debajo de la grilla.
  3. **Ficha de detalle para entidades hijas:** Cuando una entidad tiene subentidades (ej. Operaciones/Contactos de Clientes, Cuentas Bancarias de Proveedores), se gestionan al entrar en su ficha de detalle (`.detail-page` con `.breadcrumb-bar` y `.detail-header`), usando también `<ModalDialog>` para crear o editar cada registro hijo.
- **Reutilización del sistema de diseño:** Antes de implementar o modificar cualquier pantalla en `apps/web`, inspeccionar `apps/web/src/index.css` y reutilizar los componentes compartidos (`ModalDialog`, `ConfirmDialog`, `UbigeoCascadeSelect`, `useFormValidationAria`) y las clases existentes. Nunca inventar clases CSS sin definirlas en `index.css`.
- **Consistencia estricta de etiquetas en todo el sistema:** Cada campo o dato de negocio debe llevar exactamente la **misma etiqueta** en todas las pantallas y contextos donde aparezca (grillas/tablas, filtros, fichas de detalle, formularios de creación/edición y vistas previas/impresiones), evitando sinónimos o variaciones entre vistas (por ejemplo, usar siempre `Período / Alcance` en lugar de alternar con `Fechas / Período del servicio`, `Vigencia` en lugar de `Válida hasta`, `Modalidad` en lugar de `Plan / Modalidad` y `Canal de solicitud` en lugar de `Canal de origen`).
- **Diseño responsivo en todos los dispositivos (Desktop, Tablet y Móvil desde 320 px):**
  - Adaptar tablas con `@container` queries sobre `.table-wrapper` (en pantallas `< 680px`, presentar listas limpias o tarjetas apiladas con etiquetas `::before`, evitando que la página genere scroll horizontal o columnas ilegibles).
  - Respetar objetivos táctiles cómodos en pantallas táctiles (`@media (pointer: coarse)` con mínimo `44px`), modales con scroll interno acotado a `100dvh` y formularios que colapsan a una columna en móvil.
  - En todo formulario que registre dirección y ubicación geográfica, solicitar **primero la Dirección** y **luego la Ubicación obligatoria** (Departamento, Provincia y Distrito), etiquetada simplemente como `Ubicación *` sin jerga técnica (`Ubigeo fiscal`, `INEI`) ni marcas de opcional.
  - Verificar visualmente cada submódulo nuevo en vistas Desktop y Móvil (ej. 1024px+, 440px, 360px) antes de darlo por cerrado.

## 7. Estilo de Comunicación

- **Respuestas breves y sin exceso de detalle técnico por defecto:** En ajustes visuales, de UI/UX, estilos o correcciones menores, responder de forma directa y concisa indicando qué se corrigió y si quedó validado, sin entrar en detalles técnicos de implementación (clases CSS, estructura interna del DOM, etc.) a menos que el usuario lo solicite.
- **Cuándo incluir detalle técnico:** Únicamente cuando el usuario lo pida explícitamente o cuando el cambio afecte la estructura de la base de datos, migraciones, arquitectura o funcionalidades/reglas de negocio del sistema.
