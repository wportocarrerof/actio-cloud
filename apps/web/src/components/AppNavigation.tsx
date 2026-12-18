import type { HealthResponse } from '@actio/shared';
import {
  useCallback,
  useEffect,
  useId,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type FocusEvent as ReactFocusEvent,
  type MouseEvent as ReactMouseEvent,
  type PointerEvent as ReactPointerEvent,
  type ReactNode,
} from 'react';
import actioLogoUrl from '../assets/actio-logo.png';

export type Submodulo =
  | 'clientes'
  | 'proveedores'
  | 'flota'
  | 'tarifarios'
  | 'cotizaciones'
  | 'valorizaciones'
  | 'empresa'
  | 'manual-flujo';

export type HealthState =
  | { status: 'loading' }
  | { status: 'ok'; data: HealthResponse }
  | { status: 'error' };

export type AreaId = 'tablero' | 'comercial' | 'operaciones' | 'valorizaciones' | 'maestros';

type NavIconId =
  | 'dashboard'
  | 'report'
  | 'quote'
  | 'tag'
  | 'truck'
  | 'calendar'
  | 'speed'
  | 'wrench'
  | 'receipt'
  | 'check-circle'
  | 'folder'
  | 'building'
  | 'users'
  | 'settings';

export interface NavItemConfig {
  id: string;
  label: string;
  description: string;
  icon: NavIconId;
  submodulo?: Submodulo;
  pendingBadge?: 'M3' | 'M4' | 'M5' | 'M6';
}

export interface NavAreaConfig {
  id: AreaId;
  label: string;
  heading: string;
  pendingArea?: boolean;
  items: readonly NavItemConfig[];
}

export const NAV_AREAS: readonly NavAreaConfig[] = [
  {
    id: 'tablero',
    label: 'Tablero',
    heading: 'Dirección y Reportes',
    pendingArea: true,
    items: [
      {
        id: 'tablero-control',
        label: 'Tablero de Control',
        description: 'KPIs de valorizaciones en PEN/USD y alertas',
        icon: 'dashboard',
        pendingBadge: 'M6',
      },
      {
        id: 'reportes-exportables',
        label: 'Reportes Exportables',
        description: 'Descargas en Excel y PDF de cortes y flota',
        icon: 'report',
        pendingBadge: 'M6',
      },
    ],
  },
  {
    id: 'comercial',
    label: 'Comercial',
    heading: 'Gestión Comercial',
    items: [
      {
        id: 'cotizaciones',
        label: 'Cotizaciones',
        description: 'Planes Regulares y Spot · Web, WhatsApp y Correo',
        icon: 'quote',
        submodulo: 'cotizaciones',
      },
    ],
  },
  {
    id: 'operaciones',
    label: 'Operaciones',
    heading: 'Operaciones y Flota',
    items: [
      {
        id: 'flota',
        label: 'Flota y Unidades',
        description: 'Placas propias/terceros, SOAT y Rev. Técnica',
        icon: 'truck',
        submodulo: 'flota',
      },
      {
        id: 'actas-retenes',
        label: 'Actas y Unidades Retén',
        description: 'Entregas, devoluciones y reemplazos en servicio',
        icon: 'calendar',
        pendingBadge: 'M3',
      },
      {
        id: 'control-kilometraje',
        label: 'Control de Kilometraje',
        description: 'Odómetros mensual/spot y cálculo de excesos',
        icon: 'speed',
        pendingBadge: 'M3',
      },
      {
        id: 'incidencias-talleres',
        label: 'Incidencias y Talleres',
        description: 'Eventos, reparaciones, tipo de cambio y markup',
        icon: 'wrench',
        pendingBadge: 'M3',
      },
    ],
  },
  {
    id: 'valorizaciones',
    label: 'Valorizaciones',
    heading: 'Valorizaciones y Seguimiento',
    items: [
      {
        id: 'valorizaciones-clientes',
        label: 'Valorizaciones a Clientes',
        description: 'Consolidación de días, KM, extras y correctivos',
        icon: 'receipt',
        submodulo: 'valorizaciones',
      },
      {
        id: 'valorizaciones-proveedores',
        label: 'Valorizaciones de Proveedores',
        description: 'Cruce operativo y control de plazo de 48 horas',
        icon: 'check-circle',
        pendingBadge: 'M4',
      },
      {
        id: 'seguimiento-entregables',
        label: 'Seguimiento y Entregables',
        description: 'Estados, cortes por cliente, OC, HES, OS y docs',
        icon: 'folder',
        pendingBadge: 'M5',
      },
    ],
  },
  {
    id: 'maestros',
    label: 'Maestros',
    heading: 'Maestros de Negocio',
    items: [
      {
        id: 'clientes',
        label: 'Clientes y Sedes',
        description: 'Empresas, operaciones, contactos y cortes',
        icon: 'building',
        submodulo: 'clientes',
      },
      {
        id: 'proveedores',
        label: 'Proveedores',
        description: 'Subarrendadores, talleres, cuentas y flota',
        icon: 'users',
        submodulo: 'proveedores',
      },
      {
        id: 'tarifarios',
        label: 'Servicios y Tarifas',
        description: 'Catálogo de servicios, tarifas de venta y de proveedores',
        icon: 'tag',
        submodulo: 'tarifarios',
      },
    ],
  },
] as const;

