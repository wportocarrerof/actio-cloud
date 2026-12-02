import type {
  CreateProveedorServicioInput,
  CreateServicioInput,
  CreateTarifarioServicioInput,
  ProveedorDto,
  ProveedorServicioListadoDto,
  ServicioDto,
  TarifarioServicioDto,
  UpdateProveedorServicioInput,
  UpdateServicioInput,
  UpdateTarifarioServicioInput,
} from '@actio/shared';
import { servicioUsaCamposFlota } from '@actio/shared';
import { useCallback, useEffect, useMemo, useRef, useState, type KeyboardEvent } from 'react';
import { ConfirmDialog } from '../../components/ConfirmDialog';
import { api, ApiClientError } from '../../lib/api';
import { ProveedorServicioFormDialog } from '../proveedores/ProveedorServicioFormDialog';
import {
  CatalogoServiciosTab,
  type CategoriaServicioFiltro,
  type EstadoActivoFiltro,
} from './CatalogoServiciosTab';
import { ServicioFormDialog } from './ServicioFormDialog';
import { TarifarioServicioFormDialog } from './TarifarioServicioFormDialog';
import {
  TarifarioServiciosTab,
  type MonedaFiltro as TarifaMonedaFiltro,
} from './TarifarioServiciosTab';
import { TarifasProveedoresTab } from './TarifasProveedoresTab';

type TarifariosTab = 'catalogo' | 'tarifas' | 'proveedores';

type DeleteTarget =
  | { kind: 'servicio'; item: ServicioDto }
  | { kind: 'tarifa'; item: TarifarioServicioDto }
  | { kind: 'tarifaProveedor'; item: ProveedorServicioListadoDto };

interface ServiciosTarifariosPageProps {
  onOpenProveedor?: (idProveedor: string) => void;
}

function readTabFromLocation(): TarifariosTab {
  const raw = new URLSearchParams(window.location.search).get('tab');
  if (raw === 'tarifas' || raw === 'correctivos') return 'tarifas';
  if (raw === 'proveedores') return 'proveedores';
  return 'catalogo';
}

