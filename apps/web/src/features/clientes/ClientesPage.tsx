import type {
  ClienteDetalleDto,
  ClienteDto,
  ContactoClienteDto,
  CreateClienteInput,
  CreateContactoInput,
  CreateOperacionInput,
  OperacionClienteDto,
  UpdateClienteInput,
  UpdateContactoInput,
  UpdateOperacionInput,
} from '@actio/shared';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { ConfirmDialog } from '../../components/ConfirmDialog';
import { ApiClientError, api } from '../../lib/api';
import { ClienteDetailView, type DetailTab } from './ClienteDetailView';
import { ClienteFormDialog } from './ClienteFormDialog';
import { ClientesListView, type EstadoFiltro } from './ClientesListView';
import { ContactoFormDialog } from './ContactoFormDialog';
import { OperacionFormDialog } from './OperacionFormDialog';

type DeleteTarget =
  | { kind: 'cliente'; item: ClienteDto }
  | { kind: 'operacion'; item: OperacionClienteDto }
  | { kind: 'contacto'; item: ContactoClienteDto };

function readRouteFromLocation(): { clienteId: string | null; tab: DetailTab } {
  const params = new URLSearchParams(window.location.search);
  const clienteId = params.get('cliente');
  const rawTab = params.get('tab');
  const tab: DetailTab = rawTab === 'contactos' ? 'contactos' : 'operaciones';
  return {
    clienteId: clienteId && clienteId.trim() ? clienteId.trim() : null,
    tab,
  };
}

function writeRouteToLocation(clienteId: string | null, tab: DetailTab, replace = false) {
  const url = new URL(window.location.href);
  if (clienteId) {
    url.searchParams.set('cliente', clienteId);
    url.searchParams.set('tab', tab);
  } else {
    url.searchParams.delete('cliente');
    url.searchParams.delete('tab');
  }
  const nextUrl = `${url.pathname}${url.search}${url.hash}`;
  if (replace) {
    window.history.replaceState(null, '', nextUrl);
  } else {
    window.history.pushState(null, '', nextUrl);
  }
}

function buildClienteCascadeWarning(cliente: ClienteDto): string {
  const ops = cliente.totalOperaciones;
  const contacts = cliente.totalContactos;

  if (ops > 0 && contacts > 0) {
    const opsText = ops === 1 ? '1 operación/sede' : `${ops} operaciones/sedes`;
    const contactsText = contacts === 1 ? '1 contacto' : `${contacts} contactos`;
    return `Advertencia: Al eliminar este cliente también se eliminarán lógicamente ${opsText} y ${contactsText} asociados.`;
  }
  if (ops > 0) {
    return ops === 1
      ? 'Advertencia: Al eliminar este cliente también se eliminará lógicamente 1 operación/sede asociada.'
      : `Advertencia: Al eliminar este cliente también se eliminarán lógicamente ${ops} operaciones/sedes asociadas.`;
  }
  if (contacts > 0) {
    return contacts === 1
      ? 'Advertencia: Al eliminar este cliente también se eliminará lógicamente 1 contacto asociado.'
      : `Advertencia: Al eliminar este cliente también se eliminarán lógicamente ${contacts} contactos asociados.`;
  }
  return 'Advertencia: Al eliminar un cliente también se eliminan automáticamente sus operaciones/sedes y contactos asociados.';
}