function isConfigSubmodulo(submodulo: Submodulo): boolean {
  return submodulo === 'empresa' || submodulo === 'manual-flujo';
}

function getActiveArea(submodulo: Submodulo): NavAreaConfig | null {
  if (isConfigSubmodulo(submodulo)) return null;
  const found = NAV_AREAS.find((area) => area.items.some((item) => item.submodulo === submodulo));
  return found ?? NAV_AREAS[NAV_AREAS.length - 1]!;
}

function NavIcon({ icon }: { icon: NavIconId }): ReactNode {
  const common = {
    className: 'nav-dropdown-svg',
    viewBox: '0 0 24 24',
    fill: 'none',
    stroke: 'currentColor',
    strokeWidth: 1.9,
    strokeLinecap: 'round' as const,
    strokeLinejoin: 'round' as const,
    'aria-hidden': true,
  };

  switch (icon) {
    case 'dashboard':
      return (
        <svg {...common}>
          <rect x="3" y="3" width="7" height="9" rx="1" />
          <rect x="14" y="3" width="7" height="5" rx="1" />
          <rect x="14" y="12" width="7" height="9" rx="1" />
          <rect x="3" y="16" width="7" height="5" rx="1" />
        </svg>
      );
    case 'report':
      return (
        <svg {...common}>
          <path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z" />
          <polyline points="14 2 14 8 20 8" />
          <line x1="8" y1="17" x2="8" y2="13" />
          <line x1="12" y1="17" x2="12" y2="11" />
          <line x1="16" y1="17" x2="16" y2="14" />
        </svg>
      );
    case 'quote':
      return (
        <svg {...common}>
          <path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z" />
          <polyline points="14 2 14 8 20 8" />
          <line x1="16" y1="13" x2="8" y2="13" />
          <line x1="16" y1="17" x2="8" y2="17" />
        </svg>
      );
    case 'tag':
      return (
        <svg {...common}>
          <path d="M20.59 13.41l-7.17 7.17a2 2 0 0 1-2.83 0L2 12V2h10l8.59 8.59a2 2 0 0 1 0 2.82z" />
          <circle cx="7" cy="7" r="1.2" fill="currentColor" stroke="none" />
        </svg>
      );
    case 'truck':
      return (
        <svg {...common}>
          <path d="M5 17H3v-5l2-5h14l2 5v5h-2" />
          <circle cx="7.5" cy="17.5" r="2.2" />
          <circle cx="16.5" cy="17.5" r="2.2" />
          <line x1="9.7" y1="17.5" x2="14.3" y2="17.5" />
        </svg>
      );
    case 'calendar':
      return (
        <svg {...common}>
          <rect x="3" y="4" width="18" height="17" rx="2" />
          <line x1="16" y1="2" x2="16" y2="6" />
          <line x1="8" y1="2" x2="8" y2="6" />
          <line x1="3" y1="10" x2="21" y2="10" />
        </svg>
      );
    case 'speed':
      return (
        <svg {...common}>
          <circle cx="12" cy="12" r="9" />
          <polyline points="12 7 12 12 15.5 14" />
        </svg>
      );
    case 'wrench':
      return (
        <svg {...common}>
          <path d="M14.7 6.3a1 1 0 0 0 0 1.4l1.6 1.6a1 1 0 0 0 1.4 0l3.5-3.5a5.5 5.5 0 0 1-7.4 7.4l-6.6 6.6a2 2 0 1 1-2.8-2.8l6.6-6.6a5.5 5.5 0 0 1 7.4-7.4l-3.7 3.3z" />
        </svg>
      );
    case 'receipt':
      return (
        <svg {...common}>
          <rect x="3" y="4" width="18" height="16" rx="2" />
          <line x1="3" y1="10" x2="21" y2="10" />
          <line x1="7" y1="15" x2="12" y2="15" />
        </svg>
      );
    case 'check-circle':
      return (
        <svg {...common}>
          <circle cx="12" cy="12" r="9" />
          <polyline points="8.5 12.5 11 15 16 9.5" />
        </svg>
      );
    case 'folder':
      return (
        <svg {...common}>
          <path d="M22 19a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h5l2 3h9a2 2 0 0 1 2 2z" />
        </svg>
      );
    case 'building':
      return (
        <svg {...common}>
          <path d="M3 21h18" />
          <path d="M5 21V7l8-4v18" />
          <path d="M19 21V11l-6-4" />
          <line x1="9" y1="9" x2="9" y2="9.01" />
          <line x1="9" y1="13" x2="9" y2="13.01" />
          <line x1="9" y1="17" x2="9" y2="17.01" />
        </svg>
      );
    case 'users':
      return (
        <svg {...common}>
          <path d="M17 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2" />
          <circle cx="9" cy="7" r="4" />
          <path d="M23 21v-2a4 4 0 0 0-3-3.87" />
          <path d="M16 3.13a4 4 0 0 1 0 7.75" />
        </svg>
      );
    case 'settings':
      return (
        <svg {...common}>
          <circle cx="12" cy="12" r="3" />
          <path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 0 1-2.83 2.83l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 0 1-4 0v-.09A1.65 1.65 0 0 0 9 19.4a1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 0 1-2.83-2.83l.06-.06a1.65 1.65 0 0 0 .33-1.82 1.65 1.65 0 0 0-1.51-1H3a2 2 0 0 1 0-4h.09A1.65 1.65 0 0 0 4.6 9a1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 0 1 2.83-2.83l.06.06a1.65 1.65 0 0 0 1.82.33H9a1.65 1.65 0 0 0 1-1.51V3a2 2 0 0 1 4 0v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 0 1 2.83 2.83l-.06.06a1.65 1.65 0 0 0-.33 1.82V9a1.65 1.65 0 0 0 1.51 1H21a2 2 0 0 1 0 4h-.09a1.65 1.65 0 0 0-1.51 1z" />
        </svg>
      );
  }
}