export function ServiciosTarifariosPage({ onOpenProveedor }: ServiciosTarifariosPageProps) {
  const [activeTab, setActiveTab] = useState<TarifariosTab>(() => readTabFromLocation());

  const [servicios, setServicios] = useState<ServicioDto[]>([]);
  const [allServicios, setAllServicios] = useState<ServicioDto[]>([]);
  const [allProveedores, setAllProveedores] = useState<ProveedorDto[]>([]);
  const [loadingServicios, setLoadingServicios] = useState(true);
  const [srvSearch, setSrvSearch] = useState('');
  const [srvCatFiltro, setSrvCatFiltro] = useState<CategoriaServicioFiltro>('all');
  const [srvActivoFiltro, setSrvActivoFiltro] = useState<EstadoActivoFiltro>('all');

  const [tarifas, setTarifas] = useState<TarifarioServicioDto[]>([]);
  const [loadingTarifas, setLoadingTarifas] = useState(true);
  const [tarSearch, setTarSearch] = useState('');
  const [tarCatFiltro, setTarCatFiltro] = useState<CategoriaServicioFiltro>('all');
  const [tarServicioFiltro, setTarServicioFiltro] = useState('');
  const [tarMonedaFiltro, setTarMonedaFiltro] = useState<TarifaMonedaFiltro>('all');
  const [tarActivoFiltro, setTarActivoFiltro] = useState<EstadoActivoFiltro>('all');

  const [provTarifas, setProvTarifas] = useState<ProveedorServicioListadoDto[]>([]);
  const [loadingProvTarifas, setLoadingProvTarifas] = useState(true);
  const [provSearch, setProvSearch] = useState('');
  const [provProveedorFiltro, setProvProveedorFiltro] = useState('');
  const [provServicioFiltro, setProvServicioFiltro] = useState('');
  const [provMonedaFiltro, setProvMonedaFiltro] = useState<TarifaMonedaFiltro>('all');
  const [provActivoFiltro, setProvActivoFiltro] = useState<EstadoActivoFiltro>('all');

  const [pageError, setPageError] = useState<string | null>(null);
  const [refreshTick, setRefreshTick] = useState(0);

  const [servicioDialog, setServicioDialog] = useState<{
    open: boolean;
    item: ServicioDto | null;
  }>({ open: false, item: null });

  const [tarifaDialog, setTarifaDialog] = useState<{
    open: boolean;
    item: TarifarioServicioDto | null;
    defaultServicioId?: string;
  }>({ open: false, item: null });

  const [provTarifaDialog, setProvTarifaDialog] = useState<{
    open: boolean;
    item: ProveedorServicioListadoDto | null;
    defaultProveedorId?: string;
    defaultServicioId?: string;
  }>({ open: false, item: null });

  const [deleteTarget, setDeleteTarget] = useState<DeleteTarget | null>(null);
  const [deleteBusy, setDeleteBusy] = useState(false);
  const [deleteError, setDeleteError] = useState<string | null>(null);

  const tabCatalogoRef = useRef<HTMLButtonElement>(null);
  const tabTarifasRef = useRef<HTMLButtonElement>(null);
  const tabProveedoresRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    const onPopState = () => {
      setActiveTab(readTabFromLocation());
    };
    window.addEventListener('popstate', onPopState);
    return () => window.removeEventListener('popstate', onPopState);
  }, []);

  const switchTab = useCallback((next: TarifariosTab) => {
    setActiveTab(next);
    const url = new URL(window.location.href);
    url.searchParams.set('tab', next);
    window.history.replaceState(null, '', `${url.pathname}${url.search}${url.hash}`);
  }, []);

  const handleTabKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    const order: TarifariosTab[] = ['catalogo', 'tarifas', 'proveedores'];
    const refs: Record<TarifariosTab, HTMLButtonElement | null> = {
      catalogo: tabCatalogoRef.current,
      tarifas: tabTarifasRef.current,
      proveedores: tabProveedoresRef.current,
    };
    const currentIdx = order.indexOf(activeTab);
    let nextIdx: number | null = null;

    if (event.key === 'ArrowRight') nextIdx = (currentIdx + 1) % order.length;
    else if (event.key === 'ArrowLeft') nextIdx = (currentIdx - 1 + order.length) % order.length;
    else if (event.key === 'Home') nextIdx = 0;
    else if (event.key === 'End') nextIdx = order.length - 1;

    if (nextIdx === null) return;
    event.preventDefault();
    const nextTab = order[nextIdx];
    if (!nextTab) return;
    switchTab(nextTab);
    const nextBtn = refs[nextTab];
    nextBtn?.focus();
    nextBtn?.scrollIntoView({ block: 'nearest', inline: 'nearest' });
  };

  // Cargar listas base de servicios y proveedores para selectores y filtros
  useEffect(() => {
    const controller = new AbortController();
    Promise.all([
      api.listServicios({ activo: 'all' }, controller.signal),
      api.listProveedores({ activo: 'all' }, controller.signal),
    ])
      .then(([srvRows, provRows]) => {
        setAllServicios(srvRows);
        setAllProveedores(provRows);
      })
      .catch((error: unknown) => {
        if (error instanceof DOMException && error.name === 'AbortError') return;
      });
    return () => controller.abort();
  }, [refreshTick]);

  // Cargar Catálogo Maestro de Servicios (con filtros de la pestaña)
  useEffect(() => {
    const controller = new AbortController();
    setLoadingServicios(true);
    const timer = window.setTimeout(() => {
      api
        .listServicios(
          {
            q: srvSearch,
            categoria: srvCatFiltro,
            activo: srvActivoFiltro,
          },
          controller.signal,
        )
        .then((rows) => {
          setServicios(rows);
          setPageError(null);
        })
        .catch((error: unknown) => {
          if (error instanceof DOMException && error.name === 'AbortError') return;
          setPageError(
            error instanceof ApiClientError
              ? error.message
              : 'No se pudo cargar el catálogo de servicios.',
          );
        })
        .finally(() => {
          if (!controller.signal.aborted) setLoadingServicios(false);
        });
    }, 160);

    return () => {
      window.clearTimeout(timer);
      controller.abort();
    };
  }, [srvSearch, srvCatFiltro, srvActivoFiltro, refreshTick]);

  // Cargar Tarifario Único de Venta
  useEffect(() => {
    const controller = new AbortController();
    setLoadingTarifas(true);
    const timer = window.setTimeout(() => {
      api
        .listTarifarioServicios(
          {
            q: tarSearch,
            categoria: tarCatFiltro,
            idServicio: tarServicioFiltro || undefined,
            moneda: tarMonedaFiltro,
            activo: tarActivoFiltro,
          },
          controller.signal,
        )
        .then((rows) => {
          setTarifas(rows);
          setPageError(null);
        })
        .catch((error: unknown) => {
          if (error instanceof DOMException && error.name === 'AbortError') return;
          setPageError(
            error instanceof ApiClientError
              ? error.message
              : 'No se pudo cargar el tarifario de venta.',
          );
        })
        .finally(() => {
          if (!controller.signal.aborted) setLoadingTarifas(false);
        });
    }, 160);

    return () => {
      window.clearTimeout(timer);
      controller.abort();
    };
  }, [tarSearch, tarCatFiltro, tarServicioFiltro, tarMonedaFiltro, tarActivoFiltro, refreshTick]);

  // Cargar Tarifas de Proveedores (globales)
  useEffect(() => {
    const controller = new AbortController();
    setLoadingProvTarifas(true);
    const timer = window.setTimeout(() => {
      api
        .listAllServiciosProveedores(
          {
            q: provSearch,
            idProveedor: provProveedorFiltro || undefined,
            idServicio: provServicioFiltro || undefined,
            moneda: provMonedaFiltro,
            activo: provActivoFiltro,
          },
          controller.signal,
        )
        .then((rows) => {
          setProvTarifas(rows);
          setPageError(null);
        })
        .catch((error: unknown) => {
          if (error instanceof DOMException && error.name === 'AbortError') return;
          setPageError(
            error instanceof ApiClientError
              ? error.message
              : 'No se pudieron cargar las tarifas de proveedores.',
          );
        })
        .finally(() => {
          if (!controller.signal.aborted) setLoadingProvTarifas(false);
        });
    }, 160);

    return () => {
      window.clearTimeout(timer);
      controller.abort();
    };
  }, [
    provSearch,
    provProveedorFiltro,
    provServicioFiltro,
    provMonedaFiltro,
    provActivoFiltro,
    refreshTick,
  ]);

  const kpis = useMemo(() => {
    const srvActivos = allServicios.filter((s) => s.activo).length;
    const srvTercerizables = allServicios.filter((s) => s.activo && s.esTercerizable).length;
    const tarVigentes = tarifas.filter((t) => t.activo && t.estadoVigencia === 'VIGENTE').length;
    const tarFlota = tarifas.filter((t) => servicioUsaCamposFlota(t.servicio)).length;
    const tarUsd = tarifas.filter((t) => t.moneda === 'USD').length;
    const tarPen = tarifas.filter((t) => t.moneda === 'PEN').length;
    const provTarActivas = provTarifas.filter((t) => t.activo).length;
    const provTarUsd = provTarifas.filter((t) => t.moneda === 'USD').length;
    const provTarPen = provTarifas.filter((t) => t.moneda === 'PEN').length;
    const provUnicos = new Set(provTarifas.map((t) => t.idProveedor)).size;
    return {
      srvTotal: allServicios.length,
      srvActivos,
      srvTercerizables,
      tarTotal: tarifas.length,
      tarVigentes,
      tarFlota,
      tarUsd,
      tarPen,
      provTarTotal: provTarifas.length,
      provTarActivas,
      provTarUsd,
      provTarPen,
      provUnicos,
    };
  }, [allServicios, tarifas, provTarifas]);

  const reloadAll = () => setRefreshTick((v) => v + 1);

  const handlePrimaryCreate = () => {
    if (activeTab === 'catalogo') {
      setServicioDialog({ open: true, item: null });
    } else if (activeTab === 'tarifas') {
      setTarifaDialog({
        open: true,
        item: null,
        defaultServicioId: tarServicioFiltro || undefined,
      });
    } else {
      setProvTarifaDialog({
        open: true,
        item: null,
        defaultProveedorId: provProveedorFiltro || undefined,
        defaultServicioId: provServicioFiltro || undefined,
      });
    }
  };

  const primaryButtonLabel =
    activeTab === 'catalogo'
      ? '+ Nuevo servicio'
      : activeTab === 'tarifas'
        ? '+ Nueva tarifa de venta'
        : '+ Nueva tarifa de proveedor';

  const handleOpenTarifasDeServicio = (srv: ServicioDto) => {
    setTarCatFiltro('all');
    setTarServicioFiltro(srv.idServicio);
    switchTab('tarifas');
  };

  const handleOpenTarifasProveedorDeServicio = (srv: ServicioDto) => {
    setProvProveedorFiltro('');
    setProvServicioFiltro(srv.idServicio);
    switchTab('proveedores');
  };

  const handleCreateTarifaDeServicio = (srv: ServicioDto) => {
    setTarifaDialog({ open: true, item: null, defaultServicioId: srv.idServicio });
  };

  const handleSubmitServicio = async (data: CreateServicioInput | UpdateServicioInput) => {
    if (servicioDialog.item) {
      await api.updateServicio(servicioDialog.item.idServicio, data);
    } else {
      await api.createServicio(data as CreateServicioInput);
    }
    reloadAll();
  };

  const handleToggleServicioActivo = async (srv: ServicioDto) => {
    try {
      await api.updateServicio(srv.idServicio, { activo: !srv.activo });
      reloadAll();
    } catch (error) {
      setPageError(
        error instanceof ApiClientError ? error.message : 'No se pudo actualizar el servicio.',
      );
    }
  };

  const handleSubmitTarifa = async (
    data: CreateTarifarioServicioInput | UpdateTarifarioServicioInput,
  ) => {
    if (tarifaDialog.item) {
      await api.updateTarifarioServicio(tarifaDialog.item.idTarifaServicio, data);
    } else {
      await api.createTarifarioServicio(data as CreateTarifarioServicioInput);
    }
    reloadAll();
  };

  const handleToggleTarifaActivo = async (tarifa: TarifarioServicioDto) => {
    try {
      await api.updateTarifarioServicio(tarifa.idTarifaServicio, { activo: !tarifa.activo });
      reloadAll();
    } catch (error) {
      setPageError(
        error instanceof ApiClientError ? error.message : 'No se pudo actualizar la tarifa.',
      );
    }
  };

  const handleSubmitProvTarifa = async (
    data: CreateProveedorServicioInput | UpdateProveedorServicioInput,
    selectedProveedorId?: string,
  ) => {
    if (provTarifaDialog.item) {
      await api.updateProveedorServicio(
        provTarifaDialog.item.idProveedorServicio,
        data as UpdateProveedorServicioInput,
      );
    } else {
      if (!selectedProveedorId) {
        throw new Error('Debe seleccionar un proveedor.');
      }
      await api.createProveedorServicio(selectedProveedorId, data as CreateProveedorServicioInput);
    }
    reloadAll();
  };

  const handleToggleProvTarifaActivo = async (row: ProveedorServicioListadoDto) => {
    try {
      await api.updateProveedorServicio(row.idProveedorServicio, { activo: !row.activo });
      reloadAll();
    } catch (error) {
      setPageError(
        error instanceof ApiClientError
          ? error.message
          : 'No se pudo actualizar la tarifa del proveedor.',
      );
    }
  };

  const handleConfirmDelete = async () => {
    if (!deleteTarget) return;
    setDeleteBusy(true);
    setDeleteError(null);
    try {
      if (deleteTarget.kind === 'servicio') {
        await api.deleteServicio(deleteTarget.item.idServicio);
      } else if (deleteTarget.kind === 'tarifa') {
        await api.deleteTarifarioServicio(deleteTarget.item.idTarifaServicio);
      } else {
        await api.deleteProveedorServicio(deleteTarget.item.idProveedorServicio);
      }
      setDeleteTarget(null);
      reloadAll();
    } catch (error) {
      setDeleteError(
        error instanceof ApiClientError ? error.message : 'No se pudo eliminar el registro.',
      );
    } finally {
      setDeleteBusy(false);
    }
  };

  const deleteConfirmMeta = useMemo(() => {
    if (!deleteTarget) return null;
    if (deleteTarget.kind === 'servicio') {
      const refs =
        (deleteTarget.item.totalProveedores ?? 0) + (deleteTarget.item.totalTarifas ?? 0);
      return {
        title: 'Eliminar servicio del catálogo',
        message: `¿Seguro que deseas eliminar el servicio "${deleteTarget.item.nombreServicio}" (${deleteTarget.item.codigo})?`,
        warning:
          refs > 0
            ? `Tiene ${deleteTarget.item.totalProveedores ?? 0} tarifa(s) de compra en proveedores y ${deleteTarget.item.totalTarifas ?? 0} tarifa(s) de venta vinculadas; si está en uso el sistema bloqueará su eliminación y deberás desactivarlo.`
            : null,
      };
    }
    if (deleteTarget.kind === 'tarifa') {
      return {
        title: 'Eliminar tarifa de venta',
        message: `¿Seguro que deseas eliminar la tarifa ${deleteTarget.item.codigo} (${deleteTarget.item.descripcion})?`,
        warning: null,
      };
    }
    return {
      title: 'Eliminar tarifa de proveedor',
      message: `¿Seguro que deseas quitar la tarifa "${deleteTarget.item.descripcionTarifa}" de ${deleteTarget.item.proveedor.nomProveedor}?`,
      warning: null,
    };
  }, [deleteTarget]);

  return (
    <div className="page-stack">
      <div className="page-intro">
        <div>
          <h1>Servicios y Tarifas</h1>
          <p>
            Administra en un solo lugar tus servicios base, tus precios de venta al cliente y las
            tarifas de compra que te cobran tus proveedores.
          </p>
        </div>
        <button type="button" className="btn btn--primary" onClick={handlePrimaryCreate}>
          {primaryButtonLabel}
        </button>
      </div>

      {pageError && (
        <div className="alert alert--error" role="alert">
          {pageError}
        </div>
      )}

      <div className="kpi-grid">
        <div className="kpi-card">
          <span className="kpi-label">Catálogo de Servicios</span>
          <strong className="kpi-value">{kpis.srvActivos}</strong>
          <span className="kpi-meta">
            {kpis.srvTotal} registrados · {kpis.srvTercerizables} tercerizables
          </span>
        </div>
        <div className="kpi-card">
          <span className="kpi-label">Tarifario de Venta (ACTIO)</span>
          <strong className="kpi-value">{kpis.tarVigentes}</strong>
          <span className="kpi-meta">
            {kpis.tarUsd} USD · {kpis.tarPen} PEN ({kpis.tarFlota} flota)
          </span>
        </div>
        <div className="kpi-card">
          <span className="kpi-label">Tarifas de Proveedores</span>
          <strong className="kpi-value">{kpis.provTarActivas}</strong>
          <span className="kpi-meta">
            {kpis.provTarUsd} USD · {kpis.provTarPen} PEN ({kpis.provUnicos} proveedores)
          </span>
        </div>
      </div>

      <section className="panel">
        <div className="tabs">
          <div
            role="tablist"
            aria-label="Secciones de Servicios y Tarifas"
            className="tablist"
            onKeyDown={handleTabKeyDown}
          >
            <button
              ref={tabCatalogoRef}
              type="button"
              role="tab"
              id="tab-st-catalogo"
              aria-selected={activeTab === 'catalogo'}
              tabIndex={activeTab === 'catalogo' ? 0 : -1}
              className="tab-btn"
              onClick={() => switchTab('catalogo')}
            >
              Catálogo de Servicios ({servicios.length})
            </button>
            <button
              ref={tabTarifasRef}
              type="button"
              role="tab"
              id="tab-st-tarifas"
              aria-selected={activeTab === 'tarifas'}
              tabIndex={activeTab === 'tarifas' ? 0 : -1}
              className="tab-btn"
              onClick={() => switchTab('tarifas')}
            >
              Tarifario de Venta ({tarifas.length})
            </button>
            <button
              ref={tabProveedoresRef}
              type="button"
              role="tab"
              id="tab-st-proveedores"
              aria-selected={activeTab === 'proveedores'}
              tabIndex={activeTab === 'proveedores' ? 0 : -1}
              className="tab-btn"
              onClick={() => switchTab('proveedores')}
            >
              Tarifas de Proveedores ({provTarifas.length})
            </button>
          </div>

          <div
            role="tabpanel"
            aria-labelledby="tab-st-catalogo"
            hidden={activeTab !== 'catalogo'}
          >
            <CatalogoServiciosTab
              servicios={servicios}
              loading={loadingServicios}
              search={srvSearch}
              categoriaFiltro={srvCatFiltro}
              activoFiltro={srvActivoFiltro}
              onSearchChange={setSrvSearch}
              onCategoriaFiltroChange={setSrvCatFiltro}
              onActivoFiltroChange={setSrvActivoFiltro}
              onViewTarifas={handleOpenTarifasDeServicio}
              onViewTarifasProveedor={handleOpenTarifasProveedorDeServicio}
              onCreateTarifa={handleCreateTarifaDeServicio}
              onEdit={(item) => setServicioDialog({ open: true, item })}
              onToggleActivo={handleToggleServicioActivo}
              onDelete={(item) => {
                setDeleteError(null);
                setDeleteTarget({ kind: 'servicio', item });
              }}
            />
          </div>

          <div
            role="tabpanel"
            aria-labelledby="tab-st-tarifas"
            hidden={activeTab !== 'tarifas'}
          >
            <TarifarioServiciosTab
              tarifas={tarifas}
              servicios={allServicios}
              loading={loadingTarifas}
              search={tarSearch}
              categoriaFiltro={tarCatFiltro}
              servicioFiltro={tarServicioFiltro}
              monedaFiltro={tarMonedaFiltro}
              activoFiltro={tarActivoFiltro}
              onSearchChange={setTarSearch}
              onCategoriaFiltroChange={(val) => {
                setTarCatFiltro(val);
                setTarServicioFiltro('');
              }}
              onServicioFiltroChange={setTarServicioFiltro}
              onMonedaFiltroChange={setTarMonedaFiltro}
              onActivoFiltroChange={setTarActivoFiltro}
              onEdit={(item) => setTarifaDialog({ open: true, item })}
              onToggleActivo={handleToggleTarifaActivo}
              onDelete={(item) => {
                setDeleteError(null);
                setDeleteTarget({ kind: 'tarifa', item });
              }}
            />
          </div>

          <div
            role="tabpanel"
            aria-labelledby="tab-st-proveedores"
            hidden={activeTab !== 'proveedores'}
          >
            <TarifasProveedoresTab
              tarifas={provTarifas}
              proveedores={allProveedores}
              servicios={allServicios}
              loading={loadingProvTarifas}
              search={provSearch}
              proveedorFiltro={provProveedorFiltro}
              servicioFiltro={provServicioFiltro}
              monedaFiltro={provMonedaFiltro}
              activoFiltro={provActivoFiltro}
              onSearchChange={setProvSearch}
              onProveedorFiltroChange={setProvProveedorFiltro}
              onServicioFiltroChange={setProvServicioFiltro}
              onMonedaFiltroChange={setProvMonedaFiltro}
              onActivoFiltroChange={setProvActivoFiltro}
              onOpenProveedor={onOpenProveedor}
              onEdit={(item) => setProvTarifaDialog({ open: true, item })}
              onToggleActivo={handleToggleProvTarifaActivo}
              onDelete={(item) => {
                setDeleteError(null);
                setDeleteTarget({ kind: 'tarifaProveedor', item });
              }}
            />
          </div>
        </div>
      </section>

      <ServicioFormDialog
        open={servicioDialog.open}
        servicio={servicioDialog.item}
        onClose={() => setServicioDialog({ open: false, item: null })}
        onSubmit={handleSubmitServicio}
      />

      <TarifarioServicioFormDialog
        open={tarifaDialog.open}
        servicios={allServicios}
        tarifa={tarifaDialog.item}
        defaultServicioId={tarifaDialog.defaultServicioId}
        onClose={() => setTarifaDialog({ open: false, item: null })}
        onSubmit={handleSubmitTarifa}
      />

      <ProveedorServicioFormDialog
        open={provTarifaDialog.open}
        proveedorNombre={provTarifaDialog.item?.proveedor.nomProveedor}
        proveedores={allProveedores}
        defaultProveedorId={provTarifaDialog.defaultProveedorId}
        defaultServicioId={provTarifaDialog.defaultServicioId}
        catalogoServicios={allServicios}
        proveedorServicio={provTarifaDialog.item}
        onClose={() => setProvTarifaDialog({ open: false, item: null })}
        onSubmit={handleSubmitProvTarifa}
      />

      <ConfirmDialog
        open={deleteTarget !== null}
        title={deleteConfirmMeta?.title ?? 'Confirmar eliminación'}
        message={deleteConfirmMeta?.message ?? ''}
        warningMessage={deleteConfirmMeta?.warning ?? null}
        busy={deleteBusy}
        errorMessage={deleteError}
        onCancel={() => {
          setDeleteError(null);
          setDeleteTarget(null);
        }}
        onConfirm={handleConfirmDelete}
      />
    </div>
  );
}
