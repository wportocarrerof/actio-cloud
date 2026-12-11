import {
  CATEGORIA_FOTO_UNIDAD_LABELS,
  type CreateUnidadDocumentoInput,
  type CreateUnidadInput,
  type ProveedorDto,
  type UnidadDetalleDto,
  type UnidadDocumentoDto,
  type UnidadDto,
  type UnidadFotoDto,
  type UpdateUnidadDocumentoInput,
  type UpdateUnidadFotoInput,
  type UpdateUnidadInput,
} from '@actio/shared';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { ConfirmDialog } from '../../components/ConfirmDialog';
import { ApiClientError, api } from '../../lib/api';
import {
  FlotaListView,
  type EstadoActivoFiltro,
  type EstadoOperativoFiltro,
  type OrigenFiltro,
} from './FlotaListView';
import { UnidadDetailView, type UnidadDetailTab } from './UnidadDetailView';
import {
  UnidadDocumentoFormDialog,
  type DocumentoAttachmentChange,
} from './UnidadDocumentoFormDialog';
import { UnidadFormDialog, type UnidadFormFotosChanges } from './UnidadFormDialog';
import { UnidadFotoEditDialog } from './UnidadFotoEditDialog';
import { UnidadFotoLightboxDialog } from './UnidadFotoLightboxDialog';
import {
  UnidadFotoUploadDialog,
  type FotoUploadDraftItem,
} from './UnidadFotoUploadDialog';

type DeleteTarget =
  | { kind: 'unidad'; item: UnidadDto }
  | { kind: 'documento'; item: UnidadDocumentoDto }
  | { kind: 'foto'; item: UnidadFotoDto };

interface FlotaPageProps {
  onOpenProveedor?: (idProveedor: string, tab?: 'tarifas' | 'flota') => void;
}

function readUnidadFromLocation(): string | null {
  const params = new URLSearchParams(window.location.search);
  const id = params.get('unidad');
  return id && id.trim() ? id.trim() : null;
}

function readDesdeProveedorFromLocation(): string | null {
  const params = new URLSearchParams(window.location.search);
  const id = params.get('desdeProveedor');
  return id && id.trim() ? id.trim() : null;
}

function writeUnidadToLocation(idUnidad: string | null, replace = false) {
  const url = new URL(window.location.href);
  url.searchParams.set('modulo', 'flota');
  url.searchParams.delete('desdeProveedor');
  if (idUnidad) {
    url.searchParams.set('unidad', idUnidad);
  } else {
    url.searchParams.delete('unidad');
  }
  const nextUrl = `${url.pathname}${url.search}${url.hash}`;
  if (replace) {
    window.history.replaceState(null, '', nextUrl);
  } else {
    window.history.pushState(null, '', nextUrl);
  }
}

