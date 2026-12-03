import type {
  CambiarEstadoCotizacionInput,
  ClienteDto,
  CotizacionDetalleDto,
  CotizacionDto,
  CotizacionItemDto,
  CreateCotizacionInput,
  CreateCotizacionItemInput,
  EstadoCotizacion,
  ProveedorDto,
  ServicioDto,
  TarifarioServicioDto,
  UnidadDto,
  UpdateCotizacionInput,
  UpdateCotizacionItemInput,
} from '@actio/shared';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { ConfirmDialog } from '../../components/ConfirmDialog';
import { ApiClientError, api } from '../../lib/api';
import { CotizacionDetailView } from './CotizacionDetailView';
import { CotizacionEstadoDialog } from './CotizacionEstadoDialog';
import { CotizacionFormDialog, type CotizacionEditSection } from './CotizacionFormDialog';
import { CotizacionItemFormDialog } from './CotizacionItemFormDialog';
import {
  CotizacionesListView,
  type CanalFiltro,
  type EstadoCotizacionFiltro,
  type ModalidadCotizacionFiltro,
  type MonedaCotizacionFiltro,
} from './CotizacionesListView';

interface CotizacionesPageProps {
  onOpenCliente?: (idCliente: string) => void;
  onOpenProveedor?: (idProveedor: string) => void;
  onCreateValorizacionFromCotizacion?: (idCotizacion: string) => void;
}

type DeleteTarget =
  | { kind: 'cotizacion'; item: CotizacionDto }
  | { kind: 'item'; item: CotizacionItemDto };

function readCotizacionIdFromLocation(): string | null {
  const params = new URLSearchParams(window.location.search);
  const id = params.get('cotizacion');
  return id && id.trim() ? id.trim() : null;
}

function writeCotizacionIdToLocation(cotizacionId: string | null, replace = false) {
  const url = new URL(window.location.href);
  url.searchParams.set('modulo', 'cotizaciones');
  if (cotizacionId) {
    url.searchParams.set('cotizacion', cotizacionId);
  } else {
    url.searchParams.delete('cotizacion');
  }
  const nextUrl = `${url.pathname}${url.search}${url.hash}`;
  if (replace) {
    window.history.replaceState(null, '', nextUrl);
  } else {
    window.history.pushState(null, '', nextUrl);
  }
}

