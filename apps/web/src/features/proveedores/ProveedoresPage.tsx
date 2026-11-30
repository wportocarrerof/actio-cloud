import type {
  CreateCuentaBancariaInput,
  CreateProveedorInput,
  CreateProveedorServicioInput,
  CuentaBancariaProveedorDto,
  ProveedorDetalleDto,
  ProveedorDto,
  ProveedorServicioDto,
  ServicioDto,
  UpdateCuentaBancariaInput,
  UpdateProveedorInput,
  UpdateProveedorServicioInput,
} from '@actio/shared';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { ConfirmDialog } from '../../components/ConfirmDialog';
import { ApiClientError, api } from '../../lib/api';
import { CuentaBancariaFormDialog } from './CuentaBancariaFormDialog';
import { ProveedorDetailView, type ProveedorTab } from './ProveedorDetailView';
import { ProveedorFormDialog } from './ProveedorFormDialog';
import { ProveedorServicioFormDialog } from './ProveedorServicioFormDialog';
import { ProveedoresListView, type EstadoFiltro } from './ProveedoresListView';

type DeleteTarget =
  | { kind: 'proveedor'; item: ProveedorDto }
  | { kind: 'cuenta'; item: CuentaBancariaProveedorDto }
  | { kind: 'servicio'; item: ProveedorServicioDto };

interface ProveedoresPageProps {
  onOpenUnidad?: (idUnidad: string) => void;
}

function readLocationState(): { proveedorId: string | null; tab: ProveedorTab } {
  const params = new URLSearchParams(window.location.search);
  const id = params.get('proveedor');
  const rawTab = params.get('tab');
  const tab: ProveedorTab =
    rawTab === 'flota' ? 'flota' : rawTab === 'cuentas' ? 'cuentas' : 'servicios';
  return {
    proveedorId: id && id.trim() ? id.trim() : null,
    tab,
  };
}

function writeLocationState(
  idProveedor: string | null,
  tab: ProveedorTab,
  replace = false,
) {
  const url = new URL(window.location.href);
  url.searchParams.set('modulo', 'proveedores');
  if (idProveedor) {
    url.searchParams.set('proveedor', idProveedor);
    url.searchParams.set('tab', tab);
  } else {
    url.searchParams.delete('proveedor');
    url.searchParams.delete('tab');
  }
  const nextUrl = `${url.pathname}${url.search}${url.hash}`;
  if (replace) {
    window.history.replaceState(null, '', nextUrl);
  } else {
    window.history.pushState(null, '', nextUrl);
  }
}