export function FlotaPage({ onOpenProveedor }: FlotaPageProps) {
  const initialUnidadId = useMemo(() => readUnidadFromLocation(), []);
  const initialDesdeProveedorId = useMemo(() => readDesdeProveedorFromLocation(), []);

  const [unidades, setUnidades] = useState<UnidadDto[]>([]);
  const [proveedores, setProveedores] = useState<ProveedorDto[]>([]);
  const [activeUnidadId, setActiveUnidadId] = useState<string | null>(initialUnidadId);
  const [desdeProveedorId, setDesdeProveedorId] = useState<string | null>(initialDesdeProveedorId);
  const [detalle, setDetalle] = useState<UnidadDetalleDto | null>(null);
  const [detailTab, setDetailTab] = useState<UnidadDetailTab>('documentos');

  const [search, setSearch] = useState('');
  const [origenFiltro, setOrigenFiltro] = useState<OrigenFiltro>('all');
  const [estadoOpFiltro, setEstadoOpFiltro] = useState<EstadoOperativoFiltro>('all');
  const [activoFiltro, setActivoFiltro] = useState<EstadoActivoFiltro>('all');

  const [loadingList, setLoadingList] = useState(true);
  const [loadingDetail, setLoadingDetail] = useState(false);
  const [pageError, setPageError] = useState<string | null>(null);
  const [toast, setToast] = useState<string | null>(null);

  const [unidadModalOpen, setUnidadModalOpen] = useState(false);
  const [editingUnidad, setEditingUnidad] = useState<UnidadDto | null>(null);

  const [docModalOpen, setDocModalOpen] = useState(false);
  const [editingDoc, setEditingDoc] = useState<UnidadDocumentoDto | null>(null);

  const [uploadFotosModalOpen, setUploadFotosModalOpen] = useState(false);
  const [editingFoto, setEditingFoto] = useState<UnidadFotoDto | null>(null);
  const [lightboxIndex, setLightboxIndex] = useState<number | null>(null);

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

  const loadProveedores = useCallback(async (signal?: AbortSignal) => {
    try {
      const list = await api.listProveedores({ activo: 'true' }, signal);
      setProveedores(list);
    } catch (error) {
      if (error instanceof DOMException && error.name === 'AbortError') return;
    }
  }, []);

  useEffect(() => {
    const controller = new AbortController();
    void loadProveedores(controller.signal);
    return () => controller.abort();
  }, [loadProveedores]);

  const loadUnidades = useCallback(
    async (signal?: AbortSignal) => {
      setLoadingList(true);
      setPageError(null);
      try {
        const list = await api.listUnidades(
          {
            q: search,
            origen: origenFiltro,
            estado: estadoOpFiltro,
            activo: activoFiltro,
          },
          signal,
        );
        setUnidades(list);
        listDirtyRef.current = false;
      } catch (error) {
        if (error instanceof DOMException && error.name === 'AbortError') return;
        const message =
          error instanceof ApiClientError
            ? error.message
            : 'No se pudo cargar la lista de unidades.';
        setPageError(message);
      } finally {
        if (!signal?.aborted) {
          setLoadingList(false);
        }
      }
    },
    [search, origenFiltro, estadoOpFiltro, activoFiltro],
  );

  useEffect(() => {
    const onPopState = () => {
      const nextId = readUnidadFromLocation();
      setActiveUnidadId(nextId);
      setDesdeProveedorId(readDesdeProveedorFromLocation());
      setPageError(null);
      if (!nextId && listDirtyRef.current) {
        void loadUnidades();
      }
    };
    window.addEventListener('popstate', onPopState);
    return () => window.removeEventListener('popstate', onPopState);
  }, [loadUnidades]);

  const openUnidadDetail = useCallback((idUnidad: string) => {
    setActiveUnidadId(idUnidad);
    setDesdeProveedorId(null);
    setDetailTab('documentos');
    setPageError(null);
    writeUnidadToLocation(idUnidad, false);
    window.scrollTo({ top: 0, behavior: 'instant' });
  }, []);

  const backToList = useCallback(
    (replace = false) => {
      setActiveUnidadId(null);
      setDesdeProveedorId(null);
      setDetalle(null);
      setLightboxIndex(null);
      setPageError(null);
      writeUnidadToLocation(null, replace);
      window.scrollTo({ top: 0, behavior: 'instant' });
      if (listDirtyRef.current) {
        void loadUnidades();
      }
    },
    [loadUnidades],
  );

  useEffect(() => {
    const controller = new AbortController();
    const timer = window.setTimeout(() => {
      void loadUnidades(controller.signal);
    }, 180);
    return () => {
      window.clearTimeout(timer);
      controller.abort();
    };
  }, [loadUnidades]);

  const loadDetalle = useCallback(async (idUnidad: string, signal?: AbortSignal) => {
    setLoadingDetail(true);
    try {
      const data = await api.getUnidadDetalle(idUnidad, signal);
      setDetalle(data);
    } catch (error) {
      if (error instanceof DOMException && error.name === 'AbortError') return;
      if (error instanceof ApiClientError && error.status === 404) {
        setDetalle(null);
      } else {
        setPageError('No se pudo cargar el detalle de la unidad seleccionada.');
      }
    } finally {
      if (!signal?.aborted) {
        setLoadingDetail(false);
      }
    }
  }, []);

  useEffect(() => {
    if (!activeUnidadId) {
      setDetalle(null);
      return;
    }
    const controller = new AbortController();
    void loadDetalle(activeUnidadId, controller.signal);
    return () => controller.abort();
  }, [activeUnidadId, loadDetalle]);

  const handleSaveUnidad = async (
    data: CreateUnidadInput | UpdateUnidadInput,
    fotosChanges: UnidadFormFotosChanges,
  ) => {
    let targetUnidadId: string;
    const isEdit = Boolean(editingUnidad);

    if (editingUnidad) {
      await api.updateUnidad(editingUnidad.idUnidad, data);
      targetUnidadId = editingUnidad.idUnidad;
    } else {
      const created = await api.createUnidad(data as CreateUnidadInput);
      targetUnidadId = created.idUnidad;
    }

    for (const idFoto of fotosChanges.deletePhotoIds) {
      await api.deleteUnidadFoto(idFoto);
    }

    for (const item of fotosChanges.newPhotos) {
      const formData = new FormData();
      formData.append('categoria', item.categoria);
      if (item.descripcion) formData.append('descripcion', item.descripcion);
      if (item.fechaToma) formData.append('fechaToma', item.fechaToma);
      if (item.esPortada) formData.append('esPortada', 'true');
      formData.append('file', item.file);
      await api.uploadUnidadFoto(targetUnidadId, formData);
    }

    if (fotosChanges.setPortadaExistingId) {
      await api.updateUnidadFoto(fotosChanges.setPortadaExistingId, { esPortada: true });
    }

    listDirtyRef.current = true;
    if (isEdit) {
      if (activeUnidadId === targetUnidadId) {
        await loadDetalle(targetUnidadId);
      } else {
        await loadUnidades();
      }
      showToast('Unidad actualizada correctamente.');
    } else {
      openUnidadDetail(targetUnidadId);
      showToast('Unidad registrada correctamente.');
    }
  };

  const handleToggleUnidadActivo = async (unidad: UnidadDetalleDto) => {
    try {
      await api.updateUnidad(unidad.idUnidad, { activo: !unidad.activo });
      listDirtyRef.current = true;
      await loadDetalle(unidad.idUnidad);
      showToast(unidad.activo ? 'Unidad desactivada.' : 'Unidad reactivada.');
    } catch (error) {
      setPageError(
        error instanceof ApiClientError ? error.message : 'No se pudo actualizar el estado.',
      );
    }
  };

  const handleSaveDocumento = async (
    data: CreateUnidadDocumentoInput | UpdateUnidadDocumentoInput,
    attachment: DocumentoAttachmentChange,
  ) => {
    if (!detalle) return;
    let savedDoc: UnidadDocumentoDto;
    if (editingDoc) {
      savedDoc = await api.updateUnidadDocumento(editingDoc.idDocumentoUnidad, data);
    } else {
      savedDoc = await api.createUnidadDocumento(
        detalle.idUnidad,
        data as CreateUnidadDocumentoInput,
      );
    }

    if (attachment.file) {
      await api.uploadUnidadDocumentoArchivo(savedDoc.idDocumentoUnidad, attachment.file);
    } else if (attachment.removeExisting && savedDoc.idArchivo) {
      await api.deleteUnidadDocumentoArchivo(savedDoc.idDocumentoUnidad);
    }

    listDirtyRef.current = true;
    await loadDetalle(detalle.idUnidad);
    showToast(
      editingDoc ? 'Documento vehicular actualizado.' : 'Documento vehicular registrado.',
    );
  };

  const handleUploadFotosBatch = async (
    items: FotoUploadDraftItem[],
    onProgress: (completed: number, total: number) => void,
  ) => {
    if (!detalle) return;
    let completed = 0;
    for (const item of items) {
      const formData = new FormData();
      formData.append('categoria', item.categoria);
      if (item.descripcion) formData.append('descripcion', item.descripcion);
      if (item.fechaToma) formData.append('fechaToma', item.fechaToma);
      if (item.esPortada) formData.append('esPortada', 'true');
      formData.append('file', item.file);

      await api.uploadUnidadFoto(detalle.idUnidad, formData);
      completed += 1;
      onProgress(completed, items.length);
    }

    listDirtyRef.current = true;
    await loadDetalle(detalle.idUnidad);
    setDetailTab('fotos');
    showToast(
      items.length === 1
        ? 'Fotografía registrada correctamente.'
        : `${items.length} fotografías registradas correctamente.`,
    );
  };

  const handleUpdateFoto = async (idFotoUnidad: string, data: UpdateUnidadFotoInput) => {
    if (!detalle) return;
    await api.updateUnidadFoto(idFotoUnidad, data);
    listDirtyRef.current = true;
    await loadDetalle(detalle.idUnidad);
    showToast('Fotografía actualizada.');
  };

  const handleSetFotoPortada = async (foto: UnidadFotoDto) => {
    if (!detalle) return;
    try {
      await api.updateUnidadFoto(foto.idFotoUnidad, { esPortada: true });
      listDirtyRef.current = true;
      await loadDetalle(detalle.idUnidad);
      if (lightboxIndex !== null) setLightboxIndex(0);
      showToast('Foto de portada actualizada.');
    } catch (error) {
      setPageError(
        error instanceof ApiClientError
          ? error.message
          : 'No se pudo actualizar la foto de portada.',
      );
    }
  };

  const handleConfirmDelete = async () => {
    if (!deleteTarget) return;
    setDeleteBusy(true);
    setDeleteError(null);

    try {
      if (deleteTarget.kind === 'unidad') {
        await api.deleteUnidad(deleteTarget.item.idUnidad);
        setDeleteTarget(null);
        listDirtyRef.current = true;
        backToList(true);
        showToast('Unidad eliminada lógicamente.');
      } else if (deleteTarget.kind === 'documento') {
        await api.deleteUnidadDocumento(deleteTarget.item.idDocumentoUnidad);
        setDeleteTarget(null);
        if (detalle) {
          listDirtyRef.current = true;
          await loadDetalle(detalle.idUnidad);
        }
        showToast('Documento vehicular eliminado lógicamente.');
      } else {
        await api.deleteUnidadFoto(deleteTarget.item.idFotoUnidad);
        setDeleteTarget(null);
        setLightboxIndex(null);
        if (detalle) {
          listDirtyRef.current = true;
          await loadDetalle(detalle.idUnidad);
        }
        showToast('Fotografía eliminada del registro.');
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
    if (deleteTarget.kind === 'unidad') {
      return {
        title: 'Eliminar unidad',
        message: `¿Confirma la eliminación lógica de la unidad "${deleteTarget.item.placa}" (${deleteTarget.item.marca} ${deleteTarget.item.modelo})?`,
      };
    }
    if (deleteTarget.kind === 'foto') {
      return {
        title: 'Eliminar fotografía',
        message: `¿Confirma eliminar la fotografía "${CATEGORIA_FOTO_UNIDAD_LABELS[deleteTarget.item.categoria]}" (${deleteTarget.item.archivo.nombreOriginal}) del registro fotográfico?`,
      };
    }
    return {
      title: 'Eliminar documento vehicular',
      message: `¿Confirma la eliminación lógica del documento ${deleteTarget.item.tipoDocumento}${
        deleteTarget.item.numeroDocumento ? ` (${deleteTarget.item.numeroDocumento})` : ''
      }?`,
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

      {activeUnidadId ? (
        <UnidadDetailView
          key={activeUnidadId}
          detalle={detalle}
          loading={loadingDetail}
          activeTab={detailTab}
          onTabChange={setDetailTab}
          backLabel={desdeProveedorId ? 'Volver a proveedor' : 'Volver a flota'}
          onBack={() => {
            if (desdeProveedorId && onOpenProveedor) {
              onOpenProveedor(desdeProveedorId, 'flota');
            } else {
              backToList(false);
            }
          }}
          onEditUnidad={(u) => {
            setEditingUnidad(u);
            setUnidadModalOpen(true);
          }}
          onToggleUnidadActivo={(u) => void handleToggleUnidadActivo(u)}
          onDeleteUnidad={(u) => {
            setDeleteError(null);
            setDeleteTarget({ kind: 'unidad', item: u });
          }}
          onOpenProveedor={onOpenProveedor}
          onNewDocumento={() => {
            setEditingDoc(null);
            setDocModalOpen(true);
          }}
          onEditDocumento={(doc) => {
            setEditingDoc(doc);
            setDocModalOpen(true);
          }}
          onDeleteDocumento={(doc) => {
            setDeleteError(null);
            setDeleteTarget({ kind: 'documento', item: doc });
          }}
          onOpenUploadFotos={() => setUploadFotosModalOpen(true)}
          onOpenLightbox={(index) => setLightboxIndex(index)}
          onSetFotoPortada={(foto) => void handleSetFotoPortada(foto)}
          onEditFoto={(foto) => setEditingFoto(foto)}
          onDeleteFoto={(foto) => {
            setDeleteError(null);
            setDeleteTarget({ kind: 'foto', item: foto });
          }}
        />
      ) : (
        <FlotaListView
          unidades={unidades}
          loading={loadingList}
          search={search}
          origenFiltro={origenFiltro}
          estadoOpFiltro={estadoOpFiltro}
          activoFiltro={activoFiltro}
          onSearchChange={setSearch}
          onOrigenFiltroChange={setOrigenFiltro}
          onEstadoOpFiltroChange={setEstadoOpFiltro}
          onActivoFiltroChange={setActivoFiltro}
          onSelectUnidad={(id) => openUnidadDetail(id)}
          onNewUnidad={() => {
            setEditingUnidad(null);
            setUnidadModalOpen(true);
          }}
          onEditUnidad={(u) => {
            setEditingUnidad(u);
            setUnidadModalOpen(true);
          }}
        />
      )}

      <UnidadFormDialog
        open={unidadModalOpen}
        unidad={editingUnidad}
        proveedores={proveedores}
        onClose={() => setUnidadModalOpen(false)}
        onSubmit={handleSaveUnidad}
      />

      <UnidadDocumentoFormDialog
        open={docModalOpen}
        unidadPlaca={detalle?.placa ?? ''}
        documento={editingDoc}
        onClose={() => setDocModalOpen(false)}
        onSubmit={handleSaveDocumento}
      />

      <UnidadFotoUploadDialog
        open={uploadFotosModalOpen}
        unidadPlaca={detalle?.placa ?? ''}
        existingPhotosCount={detalle?.fotos.length ?? 0}
        onClose={() => setUploadFotosModalOpen(false)}
        onUploadBatch={handleUploadFotosBatch}
      />

      <UnidadFotoEditDialog
        open={editingFoto !== null}
        unidadPlaca={detalle?.placa ?? ''}
        foto={editingFoto}
        onClose={() => setEditingFoto(null)}
        onSubmit={handleUpdateFoto}
      />

      <UnidadFotoLightboxDialog
        open={lightboxIndex !== null}
        unidadPlaca={detalle?.placa ?? ''}
        fotos={detalle?.fotos ?? []}
        activeIndex={lightboxIndex ?? 0}
        onChangeIndex={setLightboxIndex}
        onClose={() => setLightboxIndex(null)}
        onSetPortada={(foto) => void handleSetFotoPortada(foto)}
        onEditFoto={(foto) => setEditingFoto(foto)}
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
