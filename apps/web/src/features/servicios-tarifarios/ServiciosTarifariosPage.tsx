import type {
  CreateServicioInput,
  CreateTarifarioCorrectivoInput,
  CreateTarifarioServicioInput,
  ServicioDto,
  TarifarioCorrectivoDto,
  TarifarioServicioDto,
  UpdateServicioInput,
  UpdateTarifarioCorrectivoInput,
  UpdateTarifarioServicioInput,
} from '@actio/shared';
import { useCallback, useEffect, useMemo, useRef, useState, type KeyboardEvent } from 'react';
import { ConfirmDialog } from '../../components/ConfirmDialog';
import { api, ApiClientError } from '../../lib/api';
import {
  CatalogoServiciosTab,
  type CategoriaServicioFiltro,
  type EstadoActivoFiltro,
} from './CatalogoServiciosTab';
import { ServicioFormDialog } from './ServicioFormDialog';
import {
  TarifarioCorrectivosTab,
  type CategoriaCorrectivoFiltro,
  type MonedaFiltro as CorrectivoMonedaFiltro,
} from './TarifarioCorrectivosTab';
import { TarifarioCorrectivoFormDialog } from './TarifarioCorrectivoFormDialog';
import { TarifarioServicioFormDialog } from './TarifarioServicioFormDialog';
import {
  TarifarioServiciosTab,
  type ModalidadOperativaFiltro,
  type ModalidadServicioFiltro,
  type MonedaFiltro as TarifaMonedaFiltro,
} from './TarifarioServiciosTab';

type TarifariosTab = 'catalogo' | 'tarifas' | 'correctivos';

type DeleteTarget =
  | { kind: 'servicio'; item: ServicioDto }
  | { kind: 'tarifa'; item: TarifarioServicioDto }
  | { kind: 'correctivo'; item: TarifarioCorrectivoDto };

function readTabFromLocation(): TarifariosTab {
  const raw = new URLSearchParams(window.location.search).get('tab');
  if (raw === 'tarifas') return 'tarifas';
  if (raw === 'correctivos') return 'correctivos';
  return 'catalogo';
}

