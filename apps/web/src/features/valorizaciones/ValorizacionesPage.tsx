import type {
  CambiarEstadoValorizacionInput,
  ClienteDto,
  CotizacionDto,
  CreateValorizacionInput,
  CreateValorizacionItemInput,
  EstadoValorizacion,
  TarifarioServicioDto,
  UnidadDto,
  UpdateValorizacionInput,
  UpdateValorizacionItemInput,
  ValorizacionDetalleDto,
  ValorizacionDto,
  ValorizacionItemDto,
} from '@actio/shared';
import { useCallback, useEffect, useState } from 'react';
import { ConfirmDialog } from '../../components/ConfirmDialog';
import { ApiClientError, api } from '../../lib/api';
import { ValorizacionDetailView } from './ValorizacionDetailView';
import { ValorizacionEstadoDialog } from './ValorizacionEstadoDialog';
import { ValorizacionFormDialog, type ValorizacionEditSection } from './ValorizacionFormDialog';
import { ValorizacionImportExcelDialog } from './ValorizacionImportExcelDialog';
import { ValorizacionItemFormDialog } from './ValorizacionItemFormDialog';
import {
  ValorizacionesListView,
  type EstadoValorizacionFiltro,
  type MonedaValorizacionFiltro,
  type TipoValorizacionFiltro,
} from './ValorizacionesListView';

interface ValorizacionesPageProps {
  onOpenCliente?: (idCliente: string) => void;
  onOpenCotizacion?: (idCotizacion: string) => void;
}

function readValorizacionParamFromUrl(): string | null {
  const params = new URLSearchParams(window.location.search);
  return params.get('valorizacion');
}

function readDesdeCotizacionParamFromUrl(): string | null {
  const params = new URLSearchParams(window.location.search);
  return params.get('desdeCotizacion');
}

