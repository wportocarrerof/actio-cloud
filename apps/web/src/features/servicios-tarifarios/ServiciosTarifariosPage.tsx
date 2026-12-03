import type {
  CreateServicioInput,
  CreateTarifarioServicioInput,
  ProveedorDto,
  ServicioDto,
  TarifarioServicioDto,
  UpdateServicioInput,
  UpdateTarifarioServicioInput,
} from '@actio/shared';
import { servicioUsaCamposFlota } from '@actio/shared';
import { useCallback, useEffect, useMemo, useRef, useState, type KeyboardEvent } from 'react';
import { ConfirmDialog } from '../../components/ConfirmDialog';
import { api, ApiClientError } from '../../lib/api';
import { CatalogoServiciosTab, type EstadoActivoFiltro } from './CatalogoServiciosTab';
import { ServicioFormDialog } from './ServicioFormDialog';
import { TarifarioServicioFormDialog } from './TarifarioServicioFormDialog';
import {
  TarifarioServiciosTab,
  type MonedaFiltro as TarifaMonedaFiltro,
} from './TarifarioServiciosTab';

type TarifariosTab = 'servicios' | 'tarifas';

type DeleteTarget =
  | { kind: 'servicio'; item: ServicioDto }
  | { kind: 'tarifa'; item: TarifarioServicioDto };

interface ServiciosTarifariosPageProps {
  onOpenProveedor?: (idProveedor: string) => void;
}

function readTabFromLocation(): TarifariosTab {
  const raw = new URLSearchParams(window.location.search).get('tab');
  if (raw === 'tarifas' || raw === 'tarifario') return 'tarifas';
  return 'servicios';
}