export function ProveedoresPage({ onOpenUnidad }: ProveedoresPageProps) {
  const initialState = useMemo(() => readLocationState(), []);

  const [proveedores, setProveedores] = useState<ProveedorDto[]>([]);
  const [catalogoServicios, setCatalogoServicios] = useState<ServicioDto[]>([]);
  const [activeProveedorId, setActiveProveedorId] = useState<string | null>(
    initialState.proveedorId,
  );
  const [activeTab, setActiveTab] = useState<ProveedorTab>(initialState.tab);
  const [detalle, setDetalle] = useState<ProveedorDetalleDto | null>(null);

  const [search, setSearch] = useState('');
  const [estadoFiltro, setEstadoFiltro] = useState<EstadoFiltro>('all');

  const [loadingList, setLoadingList] = useState(true);
  const [loadingDetail, setLoadingDetail] = useState(false);
  const [pageError, setPageError] = useState<string | null>(null);
  const [toast, setToast] = useState<string | null>(null);

  const [proveedorModalOpen, setProveedorModalOpen] = useState(false);
  const [editingProveedor, setEditingProveedor] = useState<ProveedorDto | null>(null);

  const [cuentaModalOpen, setCuentaModalOpen] = useState(false);
  const [editingCuenta, setEditingCuenta] = useState<CuentaBancariaProveedorDto | null>(null);

  const [servicioModalOpen, setServicioModalOpen] = useState(false);
  const [editingServicio, setEditingServicio] = useState<ProveedorServicioDto | null>(null);

  const [deleteTarget, setDeleteTarget] = useState<DeleteTarget | null>(null);
  const [deleteBusy, setDeleteBusy] = useState(false);
  const [deleteError, setDeleteError] = useState<string | null>(null);
  const listDirtyRef = useRef(false);

  const showToast = useCallback((message: string) => {
    setToast(message);
  }, []);

  useEffect(() => {
    if (!toast) return;
    const timer = window.setTimeout(() => setToast(null), 3500);
    return () => window.clearTimeout(timer);
  }, [toast]);

  useEffect(() => {
    const controller = new AbortController();
    api
      .listServicios({ activo: 'true', esTercerizable: 'true' }, controller.signal)
      .then((rows) => setCatalogoServicios(rows))
      .catch((error: unknown) => {
        if (error instanceof DOMException && error.name === 'AbortError') return;
      });
    return () => controller.abort();
  }, []);

  const loadProveedores = useCallback(
    async (signal?: AbortSignal) => {
      setLoadingList(true);
      setPageError(null);
      try {
        const list = await api.listProveedores({ q: search, activo: estadoFiltro }, signal);
        setProveedores(list);
        listDirtyRef.current = false;
      } catch (error) {
        if (error instanceof DOMException && error.name === 'AbortError') return;
        const message =
          error instanceof ApiClientError
            ? error.message
            : 'No se pudo cargar la lista de proveedores.';
        setPageError(message);
      } finally {
        if (!signal?.aborted) {
          setLoadingList(false);
        }
      }
    },
    [search, estadoFiltro],
  );

  useEffect(() => {
    const onPopState = () => {
      const next = readLocationState();
      setActiveProveedorId(next.proveedorId);
      setActiveTab(next.tab);
      setPageError(null);
      if (!next.proveedorId && listDirtyRef.current) {
        void loadProveedores();
      }
    };
    window.addEventListener('popstate', onPopState);
    return () => window.removeEventListener('popstate', onPopState);
  }, [loadProveedores]);

  const openProveedorDetail = useCallback(
    (idProveedor: string, tab: ProveedorTab = 'servicios') => {
      setActiveProveedorId(idProveedor);
      setActiveTab(tab);
      setPageError(null);
      writeLocationState(idProveedor, tab, false);
      window.scrollTo({ top: 0, behavior: 'instant' });
    },
    [],
  );

  const handleTabChange = useCallback(
    (tab: ProveedorTab) => {
      setActiveTab(tab);
      if (activeProveedorId) {
        writeLocationState(activeProveedorId, tab, true);
      }
    },
    [activeProveedorId],
  );

  const backToList = useCallback(
    (replace = false) => {
      setActiveProveedorId(null);
      setDetalle(null);
      setPageError(null);
      writeLocationState(null, 'servicios', replace);
      window.scrollTo({ top: 0, behavior: 'instant' });
      if (listDirtyRef.current) {
        void loadProveedores();
      }
    },
    [loadProveedores],
  );

  useEffect(() => {
    const controller = new AbortController();
    const timer = window.setTimeout(() => {
      void loadProveedores(controller.signal);
    }, 180);
    return () => {
      window.clearTimeout(timer);
      controller.abort();
    };
  }, [loadProveedores]);

  const loadDetalle = useCallback(async (idProveedor: string, signal?: AbortSignal) => {
    setLoadingDetail(true);
    try {
      const data = await api.getProveedorDetalle(idProveedor, signal);
      setDetalle(data);
    } catch (error) {
      if (error instanceof DOMException && error.name === 'AbortError') return;
      if (error instanceof ApiClientError && error.status === 404) {
        setDetalle(null);
      } else {
        setPageError('No se pudo cargar el detalle del proveedor seleccionado.');
      }
    } finally {
      if (!signal?.aborted) {
        setLoadingDetail(false);
      }
    }
  }, []);

  useEffect(() => {
    if (!activeProveedorId) {
      setDetalle(null);
      return;
    }
    const controller = new AbortController();
    void loadDetalle(activeProveedorId, controller.signal);
    return () => controller.abort();
  }, [activeProveedorId, loadDetalle]);

  const handleSaveProveedor = async (data: CreateProveedorInput | UpdateProveedorInput) => {
    if (editingProveedor) {
      await api.updateProveedor(editingProveedor.idProveedor, data);
      if (activeProveedorId === editingProveedor.idProveedor) {
        listDirtyRef.current = true;
        await loadDetalle(editingProveedor.idProveedor);
      } else {
        await loadProveedores();
      }
      showToast('Proveedor actualizado correctamente.');
    } else {
      const created = await api.createProveedor(data as CreateProveedorInput);
      listDirtyRef.current = true;
      openProveedorDetail(created.idProveedor);
      showToast('Proveedor creado correctamente.');
    }
  };

  const handleToggleProveedorActivo = async (proveedor: ProveedorDetalleDto) => {
    try {
      await api.updateProveedor(proveedor.idProveedor, { activo: !proveedor.activo });
      listDirtyRef.current = true;
      await loadDetalle(proveedor.idProveedor);
      showToast(proveedor.activo ? 'Proveedor desactivado.' : 'Proveedor reactivado.');
    } catch (error) {
      setPageError(
        error instanceof ApiClientError ? error.message : 'No se pudo actualizar el estado.',
      );
    }
  };

  const handleSaveCuenta = async (data: CreateCuentaBancariaInput | UpdateCuentaBancariaInput) => {
    if (!detalle) return;
    if (editingCuenta) {
      await api.updateCuentaBancaria(editingCuenta.idCuentaBancaria, data);
      showToast('Cuenta bancaria actualizada.');
    } else {
      await api.createCuentaBancaria(detalle.idProveedor, data as CreateCuentaBancariaInput);
      showToast('Cuenta bancaria registrada.');
    }
    listDirtyRef.current = true;
    await loadDetalle(detalle.idProveedor);
  };

  const handleSaveServicio = async (
    data: CreateProveedorServicioInput | UpdateProveedorServicioInput,
  ) => {
    if (!detalle) return;
    if (editingServicio) {
      await api.updateProveedorServicio(
        editingServicio.idProveedorServicio,
        data as UpdateProveedorServicioInput,
      );
      showToast('Servicio del proveedor actualizado.');
    } else {
      await api.createProveedorServicio(detalle.idProveedor, data as CreateProveedorServicioInput);
      showToast('Servicio asignado al proveedor.');
    }
    listDirtyRef.current = true;
    await loadDetalle(detalle.idProveedor);
  };

  const handleConfirmDelete = async () => {
    if (!deleteTarget) return;
    setDeleteBusy(true);
    setDeleteError(null);

    try {
      if (deleteTarget.kind === 'proveedor') {
        await api.deleteProveedor(deleteTarget.item.idProveedor);
        setDeleteTarget(null);
        listDirtyRef.current = true;
        backToList(true);
        showToast('Proveedor eliminado lógicamente.');
      } else if (deleteTarget.kind === 'cuenta') {
        await api.deleteCuentaBancaria(deleteTarget.item.idCuentaBancaria);
        setDeleteTarget(null);
        if (detalle) {
          listDirtyRef.current = true;
          await loadDetalle(detalle.idProveedor);
        }
        showToast('Cuenta bancaria eliminada lógicamente.');
      } else {
        await api.deleteProveedorServicio(deleteTarget.item.idProveedorServicio);
        setDeleteTarget(null);
        if (detalle) {
          listDirtyRef.current = true;
          await loadDetalle(detalle.idProveedor);
        }
        showToast('Servicio retirado del portafolio del proveedor.');
      }
    } catch (error) {
      if (error instanceof ApiClientError) {
        setDeleteError(error.message);
      } else {
        setDeleteError('No se pudo completar la eliminación.');
      }
    } finally {
      setDeleteBusy(false);
    }
  };

  const deleteDialogContent = useMemo(() => {
    if (!deleteTarget) return { title: '', message: '' };
    if (deleteTarget.kind === 'proveedor') {
      return {
        title: 'Eliminar proveedor',
        message: `¿Confirma la eliminación lógica de "${deleteTarget.item.nomProveedor}" (${deleteTarget.item.docProveedor})?`,
      };
    }
    if (deleteTarget.kind === 'cuenta') {
      return {
        title: 'Eliminar cuenta bancaria',
        message: `¿Confirma la eliminación lógica de la cuenta "${deleteTarget.item.numeroCuenta}" (${deleteTarget.item.banco})?`,
      };
    }
    return {
      title: 'Quitar servicio del proveedor',
      message: `¿Confirma retirar "${deleteTarget.item.servicio.nombreServicio}" del portafolio de este proveedor?`,
    };
  }, [deleteTarget]);

  const assignedServicioIds = useMemo(
    () => (detalle ? detalle.servicios.map((s) => s.idServicio) : []),
    [detalle],
  );

  return (
    <div className="page-stack">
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

      {activeProveedorId ? (
        <ProveedorDetailView
          key={activeProveedorId}
          detalle={detalle}
          loading={loadingDetail}
          activeTab={activeTab}
          onTabChange={handleTabChange}
          onBack={() => backToList(false)}
          onEditProveedor={(prov) => {
            setEditingProveedor(prov);
            setProveedorModalOpen(true);
          }}
          onToggleProveedorActivo={(prov) => void handleToggleProveedorActivo(prov)}
          onDeleteProveedor={(prov) => {
            setDeleteError(null);
            setDeleteTarget({ kind: 'proveedor', item: prov });
          }}
          onNewCuenta={() => {
            setEditingCuenta(null);
            setCuentaModalOpen(true);
          }}
          onEditCuenta={(cta) => {
            setEditingCuenta(cta);
            setCuentaModalOpen(true);
          }}
          onDeleteCuenta={(cta) => {
            setDeleteError(null);
            setDeleteTarget({ kind: 'cuenta', item: cta });
          }}
          onNewServicio={() => {
            setEditingServicio(null);
            setServicioModalOpen(true);
          }}
          onEditServicio={(ps) => {
            setEditingServicio(ps);
            setServicioModalOpen(true);
          }}
          onDeleteServicio={(ps) => {
            setDeleteError(null);
            setDeleteTarget({ kind: 'servicio', item: ps });
          }}
          onOpenUnidad={onOpenUnidad}
        />
      ) : (
        <ProveedoresListView
          proveedores={proveedores}
          loading={loadingList}
          search={search}
          estadoFiltro={estadoFiltro}
          onSearchChange={setSearch}
          onEstadoFiltroChange={setEstadoFiltro}
          onSelectProveedor={(id) => openProveedorDetail(id)}
          onNewProveedor={() => {
            setEditingProveedor(null);
            setProveedorModalOpen(true);
          }}
          onEditProveedor={(prov) => {
            setEditingProveedor(prov);
            setProveedorModalOpen(true);
          }}
        />
      )}

      <ProveedorFormDialog
        open={proveedorModalOpen}
        proveedor={editingProveedor}
        onClose={() => setProveedorModalOpen(false)}
        onSubmit={handleSaveProveedor}
      />

      <CuentaBancariaFormDialog
        open={cuentaModalOpen}
        proveedorNombre={detalle?.nomProveedor ?? ''}
        cuenta={editingCuenta}
        onClose={() => setCuentaModalOpen(false)}
        onSubmit={handleSaveCuenta}
      />

      <ProveedorServicioFormDialog
        open={servicioModalOpen}
        proveedorNombre={detalle?.nomProveedor ?? ''}
        catalogoServicios={catalogoServicios}
        assignedServicioIds={assignedServicioIds}
        proveedorServicio={editingServicio}
        onClose={() => setServicioModalOpen(false)}
        onSubmit={handleSaveServicio}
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
