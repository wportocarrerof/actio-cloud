/**
 * Actio Cloud — Motor Compartido para Flujogramas Interactivos (Estilo Miro)
 * Provee: Zoom fluido, Arrastre (pan), Trackpad/Pinch, Inspector por paso,
 * Filtro por área, Diccionario buscable, Deep-links (#nodo) y Exportación PNG 2x.
 */
(function () {
  function initMiroBoard(config) {
    const {
      pageId = 'index',
      exportFilename = 'flujograma-actio.png',
      nodeInfo = {},
    } = config;

    let zoom = 1;
    let panX = 0;
    let panY = 0;
    let isPointerDown = false;
    let activePointerId = null;
    let pointerCaptured = false;
    let didDrag = false;
    let dragStartX = 0;
    let dragStartY = 0;
    let panStartX = 0;
    let panStartY = 0;
    let activeRole = 'ALL';
    let selectedNodeKey = null;

    const boardWrap = document.getElementById('boardWrap');
    const canvasViewport = document.getElementById('canvasScroll');
    const zoomStage = document.getElementById('zoomStage');
    const zoomReset = document.getElementById('zoomReset');
    const stickyNote = document.getElementById('stickyNote');
    const inspector = document.getElementById('inspector');
    const drawer = document.getElementById('dictionaryDrawer');
    const roleSelect = document.getElementById('roleFilter');
    const dictBtn = document.getElementById('openDictionary');
    const nodes = Array.from(document.querySelectorAll('.node-group'));

    // -----------------------------------------------------------------------
    // Zoom & Pan Engine
    // -----------------------------------------------------------------------
    function renderTransform(animate = false) {
      zoomStage.style.transition = animate ? 'transform 150ms ease-out' : 'none';
      zoomStage.style.transform = `translate3d(${panX}px, ${panY}px, 0) scale(${zoom})`;
      if (zoomReset) zoomReset.textContent = `${Math.round(zoom * 100)}%`;

      const dotSpacing = Math.max(12, Math.min(48, 20 * zoom));
      boardWrap.style.backgroundSize = `${dotSpacing}px ${dotSpacing}px`;
      boardWrap.style.backgroundPosition = `${panX}px ${panY}px`;
    }

    function setZoom(nextZoom, pivotClientX = null, pivotClientY = null, animate = false) {
      const clamped = Math.max(0.6, Math.min(2.5, Math.round(nextZoom * 100) / 100));
      if (clamped === zoom) return;

      if (pivotClientX !== null && pivotClientY !== null) {
        const rect = canvasViewport.getBoundingClientRect();
        const cx = rect.left + rect.width / 2;
        const cy = rect.top + rect.height / 2;
        const dx = pivotClientX - cx;
        const dy = pivotClientY - cy;
        const ratio = clamped / zoom;
        panX = dx - (dx - panX) * ratio;
        panY = dy - (dy - panY) * ratio;
      }

      zoom = clamped;
      renderTransform(animate);
    }

    function resetView() {
      zoom = 1;
      panX = 0;
      panY = 0;
      renderTransform(true);
    }

    const zoomInBtn = document.getElementById('zoomIn');
    const zoomOutBtn = document.getElementById('zoomOut');
    const fitBtn = document.getElementById('toolFit');

    if (zoomInBtn) {
      zoomInBtn.addEventListener('click', (e) => {
        e.stopPropagation();
        setZoom(zoom + 0.15, null, null, true);
      });
    }
    if (zoomOutBtn) {
      zoomOutBtn.addEventListener('click', (e) => {
        e.stopPropagation();
        setZoom(zoom - 0.15, null, null, true);
      });
    }
    if (zoomReset) {
      zoomReset.addEventListener('click', (e) => {
        e.stopPropagation();
        resetView();
      });
    }
    if (fitBtn) {
      fitBtn.addEventListener('click', (e) => {
        e.stopPropagation();
        resetView();
      });
    }

    // Pointer Drag to Pan (mouse & touch) + reliable single-click selection
    const DRAG_THRESHOLD_PX = 8;
    let suppressNextClick = false;

    canvasViewport.addEventListener('pointerdown', (e) => {
      if (e.button !== 0 && e.pointerType === 'mouse') return;
      isPointerDown = true;
      activePointerId = e.pointerId;
      pointerCaptured = false;
      didDrag = false;
      dragStartX = e.clientX;
      dragStartY = e.clientY;
      panStartX = panX;
      panStartY = panY;
    });

    window.addEventListener('pointermove', (e) => {
      if (!isPointerDown || e.pointerId !== activePointerId) return;
      const dx = e.clientX - dragStartX;
      const dy = e.clientY - dragStartY;
      if (!didDrag && Math.hypot(dx, dy) > DRAG_THRESHOLD_PX) {
        didDrag = true;
        canvasViewport.classList.add('is-panning');
        try {
          canvasViewport.setPointerCapture(e.pointerId);
          pointerCaptured = true;
        } catch (_) {
          // Ignore if capture is unavailable
        }
      }
      if (didDrag) {
        panX = panStartX + dx;
        panY = panStartY + dy;
        renderTransform(false);
      }
    });

    function finishPointer(e, isCancel = false) {
      if (!isPointerDown) return;
      if (e && e.pointerId !== undefined && e.pointerId !== activePointerId) return;

      const wasDrag = didDrag;

      isPointerDown = false;
      activePointerId = null;
      didDrag = false;
      canvasViewport.classList.remove('is-panning');

      if (pointerCaptured && e && e.pointerId !== undefined) {
        try {
          if (canvasViewport.hasPointerCapture(e.pointerId)) {
            canvasViewport.releasePointerCapture(e.pointerId);
          }
        } catch (_) {
          // Ignore
        }
      }
      pointerCaptured = false;

      if (!isCancel && wasDrag) {
        suppressNextClick = true;
        setTimeout(() => {
          suppressNextClick = false;
        }, 0);
      }
    }

    canvasViewport.addEventListener('click', (e) => {
      if (suppressNextClick) {
        suppressNextClick = false;
        return;
      }
      const targetNode = e.target && e.target.closest ? e.target.closest('.node-group') : null;
      const clickedKey = targetNode ? targetNode.dataset.node || null : null;

      if (clickedKey && nodeInfo[clickedKey]) {
        if (selectedNodeKey === clickedKey) {
          clearSelection();
        } else {
          selectNode(clickedKey, true);
        }
      } else {
        clearSelection();
      }
    });

    window.addEventListener('pointerup', (e) => finishPointer(e, false));
    window.addEventListener('pointercancel', (e) => finishPointer(e, true));
    window.addEventListener('blur', () => finishPointer(null, true));

    // Trackpad two-finger pan & pinch / Ctrl+wheel zoom
    canvasViewport.addEventListener(
      'wheel',
      (e) => {
        e.preventDefault();
        if (e.ctrlKey || e.metaKey) {
          const factor = Math.exp(-e.deltaY * 0.008);
          setZoom(zoom * factor, e.clientX, e.clientY, false);
        } else {
          panX -= e.deltaX;
          panY -= e.deltaY;
          renderTransform(false);
        }
      },
      { passive: false },
    );

    // Keyboard shortcuts (ignored when typing in search input)
    window.addEventListener('keydown', (e) => {
      const tag = (e.target && e.target.tagName) || '';
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;

      if (e.key === '+' || e.key === '=') {
        setZoom(zoom + 0.15, null, null, true);
      } else if (e.key === '-') {
        setZoom(zoom - 0.15, null, null, true);
      } else if (e.key === '0') {
        resetView();
      } else if (e.key === 'Escape') {
        clearSelection();
        closeDrawer();
      } else if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(e.key)) {
        const step = 64;
        if (e.key === 'ArrowUp') panY += step;
        if (e.key === 'ArrowDown') panY -= step;
        if (e.key === 'ArrowLeft') panX += step;
        if (e.key === 'ArrowRight') panX -= step;
        renderTransform(true);
      }
    });

    // -----------------------------------------------------------------------
    // Grid Toggle & Sticky Note Toggle
    // -----------------------------------------------------------------------
    const toolGrid = document.getElementById('toolGrid');
    if (toolGrid) {
      toolGrid.addEventListener('click', (e) => {
        e.stopPropagation();
        boardWrap.classList.toggle('no-grid');
        toolGrid.classList.toggle('active');
      });
    }

    const toolNotes = document.getElementById('toolNotes');
    const closeSticky = document.getElementById('closeSticky');
    function toggleSticky(e) {
      if (e) e.stopPropagation();
      if (!stickyNote) return;
      stickyNote.classList.toggle('hidden');
      const isOpen = !stickyNote.classList.contains('hidden');
      if (toolNotes) toolNotes.classList.toggle('active', isOpen);
    }
    if (toolNotes) toolNotes.addEventListener('click', toggleSticky);
    if (closeSticky) closeSticky.addEventListener('click', toggleSticky);
    if (stickyNote) stickyNote.addEventListener('pointerdown', (e) => e.stopPropagation());

    // -----------------------------------------------------------------------
    // Visual State: Role Filter + Selected Node Highlight
    // -----------------------------------------------------------------------
    function applyNodeHighlights() {
      nodes.forEach((n) => {
        const key = n.dataset.node;
        const info = nodeInfo[key];
        const roles = (info && info.roles) || [];

        const matchesRole = activeRole === 'ALL' || roles.includes(activeRole);
        if (selectedNodeKey) {
          n.classList.toggle('selected', key === selectedNodeKey);
          n.classList.toggle('dimmed', key !== selectedNodeKey);
        } else {
          n.classList.remove('selected');
          n.classList.toggle('dimmed', !matchesRole);
        }
      });
    }

    if (roleSelect) {
      roleSelect.addEventListener('change', () => {
        activeRole = roleSelect.value;
        roleSelect.classList.toggle('filtered', activeRole !== 'ALL');
        clearSelection();
      });
    }

    // -----------------------------------------------------------------------
    // Inspector & Deep-link Handling
    // -----------------------------------------------------------------------
    const isNativeDialog =
      inspector && typeof HTMLDialogElement !== 'undefined' && inspector instanceof HTMLDialogElement;

    function closeInspectorEl() {
      if (!inspector) return;
      if (isNativeDialog) {
        if (inspector.open) inspector.close();
      } else {
        inspector.classList.add('hidden');
      }
    }

    function openInspectorEl() {
      if (!inspector) return;
      if (isNativeDialog) {
        if (!inspector.open) inspector.showModal();
      } else {
        inspector.classList.remove('hidden');
      }
    }

    function clearSelection() {
      selectedNodeKey = null;
      closeInspectorEl();
      applyNodeHighlights();
    }

    function escapeHtml(value) {
      return String(value ?? '')
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;')
        .replace(/'/g, '&#39;');
    }

    const isHttpProtocol =
      window.location.protocol === 'http:' || window.location.protocol === 'https:';

    function normalizeBoardHref(href) {
      if (!isHttpProtocol) return href;
      return href.replace(/^index\.html(?=#|$)/, './');
    }

    function sanitizeRelativeOrHttpHref(rawHref) {
      const href = String(rawHref ?? '').trim();
      if (!href) return '#';
      if (/^(https?:\/\/[^\s"'<>]+|[a-zA-Z0-9._/-]+(?:#[a-zA-Z0-9_-]+)?)$/.test(href)) {
        return normalizeBoardHref(href);
      }
      return '#';
    }

    if (isHttpProtocol) {
      document.querySelectorAll('a[href="index.html"], a[href^="index.html#"]').forEach((link) => {
        const currentHref = link.getAttribute('href') || '';
        link.setAttribute('href', normalizeBoardHref(currentHref));
      });
    }

    function selectNode(key, updateHash = false) {
      const info = nodeInfo[key];
      if (!info || !inspector) return;

      selectedNodeKey = key;
      applyNodeHighlights();

      document.getElementById('inspTag').textContent = info.tag || '';
      document.getElementById('inspTitle').textContent = info.title || '';
      document.getElementById('inspDesc').textContent = info.desc || '';

      const rolesBox = document.getElementById('inspRoles');
      if (rolesBox) {
        const roles = info.roles || [];
        rolesBox.innerHTML = roles
          .map((r) => `<span class="role-chip" data-role="${escapeHtml(r)}">${escapeHtml(r)}</span>`)
          .join('');
        rolesBox.classList.toggle('hidden', roles.length === 0);
      }

      const rulesBox = document.getElementById('inspRules');
      if (rulesBox) {
        const rules = info.rules || [];
        rulesBox.innerHTML = rules.map((r) => `<div>• ${escapeHtml(r)}</div>`).join('');
        rulesBox.classList.toggle('hidden', rules.length === 0);
      }

      const actionsBox = document.getElementById('inspActions');
      const drillLink = document.getElementById('inspDrillLink');
      if (drillLink) {
        if (info.href) {
          drillLink.href = sanitizeRelativeOrHttpHref(info.href);
          drillLink.textContent = info.hrefLabel || 'Ver flujo detallado →';
          drillLink.classList.remove('hidden');
        } else {
          drillLink.classList.add('hidden');
        }
      }

      const copyBtn = document.getElementById('inspCopyLink');
      if (copyBtn) {
        copyBtn.textContent = 'Copiar enlace';
        copyBtn.onclick = (e) => {
          e.stopPropagation();
          const url = `${window.location.href.split('#')[0]}#${key}`;
          if (navigator.clipboard && navigator.clipboard.writeText) {
            navigator.clipboard.writeText(url).then(() => {
              copyBtn.textContent = '¡Enlace copiado!';
              setTimeout(() => {
                copyBtn.textContent = 'Copiar enlace';
              }, 1800);
            });
          } else {
            window.location.hash = key;
            copyBtn.textContent = 'Enlace en barra';
          }
        };
      }

      if (actionsBox) actionsBox.classList.remove('hidden');
      openInspectorEl();

      if (updateHash) {
        try {
          history.replaceState(null, '', `#${key}`);
        } catch (_) {
          // Ignore on restricted file:// contexts
        }
      }
    }

    nodes.forEach((node) => {
      node.addEventListener('dblclick', (e) => {
        const key = node.dataset.node;
        const info = nodeInfo[key];
        if (info && info.href) {
          const safeHref = sanitizeRelativeOrHttpHref(info.href);
          if (safeHref !== '#') {
            e.stopPropagation();
            window.location.href = safeHref;
          }
        }
      });
    });

    const closeInspector = document.getElementById('closeInspector');
    if (closeInspector) {
      closeInspector.addEventListener('click', (e) => {
        e.stopPropagation();
        clearSelection();
      });
    }
    if (inspector) {
      inspector.addEventListener('pointerdown', (e) => e.stopPropagation());
      inspector.addEventListener('click', (e) => e.stopPropagation());

      if (isNativeDialog) {
        inspector.addEventListener('close', () => {
          if (selectedNodeKey !== null) {
            selectedNodeKey = null;
            applyNodeHighlights();
          }
        });

        // Light-dismiss fallback for browsers without native closedby="any" support (e.g. Safari)
        if (!('closedBy' in HTMLDialogElement.prototype)) {
          const isOutside = (ev) => {
            const r = inspector.getBoundingClientRect();
            return (
              ev.clientX < r.left ||
              ev.clientX > r.right ||
              ev.clientY < r.top ||
              ev.clientY > r.bottom
            );
          };
          let pressedOutside = false;
          inspector.addEventListener('pointerdown', (ev) => {
            pressedOutside = isOutside(ev);
          });
          inspector.addEventListener('pointerup', (ev) => {
            if (pressedOutside && isOutside(ev)) {
              clearSelection();
            }
            pressedOutside = false;
          });
        }
      }
    }
    if (stickyNote) {
      stickyNote.addEventListener('click', (e) => e.stopPropagation());
    }

    // -----------------------------------------------------------------------
    // Dictionary Drawer (Glosario Buscable + Navegación entre Flujos)
    // -----------------------------------------------------------------------
    function renderDictionary(query = '') {
      const listEl = document.getElementById('dictionaryList');
      const navEl = document.getElementById('dictionaryModules');
      if (!listEl) return;

      const modules = window.ACTIO_MODULES || [];
      if (navEl && !navEl.dataset.ready) {
        navEl.innerHTML = modules
          .map(
            (m) =>
              `<a class="module-link-chip ${m.id === pageId ? 'current' : ''}" href="${escapeHtml(sanitizeRelativeOrHttpHref(m.href))}">${escapeHtml(m.label)}</a>`,
          )
          .join('');
        navEl.dataset.ready = '1';
      }

      const glossary = window.ACTIO_GLOSSARY || [];
      const q = query.trim().toLowerCase();
      const filtered = glossary.filter((item) => {
        if (!q) return true;
        return (
          item.term.toLowerCase().includes(q) ||
          item.summary.toLowerCase().includes(q) ||
          item.areas.some((a) => a.toLowerCase().includes(q)) ||
          item.pageLabel.toLowerCase().includes(q)
        );
      });

      if (filtered.length === 0) {
        listEl.innerHTML =
          '<div style="font-size:12.5px;color:#64748B;text-align:center;padding:24px 8px;">No se encontraron términos para esa búsqueda.</div>';
        return;
      }

      const currentFile = window.location.pathname.split('/').pop() || 'index.html';

      listEl.innerHTML = filtered
        .map((item) => {
          const isSamePage =
            item.page === currentFile ||
            (pageId === 'index' && item.page === 'index.html') ||
            (pageId === 'm1' && item.page === '01-maestros.html') ||
            (pageId === 'm2' && item.page === '02-cotizaciones.html');

          const chips = item.areas
            .map((a) => `<span class="role-chip" data-role="${escapeHtml(a)}">${escapeHtml(a)}</span>`)
            .join('');

          const safeJumpTarget = sanitizeRelativeOrHttpHref(`${item.page}#${item.nodeId}`);
          const jumpHtml = isSamePage
            ? `<button type="button" class="glossary-jump" data-jump-node="${escapeHtml(item.nodeId)}">Ver aquí →</button>`
            : `<a class="glossary-jump" href="${escapeHtml(safeJumpTarget)}">Ir a ${escapeHtml(item.pageLabel)} →</a>`;

          return `
            <article class="glossary-item">
              <div class="glossary-item-top">
                <div class="glossary-term">${escapeHtml(item.term)}</div>
              </div>
              <p class="glossary-summary">${escapeHtml(item.summary)}</p>
              <div class="glossary-footer">
                <div style="display:flex;gap:4px;flex-wrap:wrap;">${chips}</div>
                ${jumpHtml}
              </div>
            </article>
          `;
        })
        .join('');

      listEl.querySelectorAll('[data-jump-node]').forEach((btn) => {
        btn.addEventListener('click', () => {
          const targetNode = btn.getAttribute('data-jump-node');
          closeDrawer();
          resetView();
          selectNode(targetNode, true);
        });
      });
    }

    function openDrawer() {
      if (!drawer) return;
      renderDictionary(document.getElementById('dictionarySearch')?.value || '');
      drawer.classList.remove('hidden');
      if (dictBtn) dictBtn.classList.add('active');
      const toolDict = document.getElementById('toolDict');
      if (toolDict) toolDict.classList.add('active');
      setTimeout(() => document.getElementById('dictionarySearch')?.focus(), 50);
    }

    function closeDrawer() {
      if (!drawer) return;
      drawer.classList.add('hidden');
      if (dictBtn) dictBtn.classList.remove('active');
      const toolDict = document.getElementById('toolDict');
      if (toolDict) toolDict.classList.remove('active');
    }

    if (dictBtn) {
      dictBtn.addEventListener('click', (e) => {
        e.stopPropagation();
        if (drawer && drawer.classList.contains('hidden')) openDrawer();
        else closeDrawer();
      });
    }
    const toolDict = document.getElementById('toolDict');
    if (toolDict) {
      toolDict.addEventListener('click', (e) => {
        e.stopPropagation();
        if (drawer && drawer.classList.contains('hidden')) openDrawer();
        else closeDrawer();
      });
    }
    const closeDictBtn = document.getElementById('closeDictionary');
    if (closeDictBtn) closeDictBtn.addEventListener('click', closeDrawer);
    if (drawer) drawer.addEventListener('pointerdown', (e) => e.stopPropagation());

    const dictSearch = document.getElementById('dictionarySearch');
    if (dictSearch) {
      dictSearch.addEventListener('input', (e) => renderDictionary(e.target.value));
    }

    // -----------------------------------------------------------------------
    // Exportar PNG 2x (100% offline desde el SVG)
    // -----------------------------------------------------------------------
    const toolExport = document.getElementById('toolExport');
    if (toolExport) {
      toolExport.addEventListener('click', (e) => {
        e.stopPropagation();
        const prevSelected = selectedNodeKey;
        clearSelection();
        const svgEl = document.getElementById('flowchartSvg');
        if (!svgEl) return;

        const vb = (svgEl.getAttribute('viewBox') || '0 0 1400 720').split(/\s+/).map(Number);
        const w = vb[2] || 1400;
        const h = vb[3] || 720;

        const clone = svgEl.cloneNode(true);
        clone.setAttribute('width', String(w));
        clone.setAttribute('height', String(h));

        const bg = document.createElementNS('http://www.w3.org/2000/svg', 'rect');
        bg.setAttribute('width', String(w));
        bg.setAttribute('height', String(h));
        bg.setAttribute('fill', '#F6F8FC');
        clone.insertBefore(bg, clone.firstChild);

        const serializer = new XMLSerializer();
        const source = serializer.serializeToString(clone);
        const blob = new Blob([source], { type: 'image/svg+xml;charset=utf-8' });
        const url = URL.createObjectURL(blob);
        const img = new Image();
        img.onload = () => {
          const canvas = document.createElement('canvas');
          canvas.width = w * 2;
          canvas.height = h * 2;
          const ctx = canvas.getContext('2d');
          ctx.scale(2, 2);
          ctx.drawImage(img, 0, 0);
          URL.revokeObjectURL(url);
          const link = document.createElement('a');
          link.download = exportFilename;
          link.href = canvas.toDataURL('image/png');
          link.click();
          if (prevSelected) selectNode(prevSelected, false);
        };
        img.src = url;
      });
    }

    // -----------------------------------------------------------------------
    // Auto-select node from URL hash (#nodeId) on initial load
    // -----------------------------------------------------------------------
    const initialHash = (window.location.hash || '').replace(/^#/, '');
    if (initialHash && nodeInfo[initialHash]) {
      setTimeout(() => selectNode(initialHash, false), 120);
    }
  }

  window.ActioMiroBoard = { init: initMiroBoard };
})();