export function ServiciosTarifariosPage({ onOpenProveedor }: ServiciosTarifariosPageProps) {
  const [activeTab, setActiveTab] = useState<TarifariosTab>(() => readTabFromLocation());

  const [allServicios, setAllServicios] = useState<ServicioDto[]>([]);
  const [allProveedores, setAllProveedores] = useState<ProveedorDto[]>([]);

  const [servicios, setServicios] = useState<ServicioDto[]>([]);
  const [loadingServicios, setLoadingServicios] = useState(true);
  const [srvSearch, setSrvSearch] = useState('');
  const [srvActivoFiltro, setSrvActivoFiltro] = useState<EstadoActivoFiltro>('all');

  const [tarifas, setTarifas] = useState<TarifarioServicioDto[]>([]);
  const [loadingTarifas, setLoadingTarifas] = useState(true);
  const [tarSearch, setTarSearch] = useState('');
  const [tarServicioFiltro, setTarServicioFiltro] = useState('');
  const [tarProveedorFiltro, setTarProveedorFiltro] = useState('');
  const [tarMonedaFiltro, setTarMonedaFiltro] = useState<TarifaMonedaFiltro>('all');
  const [tarActivoFiltro, setTarActivoFiltro] = useState<EstadoActivoFiltro>('all');

  const [pageError, setPageError] = useState<string | null>(null);
  const [toast, setToast] = useState<string | null>(null);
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

  const tabTarifasRef = useRef<HTMLButtonElement>(null);
  const tabServiciosRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    if (!toast) return;
    const timer = window.setTimeout(() => setToast(null), 3500);
    return () => window.clearTimeout(timer);
  }, [toast]);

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
    if (
      event.key !== 'ArrowRight' &&
      event.key !== 'ArrowLeft' &&
      event.key !== 'Home' &&
      event.key !== 'End'
    ) {
      return;
    }
    event.preventDefault();
    const nextTab: TarifariosTab =
      event.key === 'Home'
        ? 'servicios'
        : event.key === 'End'
          ? 'tarifas'
          : activeTab === 'servicios'
            ? 'tarifas'
            : 'servicios';
    switchTab(nextTab);
    const nextBtn = nextTab === 'tarifas' ? tabTarifasRef.current : tabServiciosRef.current;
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

  // Cargar Tarifario Unificado
  useEffect(() => {
    const controller = new AbortController();
    setLoadingTarifas(true);
    const timer = window.setTimeout(() => {
      api
        .listTarifarioServicios(
          {
            q: tarSearch,
            idServicio: tarServicioFiltro || undefined,
            idProveedor: tarProveedorFiltro || undefined,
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
            error instanceof ApiClientError ? error.message : 'No se pudo cargar el tarifario.',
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
  }, [tarSearch, tarServicioFiltro, tarProveedorFiltro, tarMonedaFiltro, tarActivoFiltro, refreshTick]);

  // Cargar Catálogo de Servicios
  useEffect(() => {
    const controller = new AbortController();
    setLoadingServicios(true);
    const timer = window.setTimeout(() => {
      api
        .listServicios(
          {
            q: srvSearch,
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
  }, [srvSearch, srvActivoFiltro, refreshTick]);

  const metrics = useMemo(() => {
    const tarUsd = tarifas.filter((t) => t.moneda === 'USD').length;
    const tarPen = tarifas.filter((t) => t.moneda === 'PEN').length;
    const propias = tarifas.filter((t) => !t.idProveedor).length;
    const terceros = tarifas.filter((t) => Boolean(t.idProveedor)).length;
    const provUnicos = new Set(tarifas.map((t) => t.idProveedor).filter(Boolean)).size;
    const srvFlota = allServicios.filter((s) => servicioUsaCamposFlota(s)).length;
    return {
      totalTarifas: tarifas.length,
      tarUsd,
      tarPen,
      propias,
      terceros,
      provUnicos,
      totalServicios: allServicios.length,
      srvFlota,
      srvGenerales: allServicios.length - srvFlota,
    };
  }, [tarifas, allServicios]);

  const handleSaveServicio = async (data: CreateServicioInput | UpdateServicioInput) => {
    if (servicioDialog.item) {
      await api.updateServicio(servicioDialog.item.idServicio, data as UpdateServicioInput);
      setToast('Servicio actualizado.');
    } else {
      await api.createServicio(data as CreateServicioInput);
      setToast('Servicio creado.');
    }
    setRefreshTick((t) => t + 1);
  };

  const handleToggleServicioActivo = async (srv: ServicioDto) => {
    try {
      await api.updateServicio(srv.idServicio, { activo: !srv.activo });
      setRefreshTick((t) => t + 1);
      setToast(srv.activo ? 'Servicio desactivado.' : 'Servicio activado.');
    } catch (error) {
      setPageError(
        error instanceof ApiClientError ? error.message : 'No se pudo actualizar el servicio.',
      );
    }
  };

  const handleSaveTarifa = async (
    data: CreateTarifarioServicioInput | UpdateTarifarioServicioInput,
  ) => {
    if (tarifaDialog.item) {
      await api.updateTarifarioServicio(
        tarifaDialog.item.idTarifaServicio,
        data as UpdateTarifarioServicioInput,
      );
      setToast('Tarifa actualizada.');
    } else {
      await api.createTarifarioServicio(data as CreateTarifarioServicioInput);
      setToast('Tarifa registrada.');
    }
    setRefreshTick((t) => t + 1);
  };

  const handleToggleTarifaActivo = async (tar: TarifarioServicioDto) => {
    try {
      await api.updateTarifarioServicio(tar.idTarifaServicio, { activo: !tar.activo });
      setRefreshTick((t) => t + 1);
      setToast(tar.activo ? 'Tarifa desactivada.' : 'Tarifa activada.');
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
        setToast('Servicio eliminado.');
      } else {
        await api.deleteTarifarioServicio(deleteTarget.item.idTarifaServicio);
        setToast('Tarifa eliminada.');
      }
      setDeleteTarget(null);
      setRefreshTick((t) => t + 1);
    } catch (error) {
      setDeleteError(
        error instanceof ApiClientError ? error.message : 'No se pudo completar la eliminación.',
      );
    } finally {
      setDeleteBusy(false);
    }
  };

  const deleteDialogContent = useMemo(() => {
    if (!deleteTarget) return { title: '', message: '' };
    if (deleteTarget.kind === 'servicio') {
      return {
        title: 'Eliminar servicio',
        message: `¿Confirma eliminar el servicio "${deleteTarget.item.nombreServicio}"?`,
      };
    }
    return {
      title: 'Eliminar tarifa',
      message: `¿Confirma eliminar la tarifa "${deleteTarget.item.descripcion}"?`,
    };
  }, [deleteTarget]);

  return (
    <div className="page-stack">
      <div className="page-intro">
        <div>
          <h1>Servicios y Tarifas</h1>
          <p>
            Administra tus tarifas por servicio y proveedor (costo y precio de venta) para cotizar
            rápido.
          </p>
        </div>

        <div className="page-intro-actions">
          {activeTab === 'tarifas' ? (
            <button
              type="button"
              className="btn btn--primary"
              onClick={() =>
                setTarifaDialog({
                  open: true,
                  item: null,
                  defaultServicioId: tarServicioFiltro || undefined,
                })
              }
            >
              + Nueva tarifa
            </button>
          ) : (
            <button
              type="button"
              className="btn btn--primary"
              onClick={() => setServicioDialog({ open: true, item: null })}
            >
              + Nuevo servicio
            </button>
          )}
        </div>
      </div>

      {pageError ? (
        <div className="alert alert--error" role="alert">
          {pageError}
        </div>
      ) : null}

      {toast ? (
        <div className="alert alert--success" role="status" aria-live="polite">
          {toast}
        </div>
      ) : null}

      <section className="kpi-grid" aria-label="Resumen de servicios y tarifas">
        <article className="kpi-card">
          <span className="kpi-label">Tarifas en vista</span>
          <strong className="kpi-value">{metrics.totalTarifas}</strong>
          <span className="kpi-meta">
            {metrics.tarUsd} USD · {metrics.tarPen} PEN
          </span>
        </article>
        <article className="kpi-card">
          <span className="kpi-label">Origen de tarifas</span>
          <strong className="kpi-value">
            {metrics.propias} / {metrics.terceros}
          </strong>
          <span className="kpi-meta">
            ACTIO Propio / Terceros ({metrics.provUnicos}{' '}
            {metrics.provUnicos === 1 ? 'proveedor' : 'proveedores'})
          </span>
        </article>
        <article className="kpi-card">
          <span className="kpi-label">Servicios base</span>
          <strong className="kpi-value">{metrics.totalServicios}</strong>
          <span className="kpi-meta">
            {metrics.srvFlota} de vehículo · {metrics.srvGenerales} generales
          </span>
        </article>
      </section>

      <section className="panel" aria-label="Gestión de tarifario y servicios">
        <div className="tabs">
          <div
            role="tablist"
            aria-label="Secciones de Servicios y Tarifas"
            className="tablist"
            onKeyDown={handleTabKeyDown}
          >
            <button
              ref={tabServiciosRef}
              type="button"
              role="tab"
              id="tab-servicios"
              aria-selected={activeTab === 'servicios'}
              tabIndex={activeTab === 'servicios' ? 0 : -1}
              className="tab-btn"
              onClick={() => switchTab('servicios')}
            >
              Servicios ({allServicios.length})
            </button>
            <button
              ref={tabTarifasRef}
              type="button"
              role="tab"
              id="tab-tarifas"
              aria-selected={activeTab === 'tarifas'}
              tabIndex={activeTab === 'tarifas' ? 0 : -1}
              className="tab-btn"
              onClick={() => switchTab('tarifas')}
            >
              Tarifario ({tarifas.length})
            </button>
          </div>

          <div role="tabpanel" aria-labelledby="tab-servicios" hidden={activeTab !== 'servicios'}>
            <CatalogoServiciosTab
              servicios={servicios}
              loading={loadingServicios}
              search={srvSearch}
              activoFiltro={srvActivoFiltro}
              onSearchChange={setSrvSearch}
              onActivoFiltroChange={setSrvActivoFiltro}
              onEdit={(item) => setServicioDialog({ open: true, item })}
              onToggleActivo={(item) => void handleToggleServicioActivo(item)}
              onDelete={(item) => {
                setDeleteError(null);
                setDeleteTarget({ kind: 'servicio', item });
              }}
              onAddTarifaForServicio={(srv) =>
                setTarifaDialog({ open: true, item: null, defaultServicioId: srv.idServicio })
              }
              onViewTarifasForServicio={(srv) => {
                setTarServicioFiltro(srv.idServicio);
                switchTab('tarifas');
              }}
            />
          </div>

          <div role="tabpanel" aria-labelledby="tab-tarifas" hidden={activeTab !== 'tarifas'}>
            <TarifarioServiciosTab
              tarifas={tarifas}
              servicios={allServicios}
              proveedores={allProveedores}
              loading={loadingTarifas}
              search={tarSearch}
              servicioFiltro={tarServicioFiltro}
              proveedorFiltro={tarProveedorFiltro}
              monedaFiltro={tarMonedaFiltro}
              activoFiltro={tarActivoFiltro}
              onSearchChange={setTarSearch}
              onServicioFiltroChange={setTarServicioFiltro}
              onProveedorFiltroChange={setTarProveedorFiltro}
              onMonedaFiltroChange={setTarMonedaFiltro}
              onActivoFiltroChange={setTarActivoFiltro}
              onEdit={(item) => setTarifaDialog({ open: true, item })}
              onToggleActivo={(item) => void handleToggleTarifaActivo(item)}
              onDelete={(item) => {
                setDeleteError(null);
                setDeleteTarget({ kind: 'tarifa', item });
              }}
              onOpenProveedor={onOpenProveedor}
            />
          </div>
        </div>
      </section>

      <ServicioFormDialog
        open={servicioDialog.open}
        servicio={servicioDialog.item}
        onClose={() => setServicioDialog({ open: false, item: null })}
        onSubmit={handleSaveServicio}
      />

      <TarifarioServicioFormDialog
        open={tarifaDialog.open}
        servicios={allServicios}
        proveedores={allProveedores}
        tarifa={tarifaDialog.item}
        defaultServicioId={tarifaDialog.defaultServicioId}
        onClose={() => setTarifaDialog({ open: false, item: null })}
        onSubmit={handleSaveTarifa}
      />

      <ConfirmDialog
        open={deleteTarget !== null}
        title={deleteDialogContent.title}
        message={deleteDialogContent.message}
        busy={deleteBusy}
        errorMessage={deleteError}
        onCancel={() => {
          setDeleteTarget(null);
          setDeleteError(null);
        }}
        onConfirm={() => void handleConfirmDelete()}
      />
    </div>
  );
}