export function ServiciosTarifariosPage() {
  const [activeTab, setActiveTab] = useState<TarifariosTab>(() => readTabFromLocation());

  const [servicios, setServicios] = useState<ServicioDto[]>([]);
  const [loadingServicios, setLoadingServicios] = useState(true);
  const [srvSearch, setSrvSearch] = useState('');
  const [srvCatFiltro, setSrvCatFiltro] = useState<CategoriaServicioFiltro>('all');
  const [srvActivoFiltro, setSrvActivoFiltro] = useState<EstadoActivoFiltro>('all');

  const [tarifas, setTarifas] = useState<TarifarioServicioDto[]>([]);
  const [loadingTarifas, setLoadingTarifas] = useState(true);
  const [tarSearch, setTarSearch] = useState('');
  const [tarModServFiltro, setTarModServFiltro] = useState<ModalidadServicioFiltro>('all');
  const [tarModOpFiltro, setTarModOpFiltro] = useState<ModalidadOperativaFiltro>('all');
  const [tarMonedaFiltro, setTarMonedaFiltro] = useState<TarifaMonedaFiltro>('all');
  const [tarActivoFiltro, setTarActivoFiltro] = useState<EstadoActivoFiltro>('all');

  const [correctivos, setCorrectivos] = useState<TarifarioCorrectivoDto[]>([]);
  const [loadingCorrectivos, setLoadingCorrectivos] = useState(true);
  const [corrSearch, setCorrSearch] = useState('');
  const [corrCatFiltro, setCorrCatFiltro] = useState<CategoriaCorrectivoFiltro>('all');
  const [corrMonedaFiltro, setCorrMonedaFiltro] = useState<CorrectivoMonedaFiltro>('all');
  const [corrActivoFiltro, setCorrActivoFiltro] = useState<EstadoActivoFiltro>('all');

  const [pageError, setPageError] = useState<string | null>(null);
  const [refreshTick, setRefreshTick] = useState(0);

  const [servicioDialog, setServicioDialog] = useState<{
    open: boolean;
    item: ServicioDto | null;
  }>({ open: false, item: null });

  const [tarifaDialog, setTarifaDialog] = useState<{
    open: boolean;
    item: TarifarioServicioDto | null;
  }>({ open: false, item: null });

  const [correctivoDialog, setCorrectivoDialog] = useState<{
    open: boolean;
    item: TarifarioCorrectivoDto | null;
  }>({ open: false, item: null });

  const [deleteTarget, setDeleteTarget] = useState<DeleteTarget | null>(null);
  const [deleteBusy, setDeleteBusy] = useState(false);
  const [deleteError, setDeleteError] = useState<string | null>(null);

  const tabCatalogoRef = useRef<HTMLButtonElement>(null);
  const tabTarifasRef = useRef<HTMLButtonElement>(null);
  const tabCorrectivosRef = useRef<HTMLButtonElement>(null);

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
    const order: TarifariosTab[] = ['catalogo', 'tarifas', 'correctivos'];
    const refs: Record<TarifariosTab, HTMLButtonElement | null> = {
      catalogo: tabCatalogoRef.current,
      tarifas: tabTarifasRef.current,
      correctivos: tabCorrectivosRef.current,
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

  // Cargar Catálogo Maestro de Servicios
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

  // Cargar Tarifario de Servicios
  useEffect(() => {
    const controller = new AbortController();
    setLoadingTarifas(true);
    const timer = window.setTimeout(() => {
      api
        .listTarifarioServicios(
          {
            q: tarSearch,
            modalidadServicio: tarModServFiltro,
            modalidadOperativa: tarModOpFiltro,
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
              : 'No se pudo cargar el tarifario de servicios.',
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
  }, [tarSearch, tarModServFiltro, tarModOpFiltro, tarMonedaFiltro, tarActivoFiltro, refreshTick]);

  // Cargar Tarifario de Implementos y Correctivos
  useEffect(() => {
    const controller = new AbortController();
    setLoadingCorrectivos(true);
    const timer = window.setTimeout(() => {
      api
        .listTarifarioCorrectivos(
          {
            q: corrSearch,
            categoria: corrCatFiltro,
            monedaCosto: corrMonedaFiltro,
            activo: corrActivoFiltro,
          },
          controller.signal,
        )
        .then((rows) => {
          setCorrectivos(rows);
          setPageError(null);
        })
        .catch((error: unknown) => {
          if (error instanceof DOMException && error.name === 'AbortError') return;
          setPageError(
            error instanceof ApiClientError
              ? error.message
              : 'No se pudo cargar el tarifario de implementos y correctivos.',
          );
        })
        .finally(() => {
          if (!controller.signal.aborted) setLoadingCorrectivos(false);
        });
    }, 160);

    return () => {
      window.clearTimeout(timer);
      controller.abort();
    };
  }, [corrSearch, corrCatFiltro, corrMonedaFiltro, corrActivoFiltro, refreshTick]);

  const kpis = useMemo(() => {
    const srvActivos = servicios.filter((s) => s.activo).length;
    const srvTercerizables = servicios.filter((s) => s.activo && s.esTercerizable).length;
    const tarVigentes = tarifas.filter((t) => t.activo && t.estadoVigencia === 'VIGENTE').length;
    const tarUsd = tarifas.filter((t) => t.moneda === 'USD').length;
    const tarPen = tarifas.filter((t) => t.moneda === 'PEN').length;
    const corrActivos = correctivos.filter((c) => c.activo).length;
    const corrImplementos = correctivos.filter((c) => c.categoria === 'IMPLEMENTO').length;
    const corrReparaciones = correctivos.filter((c) => c.categoria === 'REPARACION').length;
    return {
      srvTotal: servicios.length,
      srvActivos,
      srvTercerizables,
      tarTotal: tarifas.length,
      tarVigentes,
      tarUsd,
      tarPen,
      corrTotal: correctivos.length,
      corrActivos,
      corrImplementos,
      corrReparaciones,
    };
  }, [servicios, tarifas, correctivos]);

  const reloadAll = () => setRefreshTick((v) => v + 1);

  const handlePrimaryCreate = () => {
    if (activeTab === 'catalogo') {
      setServicioDialog({ open: true, item: null });
    } else if (activeTab === 'tarifas') {
      setTarifaDialog({ open: true, item: null });
    } else {
      setCorrectivoDialog({ open: true, item: null });
    }
  };

  const primaryButtonLabel =
    activeTab === 'catalogo'
      ? '+ Nuevo servicio'
      : activeTab === 'tarifas'
        ? '+ Nueva tarifa'
        : '+ Nuevo ítem correctivo';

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

  const handleSubmitCorrectivo = async (
    data: CreateTarifarioCorrectivoInput | UpdateTarifarioCorrectivoInput,
  ) => {
    if (correctivoDialog.item) {
      await api.updateTarifarioCorrectivo(correctivoDialog.item.idTarifaCorrectivo, data);
    } else {
      await api.createTarifarioCorrectivo(data as CreateTarifarioCorrectivoInput);
    }
    reloadAll();
  };

  const handleToggleCorrectivoActivo = async (item: TarifarioCorrectivoDto) => {
    try {
      await api.updateTarifarioCorrectivo(item.idTarifaCorrectivo, { activo: !item.activo });
      reloadAll();
    } catch (error) {
      setPageError(
        error instanceof ApiClientError ? error.message : 'No se pudo actualizar el ítem.',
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
        await api.deleteTarifarioCorrectivo(deleteTarget.item.idTarifaCorrectivo);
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
            ? `Tiene ${deleteTarget.item.totalProveedores ?? 0} proveedor(es) y ${deleteTarget.item.totalTarifas ?? 0} tarifa(s) vinculadas; si está en uso el sistema bloqueará su eliminación y deberás desactivarlo.`
            : null,
      };
    }
    if (deleteTarget.kind === 'tarifa') {
      return {
        title: 'Eliminar tarifa comercial',
        message: `¿Seguro que deseas eliminar la tarifa ${deleteTarget.item.codigo} (${deleteTarget.item.tipoUnidad} · ${deleteTarget.item.ciudadRuta})?`,
        warning: null,
      };
    }
    return {
      title: 'Eliminar ítem correctivo',
      message: `¿Seguro que deseas eliminar "${deleteTarget.item.descripcion}" (${deleteTarget.item.codigo})?`,
      warning: null,
    };
  }, [deleteTarget]);

  return (
    <div className="page-stack">
      <div className="page-intro">
        <div>
          <h1>Servicios y Tarifarios</h1>
          <p>
            Catálogo maestro de servicios operativos, tarifas comerciales de venta (Regular y Spot)
            y tarifario estandarizado de implementos y correctivos.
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
          <span className="kpi-label">Tarifario Comercial</span>
          <strong className="kpi-value">{kpis.tarVigentes}</strong>
          <span className="kpi-meta">
            vigentes de {kpis.tarTotal} · {kpis.tarUsd} USD / {kpis.tarPen} PEN
          </span>
        </div>
        <div className="kpi-card">
          <span className="kpi-label">Implementos y Correctivos</span>
          <strong className="kpi-value">{kpis.corrActivos}</strong>
          <span className="kpi-meta">
            {kpis.corrImplementos} implementos · {kpis.corrReparaciones} reparaciones
          </span>
        </div>
      </div>

      <section className="panel">
        <div className="tabs">
          <div
            role="tablist"
            aria-label="Secciones de Servicios y Tarifarios"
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
              Tarifario de Servicios ({tarifas.length})
            </button>
            <button
              ref={tabCorrectivosRef}
              type="button"
              role="tab"
              id="tab-st-correctivos"
              aria-selected={activeTab === 'correctivos'}
              tabIndex={activeTab === 'correctivos' ? 0 : -1}
              className="tab-btn"
              onClick={() => switchTab('correctivos')}
            >
              Implementos y Correctivos ({correctivos.length})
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
              loading={loadingTarifas}
              search={tarSearch}
              modalidadFiltro={tarModServFiltro}
              operativaFiltro={tarModOpFiltro}
              monedaFiltro={tarMonedaFiltro}
              activoFiltro={tarActivoFiltro}
              onSearchChange={setTarSearch}
              onModalidadFiltroChange={setTarModServFiltro}
              onOperativaFiltroChange={setTarModOpFiltro}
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
            aria-labelledby="tab-st-correctivos"
            hidden={activeTab !== 'correctivos'}
          >
            <TarifarioCorrectivosTab
              items={correctivos}
              loading={loadingCorrectivos}
              search={corrSearch}
              categoriaFiltro={corrCatFiltro}
              monedaFiltro={corrMonedaFiltro}
              activoFiltro={corrActivoFiltro}
              onSearchChange={setCorrSearch}
              onCategoriaFiltroChange={setCorrCatFiltro}
              onMonedaFiltroChange={setCorrMonedaFiltro}
              onActivoFiltroChange={setCorrActivoFiltro}
              onEdit={(item) => setCorrectivoDialog({ open: true, item })}
              onToggleActivo={handleToggleCorrectivoActivo}
              onDelete={(item) => {
                setDeleteError(null);
                setDeleteTarget({ kind: 'correctivo', item });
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
        servicios={servicios}
        tarifa={tarifaDialog.item}
        onClose={() => setTarifaDialog({ open: false, item: null })}
        onSubmit={handleSubmitTarifa}
      />

      <TarifarioCorrectivoFormDialog
        open={correctivoDialog.open}
        item={correctivoDialog.item}
        onClose={() => setCorrectivoDialog({ open: false, item: null })}
        onSubmit={handleSubmitCorrectivo}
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
