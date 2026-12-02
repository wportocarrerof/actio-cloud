import type {
  CreateServicioInput,
  CreateTarifarioServicioInput,
  ServicioDto,
  TarifarioServicioDto,
  UpdateServicioInput,
  UpdateTarifarioServicioInput,
} from '@actio/shared';
import { servicioUsaCamposFlota } from '@actio/shared';
import { useCallback, useEffect, useMemo, useRef, useState, type KeyboardEvent } from 'react';
import { ConfirmDialog } from '../../components/ConfirmDialog';
import { api, ApiClientError } from '../../lib/api';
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

type TarifariosTab = 'catalogo' | 'tarifas';

type DeleteTarget =
  | { kind: 'servicio'; item: ServicioDto }
  | { kind: 'tarifa'; item: TarifarioServicioDto };

function readTabFromLocation(): TarifariosTab {
  const raw = new URLSearchParams(window.location.search).get('tab');
  if (raw === 'tarifas' || raw === 'correctivos') return 'tarifas';
  return 'catalogo';
}

export function ServiciosTarifariosPage() {
  const [activeTab, setActiveTab] = useState<TarifariosTab>(() => readTabFromLocation());

  const [servicios, setServicios] = useState<ServicioDto[]>([]);
  const [allServicios, setAllServicios] = useState<ServicioDto[]>([]);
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

  const [deleteTarget, setDeleteTarget] = useState<DeleteTarget | null>(null);
  const [deleteBusy, setDeleteBusy] = useState(false);
  const [deleteError, setDeleteError] = useState<string | null>(null);

  const tabCatalogoRef = useRef<HTMLButtonElement>(null);
  const tabTarifasRef = useRef<HTMLButtonElement>(null);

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
    const order: TarifariosTab[] = ['catalogo', 'tarifas'];
    const refs: Record<TarifariosTab, HTMLButtonElement | null> = {
      catalogo: tabCatalogoRef.current,
      tarifas: tabTarifasRef.current,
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

  // Cargar lista completa de servicios para selectores y filtros del tarifario
  useEffect(() => {
    const controller = new AbortController();
    api
      .listServicios({ activo: 'all' }, controller.signal)
      .then((rows) => setAllServicios(rows))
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

  const kpis = useMemo(() => {
    const srvActivos = allServicios.filter((s) => s.activo).length;
    const srvTercerizables = allServicios.filter((s) => s.activo && s.esTercerizable).length;
    const tarVigentes = tarifas.filter((t) => t.activo && t.estadoVigencia === 'VIGENTE').length;
    const tarFlota = tarifas.filter((t) => servicioUsaCamposFlota(t.servicio)).length;
    const tarOtros = tarifas.length - tarFlota;
    const tarUsd = tarifas.filter((t) => t.moneda === 'USD').length;
    const tarPen = tarifas.filter((t) => t.moneda === 'PEN').length;
    return {
      srvTotal: allServicios.length,
      srvActivos,
      srvTercerizables,
      tarTotal: tarifas.length,
      tarVigentes,
      tarFlota,
      tarOtros,
      tarUsd,
      tarPen,
    };
  }, [allServicios, tarifas]);

  const reloadAll = () => setRefreshTick((v) => v + 1);

  const handlePrimaryCreate = () => {
    if (activeTab === 'catalogo') {
      setServicioDialog({ open: true, item: null });
    } else {
      setTarifaDialog({
        open: true,
        item: null,
        defaultServicioId: tarServicioFiltro || undefined,
      });
    }
  };

  const primaryButtonLabel =
    activeTab === 'catalogo' ? '+ Nuevo servicio' : '+ Nueva tarifa de venta';

  const handleOpenTarifasDeServicio = (srv: ServicioDto) => {
    setTarCatFiltro('all');
    setTarServicioFiltro(srv.idServicio);
    switchTab('tarifas');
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

  const handleConfirmDelete = async () => {
    if (!deleteTarget) return;
    setDeleteBusy(true);
    setDeleteError(null);
    try {
      if (deleteTarget.kind === 'servicio') {
        await api.deleteServicio(deleteTarget.item.idServicio);
      } else {
        await api.deleteTarifarioServicio(deleteTarget.item.idTarifaServicio);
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
    return {
      title: 'Eliminar tarifa de venta',
      message: `¿Seguro que deseas eliminar la tarifa ${deleteTarget.item.codigo} (${deleteTarget.item.descripcion})?`,
      warning: null,
    };
  }, [deleteTarget]);

  return (
    <div className="page-stack">
      <div className="page-intro">
        <div>
          <h1>Servicios y Tarifario de Venta</h1>
          <p>
            Define primero tus servicios base y luego gestiona en un solo tarifario todos tus
            precios de venta al cliente (flota, traslados, lavado, alimentación, implementos y
            correctivos). Los costos que te cobran tus proveedores se gestionan en Proveedores.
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
          <span className="kpi-label">Tarifario de Venta</span>
          <strong className="kpi-value">{kpis.tarVigentes}</strong>
          <span className="kpi-meta">
            vigentes de {kpis.tarTotal} · {kpis.tarFlota} flota / {kpis.tarOtros} otros servicios
          </span>
        </div>
        <div className="kpi-card">
          <span className="kpi-label">Monedas en Tarifario</span>
          <strong className="kpi-value">
            {kpis.tarUsd} USD · {kpis.tarPen} PEN
          </strong>
          <span className="kpi-meta">Listas de precios separadas por moneda sin mezcla</span>
        </div>
      </div>

      <section className="panel">
        <div className="tabs">
          <div
            role="tablist"
            aria-label="Secciones de Servicios y Tarifario de Venta"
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