export function ValorizacionesPage({
  onOpenCliente,
  onOpenCotizacion,
}: ValorizacionesPageProps) {
  const [valorizaciones, setValorizaciones] = useState<ValorizacionDto[]>([]);
  const [loadingList, setLoadingList] = useState(true);

  const [clientes, setClientes] = useState<ClienteDto[]>([]);
  const [cotizaciones, setCotizaciones] = useState<CotizacionDto[]>([]);
  const [unidades, setUnidades] = useState<UnidadDto[]>([]);
  const [tarifas, setTarifas] = useState<TarifarioServicioDto[]>([]);

  const [search, setSearch] = useState('');
  const [debouncedSearch, setDebouncedSearch] = useState('');
  const [estadoFiltro, setEstadoFiltro] = useState<EstadoValorizacionFiltro>('all');
  const [tipoFiltro, setTipoFiltro] = useState<TipoValorizacionFiltro>('all');
  const [monedaFiltro, setMonedaFiltro] = useState<MonedaValorizacionFiltro>('all');

  const [selectedId, setSelectedId] = useState<string | null>(() => readValorizacionParamFromUrl());
  const [selectedDetalle, setSelectedDetalle] = useState<ValorizacionDetalleDto | null>(null);
  const [loadingDetalle, setLoadingDetalle] = useState(false);

  const [banner, setBanner] = useState<{ kind: 'success' | 'error'; text: string } | null>(null);

  // Modales
  const [formOpen, setFormOpen] = useState(false);
  const [editingVal, setEditingVal] = useState<ValorizacionDto | null>(null);
  const [editSection, setEditSection] = useState<ValorizacionEditSection>('all');
  const [prefillCotizacionId, setPrefillCotizacionId] = useState<string | null>(null);

  const [itemFormOpen, setItemFormOpen] = useState(false);
  const [importExcelOpen, setImportExcelOpen] = useState(false);
  const [editingItem, setEditingItem] = useState<ValorizacionItemDto | null>(null);

  const [estadoDialogTarget, setEstadoDialogTarget] = useState<EstadoValorizacion | null>(null);

  const [deletingVal, setDeletingVal] = useState<ValorizacionDto | null>(null);
  const [deletingItem, setDeletingItem] = useState<ValorizacionItemDto | null>(null);
  const [busyAction, setBusyAction] = useState(false);

  // Debounce búsqueda
  useEffect(() => {
    const timer = window.setTimeout(() => setDebouncedSearch(search), 250);
    return () => window.clearTimeout(timer);
  }, [search]);

  // Cargar catálogos auxiliares (clientes, cotizaciones, flota, tarifas)
  useEffect(() => {
    const controller = new AbortController();
    Promise.all([
      api.listClientes({ activo: 'all' }, controller.signal),
      api.listCotizaciones({}, controller.signal),
      api.listUnidades({ activo: 'all' }, controller.signal),
      api.listTarifarioServicios({ activo: 'true' }, controller.signal),
    ])
      .then(([cls, cots, unis, tars]) => {
        setClientes(cls);
        setCotizaciones(cots);
        setUnidades(unis);
        setTarifas(tars);
      })
      .catch((err: unknown) => {
        if (err instanceof DOMException && err.name === 'AbortError') return;
      });

    return () => controller.abort();
  }, []);

  // Si llegamos desde Cotizaciones con ?desdeCotizacion=<id>, abrir el modal prellenado
  useEffect(() => {
    const desdeCot = readDesdeCotizacionParamFromUrl();
    if (!desdeCot) return;
    setPrefillCotizacionId(desdeCot);
    setEditingVal(null);
    setEditSection('all');
    setFormOpen(true);

    const url = new URL(window.location.href);
    url.searchParams.delete('desdeCotizacion');
    window.history.replaceState(null, '', url.toString());
  }, []);

  // Sincronizar popstate
  useEffect(() => {
    const onPopState = () => {
      setSelectedId(readValorizacionParamFromUrl());
    };
    window.addEventListener('popstate', onPopState);
    return () => window.removeEventListener('popstate', onPopState);
  }, []);

  const syncUrlWithSelected = useCallback((id: string | null) => {
    const url = new URL(window.location.href);
    url.searchParams.set('modulo', 'valorizaciones');
    if (id) {
      url.searchParams.set('valorizacion', id);
    } else {
      url.searchParams.delete('valorizacion');
    }
    window.history.pushState(null, '', `${url.pathname}?${url.searchParams.toString()}`);
  }, []);

  const loadList = useCallback(
    async (signal?: AbortSignal) => {
      setLoadingList(true);
      try {
        const data = await api.listValorizaciones(
          {
            q: debouncedSearch,
            estado: estadoFiltro,
            tipoValorizacion: tipoFiltro,
            moneda: monedaFiltro,
          },
          signal,
        );
        setValorizaciones(data);
      } catch (err: unknown) {
        if (err instanceof DOMException && err.name === 'AbortError') return;
        setBanner({
          kind: 'error',
          text:
            err instanceof ApiClientError
              ? err.message
              : 'No se pudo cargar el listado de valorizaciones.',
        });
      } finally {
        if (!signal?.aborted) {
          setLoadingList(false);
        }
      }
    },
    [debouncedSearch, estadoFiltro, tipoFiltro, monedaFiltro],
  );

  useEffect(() => {
    const controller = new AbortController();
    void loadList(controller.signal);
    return () => controller.abort();
  }, [loadList]);

  const loadDetalle = useCallback(async (id: string, signal?: AbortSignal) => {
    setLoadingDetalle(true);
    try {
      const detail = await api.getValorizacionDetalle(id, signal);
      setSelectedDetalle(detail);
    } catch (err: unknown) {
      if (err instanceof DOMException && err.name === 'AbortError') return;
      setBanner({
        kind: 'error',
        text:
          err instanceof ApiClientError
            ? err.message
            : 'No se pudo cargar el detalle de la valorización.',
      });
      setSelectedId(null);
      setSelectedDetalle(null);
    } finally {
      if (!signal?.aborted) {
        setLoadingDetalle(false);
      }
    }
  }, []);

  useEffect(() => {
    if (!selectedId) {
      setSelectedDetalle(null);
      return;
    }
    const controller = new AbortController();
    void loadDetalle(selectedId, controller.signal);
    return () => controller.abort();
  }, [selectedId, loadDetalle]);

  const openDetail = (id: string) => {
    setBanner(null);
    setSelectedId(id);
    syncUrlWithSelected(id);
  };

  const backToList = () => {
    setBanner(null);
    setSelectedId(null);
    setSelectedDetalle(null);
    syncUrlWithSelected(null);
    void loadList();
  };

  const handleCreateOrUpdate = async (
    data: CreateValorizacionInput | UpdateValorizacionInput,
    isEdit: boolean,
  ) => {
    if (!isEdit) {
      const created = await api.createValorizacion(data as CreateValorizacionInput);
      setBanner({
        kind: 'success',
        text: `Valorización ${created.codigoValorizacion} creada${
          created.items.length > 0 ? ` con ${created.items.length} ítem(s) precargados` : ''
        }.`,
      });
      setSelectedDetalle(created);
      setSelectedId(created.idValorizacion);
      syncUrlWithSelected(created.idValorizacion);
      void loadList();
    } else if (editingVal) {
      const updated = await api.updateValorizacion(
        editingVal.idValorizacion,
        data as UpdateValorizacionInput,
      );
      setBanner({
        kind: 'success',
        text: `Valorización ${updated.codigoValorizacion} actualizada.`,
      });
      if (selectedId === updated.idValorizacion) {
        setSelectedDetalle(updated);
      }
      void loadList();
    }
  };

  const handleSaveItem = async (
    data: CreateValorizacionItemInput | UpdateValorizacionItemInput,
    isEdit: boolean,
  ) => {
    if (!selectedDetalle) return;
    const updated = isEdit && editingItem
      ? await api.updateValorizacionItem(
          editingItem.idValorizacionItem,
          data as UpdateValorizacionItemInput,
        )
      : await api.createValorizacionItem(
          selectedDetalle.idValorizacion,
          data as CreateValorizacionItemInput,
        );
    setSelectedDetalle(updated);
    setBanner({
      kind: 'success',
      text: isEdit ? 'Ítem actualizado y totales recalculados.' : 'Ítem agregado a la valorización.',
    });
    void loadList();
  };

  const handleConfirmDeleteItem = async () => {
    if (!deletingItem) return;
    setBusyAction(true);
    try {
      const updated = await api.deleteValorizacionItem(deletingItem.idValorizacionItem);
      setSelectedDetalle(updated);
      setDeletingItem(null);
      setBanner({ kind: 'success', text: 'Ítem eliminado y totales recalculados.' });
      void loadList();
    } catch (err: unknown) {
      setBanner({
        kind: 'error',
        text: err instanceof ApiClientError ? err.message : 'No se pudo eliminar el ítem.',
      });
    } finally {
      setBusyAction(false);
    }
  };

  const handleConfirmEstado = async (input: CambiarEstadoValorizacionInput) => {
    if (!selectedDetalle) return;
    const updated = await api.cambiarEstadoValorizacion(selectedDetalle.idValorizacion, input);
    setSelectedDetalle(updated);
    setBanner({
      kind: 'success',
      text: `Estado de ${updated.codigoValorizacion} actualizado.`,
    });
    void loadList();
  };

  const handleDuplicate = async (val: ValorizacionDto) => {
    setBusyAction(true);
    setBanner(null);
    try {
      const dup = await api.duplicarValorizacion(val.idValorizacion);
      setBanner({
        kind: 'success',
        text: `Se creó la copia en borrador ${dup.codigoValorizacion}.`,
      });
      setSelectedDetalle(dup);
      setSelectedId(dup.idValorizacion);
      syncUrlWithSelected(dup.idValorizacion);
      void loadList();
    } catch (err: unknown) {
      setBanner({
        kind: 'error',
        text: err instanceof ApiClientError ? err.message : 'No se pudo duplicar la valorización.',
      });
    } finally {
      setBusyAction(false);
    }
  };

  const handleConfirmDeleteVal = async () => {
    if (!deletingVal) return;
    setBusyAction(true);
    try {
      await api.deleteValorizacion(deletingVal.idValorizacion);
      const removedCode = deletingVal.codigoValorizacion;
      const wasSelected = selectedId === deletingVal.idValorizacion;
      setDeletingVal(null);
      if (wasSelected) {
        setSelectedId(null);
        setSelectedDetalle(null);
        syncUrlWithSelected(null);
      }
      setBanner({ kind: 'success', text: `Valorización ${removedCode} eliminada.` });
      void loadList();
    } catch (err: unknown) {
      setBanner({
        kind: 'error',
        text: err instanceof ApiClientError ? err.message : 'No se pudo eliminar la valorización.',
      });
    } finally {
      setBusyAction(false);
    }
  };

  return (
    <>
      {banner ? (
        <div
          className={`alert ${banner.kind === 'success' ? 'alert--success' : 'alert--error'} no-print`}
          role={banner.kind === 'error' ? 'alert' : 'status'}
          style={{ marginBottom: '1rem' }}
        >
          <span>{banner.text}</span>
          <button
            type="button"
            className="btn btn--ghost btn--xs"
            style={{ marginLeft: 'auto' }}
            onClick={() => setBanner(null)}
          >
            Cerrar
          </button>
        </div>
      ) : null}

      {selectedId && selectedDetalle ? (
        <ValorizacionDetailView
          valorizacion={selectedDetalle}
          loading={loadingDetalle || busyAction}
          onBack={backToList}
          onEditCabecera={() => {
            setEditingVal(selectedDetalle);
            setEditSection('cabecera');
            setPrefillCotizacionId(null);
            setFormOpen(true);
          }}
          onEditCondiciones={() => {
            setEditingVal(selectedDetalle);
            setEditSection('condiciones');
            setPrefillCotizacionId(null);
            setFormOpen(true);
          }}
          onEditSeguimiento={() => {
            setEditingVal(selectedDetalle);
            setEditSection('seguimiento');
            setPrefillCotizacionId(null);
            setFormOpen(true);
          }}
          onDeleteValorizacion={() => setDeletingVal(selectedDetalle)}
          onDuplicateValorizacion={() => void handleDuplicate(selectedDetalle)}
          onRequestEstadoChange={(nextEstado) => setEstadoDialogTarget(nextEstado)}
          onCreateItem={() => {
            setEditingItem(null);
            setItemFormOpen(true);
          }}
          onImportExcel={() => setImportExcelOpen(true)}
          onEditItem={(item) => {
            setEditingItem(item);
            setItemFormOpen(true);
          }}
          onDeleteItem={(item) => setDeletingItem(item)}
          onOpenCliente={onOpenCliente}
          onOpenCotizacion={onOpenCotizacion}
        />
      ) : (
        <ValorizacionesListView
          valorizaciones={valorizaciones}
          loading={loadingList || busyAction}
          search={search}
          estadoFiltro={estadoFiltro}
          tipoFiltro={tipoFiltro}
          monedaFiltro={monedaFiltro}
          onSearchChange={setSearch}
          onEstadoFiltroChange={setEstadoFiltro}
          onTipoFiltroChange={setTipoFiltro}
          onMonedaFiltroChange={setMonedaFiltro}
          onCreateValorizacion={() => {
            setEditingVal(null);
            setEditSection('all');
            setPrefillCotizacionId(null);
            setFormOpen(true);
          }}
          onSelectValorizacion={(val) => openDetail(val.idValorizacion)}
          onEditValorizacion={(val) => {
            setEditingVal(val);
            setEditSection(val.estado === 'BORR' || val.estado === 'OBS' ? 'cabecera' : 'seguimiento');
            setPrefillCotizacionId(null);
            setFormOpen(true);
          }}
          onDuplicateValorizacion={(val) => void handleDuplicate(val)}
          onDeleteValorizacion={(val) => setDeletingVal(val)}
        />
      )}

      <ValorizacionFormDialog
        open={formOpen}
        valorizacion={editingVal}
        section={editSection}
        initialCotizacionId={prefillCotizacionId}
        clientes={clientes}
        cotizaciones={cotizaciones}
        onClose={() => {
          setFormOpen(false);
          setEditingVal(null);
          setPrefillCotizacionId(null);
        }}
        onSubmit={handleCreateOrUpdate}
      />

      {selectedDetalle ? (
        <>
          <ValorizacionItemFormDialog
            open={itemFormOpen}
            item={editingItem}
            moneda={selectedDetalle.moneda}
            tipoValorizacion={selectedDetalle.tipoValorizacion}
            periodoInicio={selectedDetalle.periodoInicio}
            periodoFin={selectedDetalle.periodoFin}
            unidades={unidades}
            tarifas={tarifas}
            onClose={() => {
              setItemFormOpen(false);
              setEditingItem(null);
            }}
            onSubmit={handleSaveItem}
          />

          <ValorizacionImportExcelDialog
            open={importExcelOpen}
            idValorizacion={selectedDetalle.idValorizacion}
            codigoValorizacion={selectedDetalle.codigoValorizacion}
            moneda={selectedDetalle.moneda}
            unidades={unidades}
            onClose={() => setImportExcelOpen(false)}
            onImported={(result) => {
              setSelectedDetalle(result.valorizacion);
              setBanner({
                kind: 'success',
                text: `Se importaron ${result.itemsImportados} ${
                  result.itemsImportados === 1 ? 'ítem' : 'ítems'
                } desde Excel y se recalcularon los totales.`,
              });
              void loadList();
            }}
          />

          <ValorizacionEstadoDialog
            open={Boolean(estadoDialogTarget)}
            valorizacion={selectedDetalle}
            targetEstado={estadoDialogTarget}
            onClose={() => setEstadoDialogTarget(null)}
            onConfirm={handleConfirmEstado}
          />
        </>
      ) : null}

      <ConfirmDialog
        open={Boolean(deletingVal)}
        title="Eliminar valorización"
        message={
          deletingVal
            ? `¿Seguro que desea eliminar la valorización ${deletingVal.codigoValorizacion} de ${deletingVal.cliente.razonSocial}?`
            : ''
        }
        confirmLabel="Eliminar"
        busy={busyAction}
        onCancel={() => setDeletingVal(null)}
        onConfirm={() => void handleConfirmDeleteVal()}
      />

      <ConfirmDialog
        open={Boolean(deletingItem)}
        title="Quitar ítem"
        message={
          deletingItem
            ? `¿Desea quitar "${deletingItem.descripcion}" de la valorización? Los totales se recalcularán automáticamente.`
            : ''
        }
        confirmLabel="Quitar ítem"
        busy={busyAction}
        onCancel={() => setDeletingItem(null)}
        onConfirm={() => void handleConfirmDeleteItem()}
      />
    </>
  );
}