interface AppNavigationProps {
  submodulo: Submodulo;
  health: HealthState;
  onSelectSubmodulo: (next: Submodulo) => void;
}

function supportsPopoverApi(): boolean {
  return typeof HTMLElement !== 'undefined' && Object.hasOwn(HTMLElement.prototype, 'popover');
}

function supportsAnchorPositioning(): boolean {
  return typeof CSS !== 'undefined' && typeof CSS.supports === 'function' && CSS.supports('position-area', 'block-end');
}

export function AppNavigation({ submodulo, health, onSelectSubmodulo }: AppNavigationProps) {
  const idPrefix = useId();
  const siteMenuId = `${idPrefix}-site-menu`;

  const activeArea = useMemo(() => getActiveArea(submodulo), [submodulo]);

  const headerRef = useRef<HTMLElement | null>(null);
  const innerRef = useRef<HTMLDivElement | null>(null);
  const siteMenuRef = useRef<HTMLUListElement | null>(null);
  const menuButtonRef = useRef<HTMLButtonElement | null>(null);
  const triggerRefs = useRef<Partial<Record<AreaId, HTMLButtonElement | null>>>({});
  const submenuRefs = useRef<Partial<Record<AreaId, HTMLUListElement | null>>>({});
  const previewedAreaRef = useRef<AreaId | null>(null);
  const lastCollapsedWidthRef = useRef<number>(0);

  const [isWide, setIsWide] = useState<boolean>(true);
  const [isMobileMenuOpen, setIsMobileMenuOpen] = useState<boolean>(false);
  const [openWideArea, setOpenWideArea] = useState<AreaId | null>(null);
  const [narrowOpenAreas, setNarrowOpenAreas] = useState<Record<AreaId, boolean>>(() => ({
    tablero: false,
    comercial: activeArea?.id === 'comercial',
    operaciones: activeArea?.id === 'operaciones',
    valorizaciones: false,
    maestros: activeArea?.id === 'maestros',
  }));

  // Keep the active area expanded in narrow accordion when navigating across areas.
  useEffect(() => {
    if (!activeArea) return;
    setNarrowOpenAreas((prev) =>
      prev[activeArea.id] ? prev : { ...prev, [activeArea.id]: true },
    );
  }, [activeArea]);

  // Synchronize popover attributes on the single navigation tree whenever layout mode changes.
  const syncPopoverAttributes = useCallback((wide: boolean) => {
    const siteMenu = siteMenuRef.current;
    const hasPopover = supportsPopoverApi();

    if (siteMenu && hasPopover) {
      if (wide) {
        if (siteMenu.matches(':popover-open')) {
          siteMenu.hidePopover();
        }
        siteMenu.removeAttribute('popover');
      } else {
        siteMenu.setAttribute('popover', 'auto');
      }
    }

    for (const area of NAV_AREAS) {
      const submenu = submenuRefs.current[area.id];
      if (!submenu) continue;
      if (wide && hasPopover) {
        submenu.setAttribute('popover', 'auto');
      } else {
        if (hasPopover && submenu.matches(':popover-open')) {
          submenu.hidePopover();
        }
        submenu.removeAttribute('popover');
      }
    }
  }, []);

  // Measure whether the inline topbar fits without overflowing (Modern Web Guidance `navbar` pattern).
  useLayoutEffect(() => {
    const header = headerRef.current;
    const inner = innerRef.current;
    const siteMenu = siteMenuRef.current;
    if (!header || !inner || !siteMenu) return;

    let rafId = 0;
    let resizeRafId = 0;

    const measure = (force = false) => {
      const currentWidth = header.clientWidth;
      const currentlyWide = header.classList.contains('is-wide');
      if (!force && !currentlyWide && currentWidth <= lastCollapsedWidthRef.current) {
        return;
      }

      const wasMobileOpen = supportsPopoverApi() && siteMenu.matches(':popover-open');
      header.classList.add('is-measuring', 'is-wide');

      // Temporarily ensure siteMenu is inline so scrollWidth reflects the full horizontal row.
      const hadPopover = siteMenu.hasAttribute('popover');
      if (hadPopover) siteMenu.removeAttribute('popover');

      const fits = inner.scrollWidth <= inner.clientWidth + 1;

      if (!fits) {
        header.classList.remove('is-wide');
        lastCollapsedWidthRef.current = currentWidth;
      } else {
        lastCollapsedWidthRef.current = 0;
      }

      syncPopoverAttributes(fits);
      setIsWide(fits);

      if (!fits && wasMobileOpen && supportsPopoverApi()) {
        try {
          siteMenu.showPopover();
        } catch {
          // Ignore if already open
        }
      }

      cancelAnimationFrame(rafId);
      rafId = requestAnimationFrame(() => {
        header.classList.remove('is-measuring');
      });
    };

    measure(true);

    const observer = new ResizeObserver(() => {
      cancelAnimationFrame(resizeRafId);
      resizeRafId = requestAnimationFrame(() => {
        measure(false);
      });
    });
    observer.observe(header);
    observer.observe(siteMenu);

    return () => {
      cancelAnimationFrame(rafId);
      cancelAnimationFrame(resizeRafId);
      observer.disconnect();
    };
  }, [syncPopoverAttributes]);

  // Listen to native `toggle` events on the mobile popover and wide submenu popovers.
  useEffect(() => {
    const siteMenu = siteMenuRef.current;
    const cleanups: Array<() => void> = [];

    if (siteMenu) {
      const onMobileToggle = (event: Event) => {
        const toggleEvent = event as ToggleEvent;
        const opened = toggleEvent.newState === 'open';
        setIsMobileMenuOpen(opened);
        if (opened && !supportsAnchorPositioning() && menuButtonRef.current) {
          const rect = menuButtonRef.current.getBoundingClientRect();
          siteMenu.style.top = `${Math.round(rect.bottom + 8)}px`;
        }
      };
      siteMenu.addEventListener('toggle', onMobileToggle);
      cleanups.push(() => siteMenu.removeEventListener('toggle', onMobileToggle));
    }

    for (const area of NAV_AREAS) {
      const submenu = submenuRefs.current[area.id];
      const trigger = triggerRefs.current[area.id];
      if (!submenu) continue;

      const onSubmenuToggle = (event: Event) => {
        const toggleEvent = event as ToggleEvent;
        const opened = toggleEvent.newState === 'open';
        if (opened) {
          setOpenWideArea(area.id);
          if (!supportsAnchorPositioning() && trigger) {
            const triggerRect = trigger.getBoundingClientRect();
            const menuRect = submenu.getBoundingClientRect();
            const gap = 8;
            let top = triggerRect.bottom + gap;
            if (top + menuRect.height > window.innerHeight - 12) {
              top = Math.max(12, triggerRect.top - menuRect.height - gap);
            }
            const left = Math.max(
              12,
              Math.min(triggerRect.left, window.innerWidth - menuRect.width - 12),
            );
            submenu.style.top = `${Math.round(top)}px`;
            submenu.style.left = `${Math.round(left)}px`;
          }
        } else {
          setOpenWideArea((current) => (current === area.id ? null : current));
          if (previewedAreaRef.current === area.id) {
            previewedAreaRef.current = null;
          }
        }
      };

      submenu.addEventListener('toggle', onSubmenuToggle);
      cleanups.push(() => submenu.removeEventListener('toggle', onSubmenuToggle));
    }

    return () => {
      for (const cleanup of cleanups) cleanup();
    };
  }, []);

  const closeAllMenus = useCallback(() => {
    previewedAreaRef.current = null;
    if (supportsPopoverApi()) {
      for (const area of NAV_AREAS) {
        const submenu = submenuRefs.current[area.id];
        if (submenu?.matches(':popover-open')) {
          submenu.hidePopover();
        }
      }
      if (siteMenuRef.current?.matches(':popover-open')) {
        siteMenuRef.current.hidePopover();
      }
    }
    setOpenWideArea(null);
    setIsMobileMenuOpen(false);
  }, []);

  const handleSelectItem = useCallback(
    (item: NavItemConfig) => {
      if (!item.submodulo) return;
      closeAllMenus();
      onSelectSubmodulo(item.submodulo);
    },
    [closeAllMenus, onSelectSubmodulo],
  );

  const handleSelectConfig = useCallback(() => {
    closeAllMenus();
    onSelectSubmodulo('empresa');
  }, [closeAllMenus, onSelectSubmodulo]);

  const handleSelectManualFlujo = useCallback(() => {
    closeAllMenus();
    onSelectSubmodulo('manual-flujo');
  }, [closeAllMenus, onSelectSubmodulo]);

  const handleAreaPointerEnter = useCallback(
    (areaId: AreaId, event: ReactPointerEvent<HTMLLIElement>) => {
      if (!isWide || !supportsPopoverApi()) return;
      if (event.pointerType === 'touch') return;
      if (!window.matchMedia('(hover: hover)').matches) return;

      const submenu = submenuRefs.current[areaId];
      const trigger = triggerRefs.current[areaId];
      if (!submenu || !trigger) return;
      if (submenu.matches(':popover-open')) return;

      previewedAreaRef.current = areaId;
      try {
        (submenu as HTMLElement & { showPopover: (options?: { source?: HTMLElement }) => void }).showPopover({
          source: trigger,
        });
      } catch {
        try {
          submenu.showPopover();
        } catch {
          // Ignore if browser rejects showPopover
        }
      }
    },
    [isWide],
  );

  const handleAreaPointerLeave = useCallback(
    (areaId: AreaId, event: ReactPointerEvent<HTMLLIElement>) => {
      if (!isWide || !supportsPopoverApi()) return;
      if (event.pointerType === 'touch') return;
      if (previewedAreaRef.current !== areaId) return;

      const submenu = submenuRefs.current[areaId];
      previewedAreaRef.current = null;
      if (submenu?.matches(':popover-open')) {
        submenu.hidePopover();
      }
    },
    [isWide],
  );

  const handleAreaFocusOut = useCallback(
    (areaId: AreaId, event: ReactFocusEvent<HTMLLIElement>) => {
      if (!isWide || !supportsPopoverApi()) return;
      const related = event.relatedTarget as Node | null;
      if (related && event.currentTarget.contains(related)) return;
      const submenu = submenuRefs.current[areaId];
      if (submenu?.matches(':popover-open')) {
        previewedAreaRef.current = null;
        submenu.hidePopover();
      }
    },
    [isWide],
  );

  const handleAreaTriggerClick = useCallback(
    (areaId: AreaId, event: ReactMouseEvent<HTMLButtonElement>) => {
      if (!isWide) {
        event.preventDefault();
        setNarrowOpenAreas((prev) => ({ ...prev, [areaId]: !prev[areaId] }));
        return;
      }

      // If the submenu is open solely from hover preview, clicking pins it open instead of closing.
      if (previewedAreaRef.current === areaId) {
        previewedAreaRef.current = null;
        event.preventDefault();
        return;
      }

      // Fallback toggle when Popover API is unavailable.
      if (!supportsPopoverApi()) {
        event.preventDefault();
        setOpenWideArea((curr) => (curr === areaId ? null : areaId));
      }
    },
    [isWide],
  );

  const handleMobileMenuClick = useCallback(() => {
    if (!supportsPopoverApi()) {
      setIsMobileMenuOpen((prev) => !prev);
    }
  }, []);

  const healthLabel =
    health.status === 'loading'
      ? 'Conectando...'
      : health.status === 'ok'
        ? `${health.data.database.name ?? 'BD'} · ${health.data.database.status === 'connected' ? 'Conectado' : 'Sin BD'}`
        : 'API sin conexión';

  const healthCompactLabel =
    health.status === 'loading'
      ? 'API...'
      : health.status === 'ok'
        ? health.data.database.name ?? 'BD'
        : 'Sin API';

  const healthTone =
    health.status === 'loading'
      ? 'status-dot--warn'
      : health.status === 'ok' && health.data.database.status === 'connected'
        ? 'status-dot--ok'
        : 'status-dot--err';

  return (
    <div className="app-header-group">
      <header ref={headerRef} className={`topbar ${isWide ? 'is-wide' : 'is-narrow'}`}>
        <div ref={innerRef} className="topbar-inner">
          <div className="brand">
            <img
              src={actioLogoUrl}
              alt=""
              width={34}
              height={34}
              decoding="async"
              className="brand-mark"
            />
            <strong className="brand-name">Actio Cloud</strong>
          </div>

          <nav className="site-nav" aria-label="Navegación principal por áreas">
            <button
              ref={menuButtonRef}
              type="button"
              className="nav-menu-trigger"
              popoverTarget={siteMenuId}
              popoverTargetAction="toggle"
              aria-controls={siteMenuId}
              aria-expanded={isMobileMenuOpen}
              onClick={handleMobileMenuClick}
            >
              <svg
                className="nav-menu-icon"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="2.1"
                strokeLinecap="round"
                aria-hidden="true"
              >
                <line x1="4" y1="7" x2="20" y2="7" />
                <line x1="4" y1="12" x2="20" y2="12" />
                <line x1="4" y1="17" x2="20" y2="17" />
              </svg>
              <span>Menú</span>
            </button>

            <ul
              ref={siteMenuRef}
              id={siteMenuId}
              className={`site-menu ${!isWide && !supportsPopoverApi() && isMobileMenuOpen ? 'is-fallback-open' : ''}`}
            >
              {NAV_AREAS.map((area) => {
                const submenuId = `${idPrefix}-submenu-${area.id}`;
                const isCurrentArea = activeArea?.id === area.id;
                const isExpanded = isWide ? openWideArea === area.id : Boolean(narrowOpenAreas[area.id]);

                return (
                  <li
                    key={area.id}
                    className={`nav-area-item ${isCurrentArea ? 'nav-area-item--active' : ''}`}
                    onPointerEnter={(event) => handleAreaPointerEnter(area.id, event)}
                    onPointerLeave={(event) => handleAreaPointerLeave(area.id, event)}
                    onBlur={(event) => handleAreaFocusOut(area.id, event)}
                  >
                    <button
                      ref={(node) => {
                        triggerRefs.current[area.id] = node;
                      }}
                      type="button"
                      className={`nav-area-trigger ${isCurrentArea ? 'nav-area-trigger--active' : ''} ${area.pendingArea ? 'nav-area-trigger--pending' : ''}`}
                      aria-expanded={isExpanded}
                      aria-controls={submenuId}
                      popoverTarget={isWide ? submenuId : undefined}
                      onClick={(event) => handleAreaTriggerClick(area.id, event)}
                    >
                      <span>{area.label}</span>
                      {area.pendingArea && !isWide ? (
                        <span className="nav-area-soon-chip">Próx.</span>
                      ) : null}
                      <svg
                        className="nav-chevron"
                        viewBox="0 0 20 20"
                        fill="none"
                        stroke="currentColor"
                        strokeWidth="2"
                        strokeLinecap="round"
                        strokeLinejoin="round"
                        aria-hidden="true"
                      >
                        <polyline points="5 8 10 13 15 8" />
                      </svg>
                    </button>

                    <ul
                      ref={(node) => {
                        submenuRefs.current[area.id] = node;
                      }}
                      id={submenuId}
                      className={`nav-dropdown-list ${isWide && !supportsPopoverApi() && openWideArea === area.id ? 'is-fallback-open' : ''}`}
                      hidden={!isWide && !narrowOpenAreas[area.id]}
                    >
                      <li className="nav-dropdown-heading" role="presentation">
                        {area.heading}
                      </li>
                      {area.items.map((item) => {
                        const isActivePage = item.submodulo === submodulo;
                        const isPending = !item.submodulo;

                        return (
                          <li key={item.id} className="nav-dropdown-entry">
                            <button
                              type="button"
                              className={`nav-dropdown-item ${isActivePage ? 'nav-dropdown-item--current' : ''} ${isPending ? 'nav-dropdown-item--pending' : ''}`}
                              aria-current={isActivePage ? 'page' : undefined}
                              disabled={isPending}
                              title={
                                isPending && item.pendingBadge
                                  ? `Próximamente (${item.pendingBadge} · Fase 1)`
                                  : undefined
                              }
                              onClick={() => handleSelectItem(item)}
                            >
                              <span className="nav-dropdown-icon" aria-hidden="true">
                                <NavIcon icon={item.icon} />
                              </span>
                              <span className="nav-dropdown-copy">
                                <span className="nav-dropdown-title-row">
                                  <span className="nav-dropdown-title">{item.label}</span>
                                  {isActivePage ? (
                                    <span className="nav-item-badge nav-item-badge--current">Actual</span>
                                  ) : item.pendingBadge ? (
                                    <span className="nav-item-badge nav-item-badge--pending">
                                      {item.pendingBadge}
                                    </span>
                                  ) : (
                                    <span className="nav-item-badge nav-item-badge--ready">Activo</span>
                                  )}
                                </span>
                                <span className="nav-dropdown-desc">{item.description}</span>
                              </span>
                            </button>
                          </li>
                        );
                      })}
                    </ul>
                  </li>
                );
              })}

              {/* Configuración: ruedita a la derecha de Maestros en escritorio; opción separada al final en móvil */}
              <li
                className={`nav-config-item ${isConfigSubmodulo(submodulo) ? 'nav-config-item--active' : ''}`}
              >
                <button
                  type="button"
                  className={`nav-config-trigger ${isConfigSubmodulo(submodulo) ? 'nav-config-trigger--active' : ''}`}
                  aria-current={isConfigSubmodulo(submodulo) ? 'page' : undefined}
                  aria-label={isWide ? 'Configuración del Sistema' : undefined}
                  title="Configuración del Sistema"
                  onClick={handleSelectConfig}
                >
                  <span className="nav-config-icon" aria-hidden="true">
                    <NavIcon icon="settings" />
                  </span>
                  <span className="nav-config-copy">
                    <span className="nav-dropdown-title-row">
                      <span className="nav-dropdown-title">Configuración</span>
                      {isConfigSubmodulo(submodulo) ? (
                        <span className="nav-item-badge nav-item-badge--current">Actual</span>
                      ) : (
                        <span className="nav-item-badge nav-item-badge--ready">Sistema</span>
                      )}
                    </span>
                    <span className="nav-dropdown-desc">
                      Datos de la empresa y Manual del Flujo
                    </span>
                  </span>
                </button>
              </li>
            </ul>
          </nav>

          <div className="health-badge" aria-live="polite" title={healthLabel}>
            <span className={`status-dot ${healthTone}`}>
              <span className="status-label-full">{healthLabel}</span>
              <span className="status-label-compact">{healthCompactLabel}</span>
            </span>
          </div>
        </div>
      </header>

      {/* Sub-barra contextual (B2): 1 clic entre las pantallas del área activa */}
      {activeArea ? (
        <nav className="subbar" aria-label={`Pantallas de ${activeArea.label}`}>
          <div className="subbar-inner">
            <div className="subbar-tabs">
              {activeArea.items.map((item) => {
                const isActivePage = item.submodulo === submodulo;
                const isPending = !item.submodulo;

                return (
                  <button
                    key={item.id}
                    type="button"
                    className={`subbar-tab ${isActivePage ? 'subbar-tab--active' : ''} ${isPending ? 'subbar-tab--pending' : ''}`}
                    aria-current={isActivePage ? 'page' : undefined}
                    disabled={isPending}
                    title={
                      isPending && item.pendingBadge
                        ? `Próximamente (${item.pendingBadge} · Fase 1)`
                        : undefined
                    }
                    onClick={() => handleSelectItem(item)}
                  >
                    <span>{item.label}</span>
                    {item.pendingBadge ? (
                      <span className="subbar-badge">{item.pendingBadge}</span>
                    ) : null}
                  </button>
                );
              })}
            </div>

            <span className="subbar-context" aria-hidden="true">
              {activeArea.heading}
            </span>
          </div>
        </nav>
      ) : (
        <nav className="subbar" aria-label="Pantallas de Configuración">
          <div className="subbar-inner">
            <div className="subbar-tabs">
              <button
                type="button"
                className={`subbar-tab ${submodulo === 'empresa' ? 'subbar-tab--active' : ''}`}
                aria-current={submodulo === 'empresa' ? 'page' : undefined}
                onClick={handleSelectConfig}
              >
                <span>Datos de la Empresa</span>
              </button>
              <button
                type="button"
                className={`subbar-tab ${submodulo === 'manual-flujo' ? 'subbar-tab--active' : ''}`}
                aria-current={submodulo === 'manual-flujo' ? 'page' : undefined}
                onClick={handleSelectManualFlujo}
              >
                <span>Manual del Flujo</span>
              </button>
            </div>
            <span className="subbar-context" aria-hidden="true">
              Configuración del Sistema
            </span>
          </div>
        </nav>
      )}
    </div>
  );
}