export function ClientesPage() {
  const initialRoute = useMemo(() => readRouteFromLocation(), []);

  const [clientes, setClientes] = useState<ClienteDto[]>([]);
  const [activeClienteId, setActiveClienteId] = useState<string | null>(initialRoute.clienteId);
  const [activeTab, setActiveTab] = useState<DetailTab>(initialRoute.tab);
  const [detalle, setDetalle] = useState<ClienteDetalleDto | null>(null);

  const [search, setSearch] = useState('');
  const [estadoFiltro, setEstadoFiltro] = useState<EstadoFiltro>('all');

  const [loadingList, setLoadingList] = useState(true);
  const [loadingDetail, setLoadingDetail] = useState(false);
  const [pageError, setPageError] = useState<string | null>(null);
  const [toast, setToast] = useState<string | null>(null);

  // Modales
  const [clienteModalOpen, setClienteModalOpen] = useState(false);
  const [editingCliente, setEditingCliente] = useState<ClienteDto | null>(null);

  const [operacionModalOpen, setOperacionModalOpen] = useState(false);
  const [editingOperacion, setEditingOperacion] = useState<OperacionClienteDto | null>(null);

  const [contactoModalOpen, setContactoModalOpen] = useState(false);
  const [editingContacto, setEditingContacto] = useState<ContactoClienteDto | null>(null);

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

  const loadClientes = useCallback(
    async (signal?: AbortSignal) => {
      setLoadingList(true);
      setPageError(null);
      try {
        const list = await api.listClientes({ q: search, activo: estadoFiltro }, signal);
        setClientes(list);
        listDirtyRef.current = false;
      } catch (error) {
        if (error instanceof DOMException && error.name === 'AbortError') return;
        const message =
          error instanceof ApiClientError
            ? error.message
            : 'No se pudo cargar la lista de clientes. Verifique que la API esté en ejecución.';
        setPageError(message);
      } finally {
        if (!signal?.aborted) {
          setLoadingList(false);
        }
      }
    },
    [search, estadoFiltro],
  );

  // Sincronización con botón Atrás/Adelante del navegador
  useEffect(() => {
    const onPopState = () => {
      const next = readRouteFromLocation();
      setActiveClienteId(next.clienteId);
      setActiveTab(next.tab);
      setPageError(null);
      if (!next.clienteId && listDirtyRef.current) {
        void loadClientes();
      }
    };
    window.addEventListener('popstate', onPopState);
    return () => window.removeEventListener('popstate', onPopState);
  }, [loadClientes]);

  const openClienteDetail = useCallback((idCliente: string, tab: DetailTab = 'operaciones') => {
    setActiveClienteId(idCliente);
    setActiveTab(tab);
    setPageError(null);
    writeRouteToLocation(idCliente, tab, false);
    window.scrollTo({ top: 0, behavior: 'instant' });
  }, []);

  const backToList = useCallback(
    (replace = false) => {
      setActiveClienteId(null);
      setDetalle(null);
      setPageError(null);
      writeRouteToLocation(null, 'operaciones', replace);
      window.scrollTo({ top: 0, behavior: 'instant' });
      if (listDirtyRef.current) {
        void loadClientes();
      }
    },
    [loadClientes],
  );

  const handleTabChange = useCallback(
    (nextTab: DetailTab) => {
      setActiveTab(nextTab);
      if (activeClienteId) {
        writeRouteToLocation(activeClienteId, nextTab, true);
      }
    },
    [activeClienteId],
  );

  useEffect(() => {
    const controller = new AbortController();
    const timer = window.setTimeout(() => {
      void loadClientes(controller.signal);
    }, 180);
    return () => {
      window.clearTimeout(timer);
      controller.abort();
    };
  }, [loadClientes]);

  const loadDetalle = useCallback(async (idCliente: string, signal?: AbortSignal) => {
    setLoadingDetail(true);
    try {
      const data = await api.getClienteDetalle(idCliente, signal);
      setDetalle(data);
    } catch (error) {
      if (error instanceof DOMException && error.name === 'AbortError') return;
      if (error instanceof ApiClientError && error.status === 404) {
        setDetalle(null);
      } else {
        setPageError('No se pudo cargar el detalle del cliente seleccionado.');
      }
    } finally {
      if (!signal?.aborted) {
        setLoadingDetail(false);
      }
    }
  }, []);

  useEffect(() => {
    if (!activeClienteId) {
      setDetalle(null);
      return;
    }
    const controller = new AbortController();
    void loadDetalle(activeClienteId, controller.signal);
    return () => controller.abort();
  }, [activeClienteId, loadDetalle]);

  const handleSaveCliente = async (data: CreateClienteInput | UpdateClienteInput) => {
    if (editingCliente) {
      await api.updateCliente(editingCliente.idCliente, data);
      if (activeClienteId === editingCliente.idCliente) {
        listDirtyRef.current = true;
        await loadDetalle(editingCliente.idCliente);
      } else {
        await loadClientes();
      }
      showToast('Cliente actualizado correctamente.');
    } else {
      const created = await api.createCliente(data as CreateClienteInput);
      listDirtyRef.current = true;
      openClienteDetail(created.idCliente, 'operaciones');
      showToast(`Cliente ${created.codigoPrefijo} creado correctamente.`);
    }
  };

  const handleToggleClienteActivo = async (cliente: ClienteDetalleDto) => {
    try {
      await api.updateCliente(cliente.idCliente, { activo: !cliente.activo });
      listDirtyRef.current = true;
      await loadDetalle(cliente.idCliente);
      showToast(cliente.activo ? 'Cliente desactivado.' : 'Cliente reactivado.');
    } catch (error) {
      setPageError(
        error instanceof ApiClientError ? error.message : 'No se pudo actualizar el estado.',
      );
    }
  };

  const handleSaveOperacion = async (data: CreateOperacionInput | UpdateOperacionInput) => {
    if (!detalle) return;
    if (editingOperacion) {
      await api.updateOperacion(editingOperacion.idOperacion, data);
      showToast('Operación/sede actualizada.');
    } else {
      await api.createOperacion(detalle.idCliente, data as CreateOperacionInput);
      showToast('Operación/sede registrada.');
    }
    listDirtyRef.current = true;
    await loadDetalle(detalle.idCliente);
  };

  const handleSaveContacto = async (data: CreateContactoInput | UpdateContactoInput) => {
    if (!detalle) return;
    if (editingContacto) {
      await api.updateContacto(editingContacto.idContacto, data);
      showToast('Contacto actualizado.');
    } else {
      await api.createContacto(detalle.idCliente, data as CreateContactoInput);
      showToast('Contacto registrado.');
    }
    listDirtyRef.current = true;
    await loadDetalle(detalle.idCliente);
  };

  const handleConfirmDelete = async () => {
    if (!deleteTarget) return;
    setDeleteBusy(true);
    setDeleteError(null);

    try {
      if (deleteTarget.kind === 'cliente') {
        const hadRelatedRecords =
          deleteTarget.item.totalOperaciones > 0 || deleteTarget.item.totalContactos > 0;
        await api.deleteCliente(deleteTarget.item.idCliente);
        setDeleteTarget(null);
        listDirtyRef.current = true;
        backToList(true);
        showToast(
          hadRelatedRecords
            ? 'Cliente, operaciones y contactos eliminados lógicamente.'
            : 'Cliente eliminado lógicamente.',
        );
      } else if (deleteTarget.kind === 'operacion') {
        await api.deleteOperacion(deleteTarget.item.idOperacion);
        setDeleteTarget(null);
        if (detalle) {
          listDirtyRef.current = true;
          await loadDetalle(detalle.idCliente);
        }
        showToast('Operación eliminada lógicamente.');
      } else {
        await api.deleteContacto(deleteTarget.item.idContacto);
        setDeleteTarget(null);
        if (detalle) {
          listDirtyRef.current = true;
          await loadDetalle(detalle.idCliente);
        }
        showToast('Contacto eliminado lógicamente.');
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
    if (!deleteTarget) return { title: '', message: '', warningMessage: null as string | null };
    if (deleteTarget.kind === 'cliente') {
      return {
        title: 'Eliminar cliente',
        message: `¿Confirma la eliminación lógica de "${deleteTarget.item.razonSocial}" (${deleteTarget.item.codigoPrefijo})? El registro quedará archivado con trazabilidad de auditoría.`,
        warningMessage: buildClienteCascadeWarning(deleteTarget.item),
      };
    }
    if (deleteTarget.kind === 'operacion') {
      return {
        title: 'Eliminar operación / sede',
        message: `¿Confirma la eliminación lógica de la operación "${deleteTarget.item.nombreOperacion}" (${deleteTarget.item.ciudadSede})?`,
        warningMessage: null,
      };
    }
    return {
      title: 'Eliminar contacto',
      message: `¿Confirma la eliminación lógica del contacto "${deleteTarget.item.nombre}"?`,
      warningMessage: null,
    };
  }, [deleteTarget]);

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

      {activeClienteId ? (
        <ClienteDetailView
          key={activeClienteId}
          detalle={detalle}
          loading={loadingDetail}
          activeTab={activeTab}
          onTabChange={handleTabChange}
          onBack={() => backToList(false)}
          onEditCliente={(cliente) => {
            setEditingCliente(cliente);
            setClienteModalOpen(true);
          }}
          onToggleClienteActivo={(cliente) => void handleToggleClienteActivo(cliente)}
          onDeleteCliente={(cliente) => {
            setDeleteError(null);
            setDeleteTarget({ kind: 'cliente', item: cliente });
          }}
          onNewOperacion={() => {
            setEditingOperacion(null);
            setOperacionModalOpen(true);
          }}
          onEditOperacion={(op) => {
            setEditingOperacion(op);
            setOperacionModalOpen(true);
          }}
          onDeleteOperacion={(op) => {
            setDeleteError(null);
            setDeleteTarget({ kind: 'operacion', item: op });
          }}
          onNewContacto={() => {
            setEditingContacto(null);
            setContactoModalOpen(true);
          }}
          onEditContacto={(c) => {
            setEditingContacto(c);
            setContactoModalOpen(true);
          }}
          onDeleteContacto={(c) => {
            setDeleteError(null);
            setDeleteTarget({ kind: 'contacto', item: c });
          }}
        />
      ) : (
        <ClientesListView
          clientes={clientes}
          loading={loadingList}
          search={search}
          estadoFiltro={estadoFiltro}
          onSearchChange={setSearch}
          onEstadoFiltroChange={setEstadoFiltro}
          onSelectCliente={(id) => openClienteDetail(id)}
          onNewCliente={() => {
            setEditingCliente(null);
            setClienteModalOpen(true);
          }}
          onEditCliente={(cliente) => {
            setEditingCliente(cliente);
            setClienteModalOpen(true);
          }}
        />
      )}

      <ClienteFormDialog
        open={clienteModalOpen}
        cliente={editingCliente}
        onClose={() => setClienteModalOpen(false)}
        onSubmit={handleSaveCliente}
      />

      <OperacionFormDialog
        open={operacionModalOpen}
        clienteNombre={detalle?.razonSocial ?? ''}
        operacion={editingOperacion}
        defaultUbigeo={detalle?.ubigeoDistInei ?? '040101'}
        onClose={() => setOperacionModalOpen(false)}
        onSubmit={handleSaveOperacion}
      />

      <ContactoFormDialog
        open={contactoModalOpen}
        clienteNombre={detalle?.razonSocial ?? ''}
        contacto={editingContacto}
        operaciones={detalle?.operaciones ?? []}
        onClose={() => setContactoModalOpen(false)}
        onSubmit={handleSaveContacto}
      />

      <ConfirmDialog
        open={deleteTarget !== null}
        title={deleteDialogContent.title}
        message={deleteDialogContent.message}
        warningMessage={deleteDialogContent.warningMessage}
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
