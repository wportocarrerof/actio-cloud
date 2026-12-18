# Atlas y Diccionario Interactivo de Procesos — Actio Cloud

Esta carpeta contiene los flujogramas interactivos de **Actio Cloud** en lenguaje claro orientado a usuarios de negocio (Comercial, Operaciones, Administración y Gerencia de **ACTIO Perú**).

No requiere servidor ni conexión a internet para abrirse: funciona haciendo doble clic en `index.html` o subiendo la carpeta completa a cualquier alojamiento web (Hostinger, Firebase Hosting, GitHub Pages, etc.) para compartir el enlace con el cliente.

## Contenido actual

- `index.html` — **Mapa General del Sistema** (estado actual vs. pendiente, con acceso directo a cada módulo).
- `01-maestros.html` — **Módulo 1: Maestros de Negocio y Tarifarios** (Datos de ACTIO Perú, Clientes y Sedes, Proveedores con tarifas y flota, Flota con registro fotográfico y Servicios/Tarifarios).
- `02-cotizaciones.html` — **Módulo 2: Gestión de Cotizaciones** (Planes Regulares y Spot, condiciones generales editables, PDF formal, vigencia, aprobación, duplicación y pase directo a valorización).
- `04-valorizaciones.html` — **Módulo 4.1: Valorizaciones a Clientes** (Alquiler Regular, Spot, Exceso de KM, Retén, Correctivos con importación Excel, cálculo exacto + IGV 18% y ciclo de estados).
- `_shared/` — Estilos Miro, motor interactivo compartido (zoom, arrastre, filtro por área, buscador y descarga PNG) y diccionario central (`glosario.js`).

## Cómo actualizar cuando cambien los requerimientos del cliente

Estos flujos son **documentos vivos**:
- Para agregar o editar términos del diccionario global, actualizar `_shared/glosario.js`.
- Para cambiar textos, reglas o responsables de un paso específico, editar el objeto `nodeInfo` al final del archivo HTML del módulo correspondiente.
- Al crear nuevos flujos (`03-operaciones.html`, `04-valorizaciones.html`, `05-seguimiento-docs.html`, `06-tablero-reportes.html`), registrarlos en `ACTIO_MODULES` dentro de `_shared/glosario.js` para que aparezcan automáticamente en el navegador del Diccionario.