export function CotizacionesPage({
  onOpenCliente,
  onOpenProveedor,
  onCreateValorizacionFromCotizacion,
}: CotizacionesPageProps) {
  const initialId = useMemo(() => readCotizacionIdFromLocation(), []);

  const [cotizaciones, setCotizaciones] = useState<CotizacionDto[]>([]);
  const [activeId, setActiveId] = useState<string | null>(initialId);
  const [detalle, setDetalle] = useState<CotizacionDetalleDto | null>(null);

  // Catálogos auxiliares para modales
  const [clientes, setClientes] = useState<ClienteDto[]>([]);
  const [tarifas, setTarifas] = useState<TarifarioServicioDto[]>([]);
  const [servicios, setServicios] = useState<ServicioDto[]>([]);
  const [unidades, setUnidades] = useState<UnidadDto[]>([]);
  const [proveedores, setProveedores] = useState<ProveedorDto[]>([]);

  // Filtros de listado
  const [search, setSearch] = useState('');
  const [estadoFiltro, setEstadoFiltro] = useState<EstadoCotizacionFiltro>('all');
  const [modalidadFiltro, setModalidadFiltro] = useState<ModalidadCotizacionFiltro>('all');
  const [canalFiltro, setCanalFiltro] = useState<CanalFiltro>('all');
  const [monedaFiltro, setMonedaFiltro] = useState<MonedaCotizacionFiltro>('all');

  const [loadingList, setLoadingList] = useState(true);
  const [loadingDetail, setLoadingDetail] = useState(false);
  const [pageError, setPageError] = useState<string | null>(null);
  const [toast, setToast] = useState<string | null>(null);

  // Modales
  const [headerModalOpen, setHeaderModalOpen] = useState(false);
  const [editingHeader, setEditingHeader] = useState<CotizacionDto | null>(null);
  const [editSection, setEditSection] = useState<CotizacionEditSection>('all');

  const [itemModalOpen, setItemModalOpen] = useState(false);
  const [editingItem, setEditingItem] = useState<CotizacionItemDto | null>(null);

  const [estadoDialogTarget, setEstadoDialogTarget] = useState<EstadoCotizacion | null>(null);

  const [deleteTarget, setDeleteTarget] = useState<DeleteTarget | null>(null);
  const [deleteBusy, setDeleteBusy] = useState(false);
  const [deleteError, setDeleteError] = useState<string | null>(null);

  const listDirtyRef = useRef(false);

  const showToast = useCallback((message: string) => {
    setToast(message);
  }, []);

  useEffect(() => {
    if (!toast) return;
    const timer = window.setTimeout(() => setToast(null), 3800);
    return () => window.clearTimeout(timer);
  }, [toast]);

  // Cargar catálogos maestros de referencia al montar
  useEffect(() => {
    const controller = new AbortController();
    Promise.all([
      api.listClientes({ activo: 'true' }, controller.signal),
      api.listTarifarioServicios({ activo: 'true' }, controller.signal),
      api.listServicios({ activo: 'true' }, controller.signal),
      api.listUnidades({ activo: 'true' }, controller.signal),
      api.listProveedores({ activo: 'true' }, controller.signal),
    ])
      .then(([cl, tar, srv, unid, prov]) => {
        setClientes(cl);
        setTarifas(tar);
        setServicios(srv);
        setUnidades(unid);
        setProveedores(prov);
      })
      .catch((error: unknown) => {
        if (error instanceof DOMException && error.name === 'AbortError') return;
      });
    return () => controller.abort();
  }, []);

  const loadCotizaciones = useCallback(
    async (signal?: AbortSignal) => {
      setLoadingList(true);
      setPageError(null);
      try {
        const list = await api.listCotizaciones(
          {
            q: search,
            estado: estadoFiltro,
            modalidadServicio: modalidadFiltro,
            canalOrigen: canalFiltro,
            moneda: monedaFiltro,
          },
          signal,
        );
        setCotizaciones(list);
        listDirtyRef.current = false;
      } catch (error) {
        if (error instanceof DOMException && error.name === 'AbortError') return;
        setPageError(
          error instanceof ApiClientError
            ? error.message
            : 'No se pudo cargar el listado de cotizaciones.',
        );
      } finally {
        if (!signal?.aborted) {
          setLoadingList(false);
        }
      }
    },
    [search, estadoFiltro, modalidadFiltro, canalFiltro, monedaFiltro],
  );

  const loadDetalle = useCallback(async (idCotizacion: string, signal?: AbortSignal) => {
    setLoadingDetail(true);
    setPageError(null);
    try {
      const data = await api.getCotizacionDetalle(idCotizacion, signal);
      setDetalle(data);
    } catch (error) {
      if (error instanceof DOMException && error.name === 'AbortError') return;
      setDetalle(null);
      setPageError(
        error instanceof ApiClientError
          ? error.message
          : 'No se pudo cargar el detalle de la cotización.',
      );
    } finally {
      if (!signal?.aborted) {
        setLoadingDetail(false);
      }
    }
  }, []);

  useEffect(() => {
    const onPopState = () => {
      const nextId = readCotizacionIdFromLocation();
      setActiveId(nextId);
      setPageError(null);
      if (!nextId && listDirtyRef.current) {
        void loadCotizaciones();
      }
    };
    window.addEventListener('popstate', onPopState);
    return () => window.removeEventListener('popstate', onPopState);
  }, [loadCotizaciones]);

  useEffect(() => {
    const controller = new AbortController();
    const timer = window.setTimeout(() => {
      void loadCotizaciones(controller.signal);
    }, 180);
    return () => {
      window.clearTimeout(timer);
      controller.abort();
    };
  }, [loadCotizaciones]);

  useEffect(() => {
    if (!activeId) {
      setDetalle(null);
      return;
    }
    const controller = new AbortController();
    void loadDetalle(activeId, controller.signal);
    return () => controller.abort();
  }, [activeId, loadDetalle]);

  const openDetail = useCallback((idCotizacion: string) => {
    setActiveId(idCotizacion);
    setPageError(null);
    writeCotizacionIdToLocation(idCotizacion, false);
    window.scrollTo({ top: 0, behavior: 'instant' });
  }, []);

  const backToList = useCallback(
    (replace = false) => {
      setActiveId(null);
      setDetalle(null);
      setPageError(null);
      writeCotizacionIdToLocation(null, replace);
      window.scrollTo({ top: 0, behavior: 'instant' });
      if (listDirtyRef.current) {
        void loadCotizaciones();
      }
    },
    [loadCotizaciones],
  );

  // Handlers de cabecera
  const handleSaveHeader = async (
    payload: CreateCotizacionInput | UpdateCotizacionInput,
    isEdit: boolean,
  ) => {
    if (isEdit && editingHeader) {
      const updated = await api.updateCotizacion(
        editingHeader.idCotizacion,
        payload as UpdateCotizacionInput,
      );
      const updatedSection = editSection;
      setHeaderModalOpen(false);
      setEditingHeader(null);
      setEditSection('all');
      listDirtyRef.current = true;
      if (activeId === updated.idCotizacion) {
        setDetalle(updated);
      } else {
        void loadCotizaciones();
      }
      const sectionMsg =
        updatedSection === 'cabecera'
          ? `Cabecera de ${updated.codigoCotizacion} actualizada.`
          : updatedSection === 'condiciones'
            ? `Forma de pago y condiciones de ${updated.codigoCotizacion} actualizadas.`
            : updatedSection === 'interno'
              ? `Control interno de ${updated.codigoCotizacion} actualizado.`
              : `Cotización ${updated.codigoCotizacion} actualizada.`;
      showToast(sectionMsg);
    } else {
      const created = await api.createCotizacion(payload as CreateCotizacionInput);
      setHeaderModalOpen(false);
      setEditingHeader(null);
      listDirtyRef.current = true;
      setDetalle(created);
      openDetail(created.idCotizacion);
      showToast(
        `Cotización ${created.codigoCotizacion} creada. Ahora agregue los ítems del servicio.`,
      );
    }
  };

  const handleDuplicate = async (cotizacion: CotizacionDto) => {
    setPageError(null);
    try {
      const cloned = await api.duplicarCotizacion(cotizacion.idCotizacion);
      listDirtyRef.current = true;
      setDetalle(cloned);
      openDetail(cloned.idCotizacion);
      showToast(`Cotización duplicada como borrador: ${cloned.codigoCotizacion}.`);
    } catch (error) {
      setPageError(
        error instanceof ApiClientError ? error.message : 'No se pudo duplicar la cotización.',
      );
    }
  };

  const handleConfirmEstado = async (input: CambiarEstadoCotizacionInput) => {
    if (!detalle) return;
    const updated = await api.cambiarEstadoCotizacion(detalle.idCotizacion, input);
    setDetalle(updated);
    setEstadoDialogTarget(null);
    listDirtyRef.current = true;
    showToast(`Estado de ${updated.codigoCotizacion} actualizado a ${updated.estado}.`);
  };

  // Handlers de ítems
  const handleSaveItem = async (
    payload: CreateCotizacionItemInput | UpdateCotizacionItemInput,
    isEdit: boolean,
  ) => {
    if (!detalle) return;
    if (isEdit && editingItem) {
      const updated = await api.updateCotizacionItem(
        editingItem.idCotizacionItem,
        payload as UpdateCotizacionItemInput,
      );
      setDetalle(updated);
      setItemModalOpen(false);
      setEditingItem(null);
      listDirtyRef.current = true;
      showToast('Ítem actualizado y totales recalculados.');
    } else {
      const updated = await api.createCotizacionItem(
        detalle.idCotizacion,
        payload as CreateCotizacionItemInput,
      );
      setDetalle(updated);
      setItemModalOpen(false);
      setEditingItem(null);
      listDirtyRef.current = true;
      showToast('Ítem agregado y totales recalculados.');
    }
  };

  // Handler de eliminación
  const handleConfirmDelete = async () => {
    if (!deleteTarget) return;
    setDeleteBusy(true);
    setDeleteError(null);
    try {
      if (deleteTarget.kind === 'cotizacion') {
        await api.deleteCotizacion(deleteTarget.item.idCotizacion);
        const code = deleteTarget.item.codigoCotizacion;
        const wasActive = activeId === deleteTarget.item.idCotizacion;
        setDeleteTarget(null);
        listDirtyRef.current = true;
        if (wasActive) {
          backToList(true);
        } else {
          await loadCotizaciones();
        }
        showToast(`Cotización ${code} eliminada.`);
      } else {
        const updated = await api.deleteCotizacionItem(deleteTarget.item.idCotizacionItem);
        setDetalle(updated);
        setDeleteTarget(null);
        listDirtyRef.current = true;
        showToast('Ítem quitado de la cotización.');
      }
    } catch (error) {
      setDeleteError(
        error instanceof ApiClientError ? error.message : 'No se pudo completar la eliminación.',
      );
    } finally {
      setDeleteBusy(false);
    }
  };

  return (
    <div className="page-stack">
      {toast ? (
        <div className="alert alert--success" role="status" aria-live="polite">
          {toast}
        </div>
      ) : null}

      {pageError ? (
        <div className="alert alert--error" role="alert">
          {pageError}
        </div>
      ) : null}

      {activeId ? (
        detalle ? (
          <CotizacionDetailView
            cotizacion={detalle}
            loading={loadingDetail}
            onBack={() => backToList(false)}
            onEditCabecera={() => {
              setEditingHeader(detalle);
              setEditSection('cabecera');
              setHeaderModalOpen(true);
            }}
            onEditCondiciones={() => {
              setEditingHeader(detalle);
              setEditSection('condiciones');
              setHeaderModalOpen(true);
            }}
            onEditInterno={() => {
              setEditingHeader(detalle);
              setEditSection('interno');
              setHeaderModalOpen(true);
            }}
            onDeleteCotizacion={() => {
              setDeleteError(null);
              setDeleteTarget({ kind: 'cotizacion', item: detalle });
            }}
            onDuplicateCotizacion={() => void handleDuplicate(detalle)}
            onRequestEstadoChange={(nextEstado) => setEstadoDialogTarget(nextEstado)}
            onCreateItem={() => {
              setEditingItem(null);
              setItemModalOpen(true);
            }}
            onEditItem={(item) => {
              setEditingItem(item);
              setItemModalOpen(true);
            }}
            onDeleteItem={(item) => {
              setDeleteError(null);
              setDeleteTarget({ kind: 'item', item });
            }}
            onOpenCliente={onOpenCliente}
            onOpenProveedor={onOpenProveedor}
            onCreateValorizacion={
              onCreateValorizacionFromCotizacion
                ? () => onCreateValorizacionFromCotizacion(detalle.idCotizacion)
                : undefined
            }
          />
        ) : (
          <section className="panel">
            <div className="empty-state">
              {loadingDetail ? (
                <p>Cargando ficha de cotización...</p>
              ) : (
                <>
                  <h2>Cotización no encontrada</h2>
                  <p>La cotización solicitada no existe o fue eliminada.</p>
                  <button
                    type="button"
                    className="btn btn--secondary"
                    onClick={() => backToList(true)}
                  >
                    Volver al directorio
                  </button>
                </>
              )}
            </div>
          </section>
        )
      ) : (
        <CotizacionesListView
          cotizaciones={cotizaciones}
          loading={loadingList}
          search={search}
          estadoFiltro={estadoFiltro}
          modalidadFiltro={modalidadFiltro}
          canalFiltro={canalFiltro}
          monedaFiltro={monedaFiltro}
          onSearchChange={setSearch}
          onEstadoFiltroChange={setEstadoFiltro}
          onModalidadFiltroChange={setModalidadFiltro}
          onCanalFiltroChange={setCanalFiltro}
          onMonedaFiltroChange={setMonedaFiltro}
          onCreateCotizacion={() => {
            setEditingHeader(null);
            setEditSection('all');
            setHeaderModalOpen(true);
          }}
          onSelectCotizacion={(cot) => openDetail(cot.idCotizacion)}
          onEditCotizacion={(cot) => {
            setEditingHeader(cot);
            setEditSection('all');
            setHeaderModalOpen(true);
          }}
          onDuplicateCotizacion={(cot) => void handleDuplicate(cot)}
          onDeleteCotizacion={(cot) => {
            setDeleteError(null);
            setDeleteTarget({ kind: 'cotizacion', item: cot });
          }}
        />
      )}

      <CotizacionFormDialog
        open={headerModalOpen}
        cotizacion={editingHeader}
        section={editSection}
        clientes={clientes}
        onClose={() => {
          setHeaderModalOpen(false);
          setEditingHeader(null);
          setEditSection('all');
        }}
        onSubmit={handleSaveHeader}
      />

      {detalle ? (
        <>
          <CotizacionItemFormDialog
            open={itemModalOpen}
            cotizacion={detalle}
            item={editingItem}
            tarifas={tarifas}
            servicios={servicios}
            unidades={unidades}
            proveedores={proveedores}
            onClose={() => {
              setItemModalOpen(false);
              setEditingItem(null);
            }}
            onSubmit={handleSaveItem}
          />

          <CotizacionEstadoDialog
            open={Boolean(estadoDialogTarget)}
            cotizacion={detalle}
            targetEstado={estadoDialogTarget}
            onClose={() => setEstadoDialogTarget(null)}
            onConfirm={handleConfirmEstado}
          />
        </>
      ) : null}

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        title={
          deleteTarget?.kind === 'cotizacion'
            ? `Eliminar cotización ${deleteTarget.item.codigoCotizacion}`
            : 'Quitar ítem de cotización'
        }
        message={
          deleteTarget?.kind === 'cotizacion'
            ? `¿Confirma la eliminación lógica de la cotización ${deleteTarget.item.codigoCotizacion} (${deleteTarget.item.cliente.razonSocial}) y todos sus ítems?`
            : `¿Confirma quitar el ítem "${deleteTarget?.item.descripcion ?? ''}"? Los totales de la cotización se recalcularán automáticamente.`
        }
        confirmLabel="Eliminar"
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
