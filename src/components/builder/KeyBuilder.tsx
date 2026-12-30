import React, { useState, useEffect, useRef, useCallback } from 'react';
import { useAppContext } from '../../context/AppContext';
import { Icon } from '../common/Icon';
import { ConfirmModal, Modal, BuilderMetadataModal, BuilderMediaEditModal } from '../modals';
import type { DraftKeyData, Media } from '../../types';
import { BuilderFeaturesTab } from './BuilderFeaturesTab';
import { BuilderEntitiesTab } from './BuilderEntitiesTab';
import { BuilderScoringTab } from './BuilderScoringTab';
import { Header, Sidebar, type SidebarAction } from '../layout';
import { useSwipe } from '../../hooks';
import { generateId } from '../../utils/builderUtils';
import { saveJsonFile } from '../../utils/fileUtils';
import { buildFeatureNameToIdMap, mergeDraftEntity, mergeDraftFeature } from '../../utils/draftMergeUtils';

interface KeyBuilderProps {
  onExit: () => void;
  initialData?: DraftKeyData;
  builderStateRef?: React.MutableRefObject<{
    history: DraftKeyData[];
    historyIndex: number;
    savedHistoryIndex: number;
  }>;
  onChange?: (draft: DraftKeyData) => void;
  onTestKey?: (draft: DraftKeyData) => void;
  onNewKey?: () => void;
}

export const KeyBuilder: React.FC<KeyBuilderProps> = ({ onExit, initialData, builderStateRef, onChange, onTestKey, onNewKey }) => {
  const appContext = useAppContext();
  const { t, triggerOpenNativeJson, isAiPanelVisible, setAiPanelVisible, openPreferences, addToast, lang } = appContext;
  const isRtl = lang === 'ar' || lang === 'he';
  const [activeTab, setActiveTab] = useState<'features' | 'entities' | 'scoring'>('features');
  const [showMetadataModal, setShowMetadataModal] = useState(false);
  const [isSidebarOpen, setSidebarOpen] = useState(false);
  const [isMobile, setIsMobile] = useState(() => typeof window !== 'undefined' ? window.innerWidth < 768 : false);

  const tabBgRef = useRef<HTMLDivElement>(null);
  const featuresBtnRef = useRef<HTMLButtonElement>(null);
  const scoringBtnRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    const handleResize = () => setIsMobile(window.innerWidth < 768);
    window.addEventListener('resize', handleResize);
    return () => window.removeEventListener('resize', handleResize);
  }, []);

  const getInitialDraft = () => {
    if (initialData) return initialData;
    return { title: t('kbNewIdentKey' as any) || 'New Identification Key', authors: '', description: '', features: [], entities: [] };
  };

  const [historyState, setHistoryState] = useState<{
    history: DraftKeyData[];
    historyIndex: number;
    savedHistoryIndex: number;
  }>(() => {
    if (builderStateRef?.current?.history.length) {
      return {
        history: builderStateRef.current.history,
        historyIndex: builderStateRef.current.historyIndex,
        savedHistoryIndex: builderStateRef.current.savedHistoryIndex || 0
      };
    }
    return {
      history: [getInitialDraft()],
      historyIndex: 0,
      savedHistoryIndex: 0
    };
  });

  const history = historyState.history;
  const historyIndex = historyState.historyIndex;
  const savedHistoryIndex = historyState.savedHistoryIndex;
  const [keyPromptMode, setKeyPromptMode] = useState<'new' | 'open' | null>(null);
  const [cachedKeyPromptMode, setCachedKeyPromptMode] = useState<'new' | 'open' | null>(null);

  useEffect(() => {
    if (keyPromptMode) setCachedKeyPromptMode(keyPromptMode);
  }, [keyPromptMode]);

  const lastProcessedInitialData = useRef(initialData);

  const draftKey = history[historyIndex] || { title: '', authors: '', description: '', features: [], entities: [] };
  const draftKeyRef = useRef(draftKey);
  draftKeyRef.current = draftKey;

  useEffect(() => {
    if (initialData && initialData !== lastProcessedInitialData.current) {
      lastProcessedInitialData.current = initialData;
      if (initialData !== draftKeyRef.current) {
        setHistoryState({
          history: [initialData],
          historyIndex: 0,
          savedHistoryIndex: 0
        });
        setActiveTab('features');
        setSelectedFeatureId(null);
        setSelectedEntityId(null);
      }
    }
  }, [initialData]);

  useEffect(() => {
    if (builderStateRef) {
      builderStateRef.current = { history, historyIndex, savedHistoryIndex };
    }
  }, [history, historyIndex, savedHistoryIndex, builderStateRef]);

  useEffect(() => {
    onChange?.(draftKey);
  }, [draftKey, onChange]);

  const isUnsaved = historyIndex !== savedHistoryIndex;

  useEffect(() => {
    try {
      localStorage.setItem('draftHasUnsavedChanges', String(isUnsaved));
    } catch (e) { }

    const handleBeforeUnload = (e: BeforeUnloadEvent) => {
      if (isUnsaved) {
        e.preventDefault();
        e.returnValue = '';
      }
    };
    window.addEventListener('beforeunload', handleBeforeUnload);
    return () => window.removeEventListener('beforeunload', handleBeforeUnload);
  }, [isUnsaved]);

  const updateDraftKey = useCallback((updater: (prev: DraftKeyData) => DraftKeyData) => {
    setHistoryState(prevState => {
      const currentDraft = prevState.history[prevState.historyIndex] || { title: '', authors: '', description: '', features: [], entities: [] };
      const nextState = updater(currentDraft);
      const newHistory = prevState.history.slice(0, Math.max(0, prevState.historyIndex) + 1);
      newHistory.push(nextState);
      let newSavedIndex = prevState.savedHistoryIndex;
      if (newHistory.length > 50) {
        newHistory.shift();
        newSavedIndex--;
      }
      return {
        history: newHistory,
        historyIndex: newHistory.length - 1,
        savedHistoryIndex: newSavedIndex
      };
    });
  }, []);

  useEffect(() => {
    const handleUndoHistory = () => {
      setHistoryState(prev => prev.historyIndex > 0 ? { ...prev, historyIndex: prev.historyIndex - 1 } : prev);
    };
    const handleRestoreSnapshot = (e: any) => {
      const snapshot = e.detail;
      updateDraftKey(() => snapshot);
    };
    window.addEventListener('undo-builder-history', handleUndoHistory);
    window.addEventListener('restore-builder-snapshot', handleRestoreSnapshot);
    return () => {
      window.removeEventListener('undo-builder-history', handleUndoHistory);
      window.removeEventListener('restore-builder-snapshot', handleRestoreSnapshot);
    };
  }, [updateDraftKey]);

  useEffect(() => {
    const updateSlider = () => {
      const activeBtn = ['features', 'entities'].includes(activeTab) ? featuresBtnRef.current : scoringBtnRef.current;
      if (activeBtn && tabBgRef.current) {
        tabBgRef.current.style.width = `${activeBtn.offsetWidth}px`;
        tabBgRef.current.style.transform = `translateX(${activeBtn.offsetLeft}px)`;
      }
    };
    updateSlider();
    const timer = setTimeout(updateSlider, 100);
    window.addEventListener('resize', updateSlider);
    return () => { clearTimeout(timer); window.removeEventListener('resize', updateSlider); };
  }, [activeTab, t]);

  useEffect(() => {
    const handleAddFeature = (e: any) => {
      const f = e.detail;
      updateDraftKey(prev => ({ ...prev, features: mergeDraftFeature(prev.features, f, t) }));
    };

    const handleAddEntity = (e: any) => {
      const ent = e.detail;
      updateDraftKey(prev => {
        const nameToIdMap = buildFeatureNameToIdMap(prev.features);
        return { ...prev, entities: mergeDraftEntity(prev.entities, ent, nameToIdMap, prev.features) };
      });
    };

    const handleAddAllItems = (e: any) => {
      const { features = [], entities = [] } = e.detail;
      updateDraftKey(prev => {
        let nextFeatures = [...prev.features];
        features.forEach((f: any) => {
          nextFeatures = mergeDraftFeature(nextFeatures, f, t);
        });

        const nameToIdMap = buildFeatureNameToIdMap(nextFeatures);

        let nextEntities = [...prev.entities];
        entities.forEach((ent: any) => {
          nextEntities = mergeDraftEntity(nextEntities, ent, nameToIdMap, nextFeatures);
        });

        return { ...prev, features: nextFeatures, entities: nextEntities };
      });
    };

    const handleRemoveFeature = (e: any) => {
      const f = e.detail;
      updateDraftKey(prev => {
        const feature = prev.features.find(xf => f.id ? xf.id === f.id : xf.name === f.name);
        if (!feature) return prev;
        return {
          ...prev,
          features: prev.features.filter(xf => xf.id !== feature.id),
          entities: prev.entities.map(ent => {
            const nextScores = { ...ent.scores };
            delete nextScores[feature.id];
            feature.states?.forEach((s: any) => delete nextScores[s.id]);
            return { ...ent, scores: nextScores };
          })
        };
      });
    };

    const handleRemoveEntity = (e: any) => {
      const ent = e.detail;
      updateDraftKey(prev => {
        const existingEnt = prev.entities.find(xe => ent.id ? xe.id === ent.id : xe.name === ent.name);
        if (!existingEnt) return prev;
        return {
          ...prev,
          entities: prev.entities.filter(xe => xe.id !== existingEnt.id)
        };
      });
    };

    window.addEventListener('add-draft-feature', handleAddFeature);
    window.addEventListener('add-draft-entity', handleAddEntity);
    window.addEventListener('add-all-draft-items', handleAddAllItems);
    window.addEventListener('remove-draft-feature', handleRemoveFeature);
    window.addEventListener('remove-draft-entity', handleRemoveEntity);
    return () => {
      window.removeEventListener('add-draft-feature', handleAddFeature);
      window.removeEventListener('add-draft-entity', handleAddEntity);
      window.removeEventListener('add-all-draft-items', handleAddAllItems);
      window.removeEventListener('remove-draft-feature', handleRemoveFeature);
      window.removeEventListener('remove-draft-entity', handleRemoveEntity);
    };
  }, [t, updateDraftKey]);

  const undo = () => {
    setHistoryState(prev => prev.historyIndex > 0 ? { ...prev, historyIndex: prev.historyIndex - 1 } : prev);
  };
  const redo = () => {
    setHistoryState(prev => prev.historyIndex < prev.history.length - 1 ? { ...prev, historyIndex: prev.historyIndex + 1 } : prev);
  };

  const [selectedFeatureId, setSelectedFeatureId] = useState<string | null>(null);
  const [selectedEntityId, setSelectedEntityId] = useState<string | null>(null);
  const [draggedMedia, setDraggedMedia] = useState<{ type: 'feature' | 'entity' | 'state', itemId: string, stateId?: string, index: number } | null>(null);
  const [editingMedia, setEditingMedia] = useState<{
    type: 'feature' | 'entity' | 'state',
    itemId: string,
    stateId?: string,
    mediaIndex: number,
    mediaObj?: Media,
    onUpdate?: (updates: Partial<Media>) => void
  } | null>(null);
  const [draggedItem, setDraggedItem] = useState<{ type: 'feature' | 'entity' | 'state', id: string, parentId?: string } | null>(null);
  const [dragOverId, setDragOverId] = useState<string | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<{ type: 'feature' | 'state' | 'entity' | 'featureMedia' | 'stateMedia' | 'entityMedia', id: string, parentId?: string, mediaIndex?: number } | null>(null);
  const [collapsedFeatures, setCollapsedFeatures] = useState<Set<string>>(new Set());
  const [collapsedEntities, setCollapsedEntities] = useState<Set<string>>(new Set());

  const offsetIndex = isMobile ? (activeTab === 'features' ? 0 : activeTab === 'entities' ? 1 : 2) : (activeTab === 'scoring' ? 1 : 0);

  const { swipeOffset, isSwiping, handleTouchStart, handleTouchMove, handleTouchEnd, handleTouchCancel } = useSwipe(
    () => {
      if (isRtl) {
        if (activeTab === 'scoring') setActiveTab('entities');
        else if (activeTab === 'entities') setActiveTab('features');
      } else {
        if (activeTab === 'features') setActiveTab('entities');
        else if (activeTab === 'entities') setActiveTab('scoring');
      }
    },
    () => {
      if (isRtl) {
        if (activeTab === 'features') setActiveTab('entities');
        else if (activeTab === 'entities') setActiveTab('scoring');
      } else {
        if (activeTab === 'scoring') setActiveTab('entities');
        else if (activeTab === 'entities') setActiveTab('features');
      }
    },
    isRtl ? activeTab === 'scoring' : activeTab === 'features',
    isRtl ? activeTab === 'features' : activeTab === 'scoring'
  );

  const validateDraftKey = (draft: DraftKeyData): boolean => {
    if (!draft.title || draft.title.trim() === '') {
      return false;
    }
    for (const f of draft.features) {
      if (!f.name || f.name.trim() === '') {
        return false;
      }
      if (f.states) {
        for (const s of f.states) {
          if (!s.name || s.name.trim() === '') {
            return false;
          }
        }
      }
    }
    for (const e of draft.entities) {
      if (!e.name || e.name.trim() === '') {
        return false;
      }
    }
    return true;
  };

  const exportJson = async (): Promise<boolean> => {
    if (!validateDraftKey(draftKey)) {
      appContext.addToast(appContext.t('errValidationFailed'));
      return false;
    }
    const fileName = `${draftKey.title.replace(/[^a-z0-9]/gi, '_').toLowerCase() || 'draft_key'}.json`;
    const saved = await saveJsonFile(fileName, draftKey);
    if (saved) {
      setHistoryState(prev => ({ ...prev, savedHistoryIndex: prev.historyIndex }));
      addToast(t('kbKeySaved' as any));
    }
    return saved;
  };

  const updateFeatureMedia = (featureId: string, index: number, updates: Partial<Media>) => {
    updateDraftKey(prev => ({
      ...prev,
      features: prev.features.map(f => {
        if (f.id === featureId && f.media) {
          const newMedia = [...f.media];
          newMedia[index] = { ...newMedia[index], ...updates };
          return { ...f, media: newMedia };
        }
        return f;
      })
    }));
  };

  const updateEntityMedia = (entityId: string, index: number, updates: Partial<Media>) => {
    updateDraftKey(prev => ({
      ...prev,
      entities: prev.entities.map(e => {
        if (e.id === entityId && e.media) {
          const newMedia = [...e.media];
          newMedia[index] = { ...newMedia[index], ...updates };
          return { ...e, media: newMedia };
        }
        return e;
      })
    }));
  };

  const updateStateMedia = (featureId: string, stateId: string, index: number, updates: Partial<Media>) => {
    updateDraftKey(prev => ({
      ...prev,
      features: prev.features.map(f => {
        if (f.id === featureId) {
          return {
            ...f,
            states: f.states.map(s => {
              if (s.id === stateId && s.media) {
                const newMedia = [...s.media];
                newMedia[index] = { ...newMedia[index], ...updates };
                return { ...s, media: newMedia };
              }
              return s;
            })
          };
        }
        return f;
      })
    }));
  };

  const handleCreateNew = () => {
    const newDraft = { title: t('kbNewIdentKey' as any) || 'New Identification Key', authors: '', description: '', features: [], entities: [] };
    setHistoryState({
      history: [newDraft],
      historyIndex: 0,
      savedHistoryIndex: 0
    });
    setActiveTab('features');
    setSelectedFeatureId(null);
    setSelectedEntityId(null);
    try {
      localStorage.setItem('draftHasUnsavedChanges', 'false');
    } catch (e) { }
    onNewKey?.();
  };

  const handleConfirmPrompt = () => {
    if (keyPromptMode === 'new') {
      handleCreateNew();
    } else if (keyPromptMode === 'open') {
      triggerOpenNativeJson();
    }
    setKeyPromptMode(null);
  };

  const toggleFeatureCollapse = useCallback((id: string) => {
    setCollapsedFeatures(prev => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  }, []);

  const toggleEntityCollapse = useCallback((id: string) => {
    setCollapsedEntities(prev => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  }, []);

  const confirmDelete = () => {
    if (!deleteTarget) return;
    if (deleteTarget.type === 'feature') deleteFeature(deleteTarget.id);
    else if (deleteTarget.type === 'state') deleteState(deleteTarget.parentId!, deleteTarget.id);
    else if (deleteTarget.type === 'entity') deleteEntity(deleteTarget.id);
    else if (deleteTarget.type === 'featureMedia') deleteFeatureMedia(deleteTarget.id, deleteTarget.mediaIndex!);
    else if (deleteTarget.type === 'stateMedia') deleteStateMedia(deleteTarget.parentId!, deleteTarget.id, deleteTarget.mediaIndex!);
    else if (deleteTarget.type === 'entityMedia') deleteEntityMedia(deleteTarget.id, deleteTarget.mediaIndex!);
    setDeleteTarget(null);
  };

  const deleteFeatureMedia = (featureId: string, index: number) => {
    updateDraftKey(prev => ({
      ...prev,
      features: prev.features.map(f => f.id === featureId && f.media ? { ...f, media: f.media.filter((_, i) => i !== index) } : f)
    }));
  };

  const deleteStateMedia = (featureId: string, stateId: string, index: number) => {
    updateDraftKey(prev => ({
      ...prev,
      features: prev.features.map(f => f.id === featureId ? {
        ...f, states: f.states.map(s => s.id === stateId && s.media ? { ...s, media: s.media.filter((_, i) => i !== index) } : s)
      } : f)
    }));
  };

  const deleteEntityMedia = (entityId: string, index: number) => {
    updateDraftKey(prev => ({
      ...prev,
      entities: prev.entities.map(e => e.id === entityId && e.media ? { ...e, media: e.media.filter((_, i) => i !== index) } : e)
    }));
  };

  const deleteFeature = (id: string) => {
    const featureToDelete = draftKey.features.find(f => f.id === id);
    updateDraftKey(prev => {
      const newFeatures = prev.features.filter(f => f.id !== id).map(f => f.parentId === id ? { ...f, parentId: undefined } : f);
      return {
        ...prev,
        features: newFeatures,
        entities: prev.entities.map(e => {
          const newScores = { ...e.scores };
          const feature = prev.features.find(f => f.id === id);
          if (feature) {
            delete newScores[feature.id];
            feature.states.forEach(s => delete newScores[s.id]);
          }
          return { ...e, scores: newScores };
        })
      };
    });
    if (selectedFeatureId === id || featureToDelete?.states.some(s => s.id === selectedFeatureId)) {
      setSelectedFeatureId(null);
    }
    const featureName = featureToDelete?.name || t('kbUnnamedFeature');
    addToast(t('kbFeatureDeleted' as any).replace('{name}', featureName));
    if (featureToDelete?.states?.length) {
      featureToDelete.states.forEach(s => {
        const stateName = s.name || t('kbStateName' as any) || 'Unnamed State';
        addToast(t('kbStateDeleted' as any).replace('{name}', stateName));
      });
    }
  };

  const deleteState = (featureId: string, stateId: string) => {
    const parentFeature = draftKey.features.find(f => f.id === featureId);
    const stateToDelete = parentFeature?.states.find(s => s.id === stateId);
    const stateName = stateToDelete?.name || t('kbStateName' as any) || 'Unnamed State';
    updateDraftKey(prev => ({
      ...prev,
      features: prev.features.map(f => {
        if (f.id === featureId) {
          return { ...f, states: f.states.filter(s => s.id !== stateId) };
        }
        return f;
      }),
      entities: prev.entities.map(e => {
        const newScores = { ...e.scores };
        delete newScores[stateId];
        return { ...e, scores: newScores };
      })
    }));
    if (selectedFeatureId === stateId) setSelectedFeatureId(null);
    addToast(t('kbStateDeleted' as any).replace('{name}', stateName));
  };

  const deleteEntity = (id: string) => {
    const entityToDelete = draftKey.entities.find(e => e.id === id);
    const entityName = entityToDelete?.name || t('kbUnnamedEntity');
    updateDraftKey(prev => ({
      ...prev,
      entities: prev.entities.filter(e => e.id !== id).map(e => e.parentId === id ? { ...e, parentId: undefined } : e)
    }));
    if (selectedEntityId === id) setSelectedEntityId(null);
    addToast(t('kbEntityDeleted' as any).replace('{name}', entityName));
  };

  const lastDeleteTargetRef = useRef(deleteTarget);
  if (deleteTarget) lastDeleteTargetRef.current = deleteTarget;
  const displayDeleteTarget = deleteTarget || lastDeleteTargetRef.current;

  const deleteTargetName = displayDeleteTarget ? (
    displayDeleteTarget.type === 'feature'
      ? (draftKey.features.find(f => f.id === displayDeleteTarget.id)?.name || t('kbUnnamedFeature'))
      : displayDeleteTarget.type === 'state'
        ? (draftKey.features.find(f => f.id === displayDeleteTarget.parentId)?.states.find(s => s.id === displayDeleteTarget.id)?.name || t('kbStateName' as any) || 'Unnamed State')
        : displayDeleteTarget.type === 'entity'
          ? (draftKey.entities.find(e => e.id === displayDeleteTarget.id)?.name || t('kbUnnamedEntity'))
          : null
  ) : null;

  const deleteModalTitle = deleteTargetName !== null
    ? `${t('kbDelete')} "${deleteTargetName}"`
    : t('kbDelete');

  const deleteFeatureStatesCount = deleteTarget?.type === 'feature'
    ? (draftKey.features.find(f => f.id === deleteTarget.id)?.states?.length || 0)
    : 0;

  const activeEditingMedia = editingMedia ? (
    editingMedia.mediaObj || (
      editingMedia.type === 'feature' ? draftKey.features.find(f => f.id === editingMedia.itemId)?.media?.[editingMedia.mediaIndex] :
        editingMedia.type === 'entity' ? draftKey.entities.find(e => e.id === editingMedia.itemId)?.media?.[editingMedia.mediaIndex] :
          draftKey.features.find(f => f.id === editingMedia.itemId)?.states.find(s => s.id === editingMedia.stateId)?.media?.[editingMedia.mediaIndex]
    )
  ) : null;

  const handleUpdateMedia = (updates: Partial<Media>) => {
    if (!editingMedia) return;
    if (editingMedia.onUpdate) {
      editingMedia.onUpdate(updates);
      if (editingMedia.mediaObj) {
        setEditingMedia(prev => prev && prev.mediaObj ? { ...prev, mediaObj: { ...prev.mediaObj, ...updates } } : prev);
      }
    } else {
      if (editingMedia.type === 'feature') {
        updateFeatureMedia(editingMedia.itemId, editingMedia.mediaIndex, updates);
      } else if (editingMedia.type === 'entity') {
        updateEntityMedia(editingMedia.itemId, editingMedia.mediaIndex, updates);
      } else if (editingMedia.type === 'state' && editingMedia.stateId) {
        updateStateMedia(editingMedia.itemId, editingMedia.stateId, editingMedia.mediaIndex, updates);
      }
    }
  };

  const handleRequestNewKey = () => {
    if (isUnsaved) {
      setKeyPromptMode('new');
    } else {
      handleCreateNew();
    }
  };

  const handleRequestOpenKey = () => {
    if (isUnsaved) {
      setKeyPromptMode('open');
    } else {
      triggerOpenNativeJson();
    }
  };

  const ActionButton = ({ onClick, disabled, title, icon, iconClass = '' }: any) => (
    <button onClick={onClick} disabled={disabled} title={title} className="p-2 rounded-full transition-all duration-300 opacity-90 hover:opacity-100 hover:bg-hover-bg/80 cursor-pointer shadow-sm border border-transparent dark:border-white/10 hover:border-black/10 dark:hover:border-white/20 hover:shadow-md flex items-center justify-center shrink-0 disabled:opacity-30 disabled:cursor-not-allowed">
      <Icon name={icon} size={24} className={`opacity-80 ${iconClass}`} />
    </button>
  );

  const builderLeftActions = (
    <>
      <ActionButton onClick={handleRequestNewKey} title={t('kbNewKey' as any)} icon="File" />
      <ActionButton onClick={handleRequestOpenKey} title={t('openNativeKey')} icon="FolderOpen" />
      <ActionButton onClick={exportJson} title={t('exportJson')} icon="Save" />
      <ActionButton onClick={() => setShowMetadataModal(true)} title={t('keyInfo')} icon="Info" />
      <ActionButton onClick={() => {
        if (!validateDraftKey(draftKey)) {
          appContext.addToast(appContext.t('errValidationFailed'));
          return;
        }
        onTestKey?.(draftKey);
      }} title={t('kbTestKey' as any)} icon="Play" iconClass="text-accent" />
      <ActionButton onClick={openPreferences} title={t('preferences')} icon="Settings2" />
      <div className="w-px h-6 bg-border mx-1 opacity-50" />
      <ActionButton onClick={undo} disabled={historyIndex <= 0} title={t('kbUndo')} icon="Undo" />
      <ActionButton onClick={redo} disabled={historyIndex >= history.length - 1} title={t('kbRedo')} icon="Redo" />
    </>
  );

  const builderCenterContent = (
    <div
      className="flex items-center gap-2 z-10 shrink-0 xl:absolute xl:left-1/2 xl:-translate-x-1/2 transition-all duration-300"
    >
      <div className="hidden md:flex relative items-center bg-black/5 dark:bg-white/5 p-1 rounded-full border border-black/5 dark:border-white/5 shadow-inner">
        <div ref={tabBgRef} className="absolute left-0 top-1 bottom-1 bg-panel-bg rounded-full shadow-sm transition-all duration-300 ease-out pointer-events-none" />
        <button
          ref={featuresBtnRef}
          onClick={() => setActiveTab('features')}
          title={`${t('kbFeatures')} & ${t('kbEntities')}`}
          className={`relative z-10 flex items-center justify-center w-14 py-1.5 rounded-full transition-colors duration-300 cursor-pointer shrink-0 ${['features', 'entities'].includes(activeTab) ? 'text-accent' : 'text-gray-500 hover:text-text'}`}
        >
          <Icon name="ListTree" size={20} />
        </button>
        <button
          ref={scoringBtnRef}
          onClick={() => setActiveTab('scoring')}
          title={t('kbScoring')}
          className={`relative z-10 flex items-center justify-center w-14 py-1.5 rounded-full transition-colors duration-300 cursor-pointer shrink-0 ${activeTab === 'scoring' ? 'text-accent' : 'text-gray-500 hover:text-text'}`}
        >
          <Icon name="Target" size={20} />
        </button>
      </div>
      <div className="flex md:hidden items-center gap-1">
        <ActionButton onClick={undo} disabled={historyIndex <= 0} title={t('kbUndo')} icon="Undo" />
        <ActionButton onClick={redo} disabled={historyIndex >= history.length - 1} title={t('kbRedo')} icon="Redo" />
      </div>
    </div>
  );

  const sidebarActions: SidebarAction[] = [
    { icon: 'File', label: t('kbNewKey' as any), onClick: handleRequestNewKey },
    { icon: 'FolderOpen', label: t('openNativeKey'), onClick: handleRequestOpenKey },
    { icon: 'Save', label: t('exportJson'), onClick: exportJson },
    { icon: 'Info', label: t('keyInfo'), onClick: () => setShowMetadataModal(true) },
    { icon: 'Play', label: t('kbTestKey' as any), onClick: () => {
      if (!validateDraftKey(draftKey)) {
        appContext.addToast(appContext.t('errValidationFailed'));
        return;
      }
      onTestKey?.(draftKey);
    }, iconClass: 'text-accent' }
  ];

  const isModalOpen = !!selectedFeatureId || !!selectedEntityId || showMetadataModal || !!deleteTarget || !!editingMedia || !!keyPromptMode;
  const disableSwipe = !!draggedItem || !!draggedMedia || isModalOpen;

  return (
    <div className="flex flex-col h-full w-full bg-bg">
      {/* Mobile Sidebar - wrapped to control visibility and prevent shadow bleed */}
      <div className={`transition-all duration-300 ${isSidebarOpen ? 'visible' : 'invisible'} relative z-50`}>
        <Sidebar isOpen={isSidebarOpen} onClose={() => setSidebarOpen(false)} onExit={onExit} actions={sidebarActions} />
      </div>

      <Header
        isSidebarOpen={isSidebarOpen}
        setSidebarOpen={setSidebarOpen}
        leftActions={builderLeftActions}
        centerContent={builderCenterContent}
        onLogoClick={onExit}
      />

      <div className="flex flex-col grow min-h-0 md:overflow-hidden">
        <div className="flex flex-row grow min-h-0 md:overflow-hidden p-0 md:p-4 gap-0 md:gap-4">

          {/* Builder Main Content */}
          <div
            className="flex grow flex-col relative min-w-0 min-h-0"
            onTouchStart={disableSwipe ? undefined : handleTouchStart}
            onTouchMove={disableSwipe ? undefined : handleTouchMove}
            onTouchEnd={disableSwipe ? undefined : handleTouchEnd}
            onTouchCancel={disableSwipe ? undefined : handleTouchCancel}
          >
            <div className={`builder-mobile-view ${isSwiping ? 'is-swiping' : ''}`} style={{ '--mobile-tab-offset': isRtl ? `${offsetIndex * 100}%` : `-${offsetIndex * 100}%`, '--swipe-offset': `${swipeOffset}px`, touchAction: activeTab === 'scoring' ? 'auto' : undefined, willChange: 'auto' } as React.CSSProperties}>

              {!isMobile ? (
                <div className={`builder-panel ${['features', 'entities'].includes(activeTab) ? 'active' : ''}`} style={{ willChange: 'auto' }}>
                  {/* Desktop Combined Features & Entities */}
                  <div className="w-full h-full flex flex-row gap-4 min-w-0 min-h-0">
                    <div className="w-1/2 h-full flex flex-col bg-panel-bg border border-white/20 dark:border-white/10 rounded-3xl shadow-sm md:shadow-lg overflow-hidden min-w-0 min-h-0">
                      <BuilderFeaturesTab
                        draftKey={draftKey} updateDraftKey={updateDraftKey} t={t as any}
                        addToast={addToast}
                        selectedFeatureId={selectedFeatureId} setSelectedFeatureId={setSelectedFeatureId}
                        collapsedFeatures={collapsedFeatures} toggleFeatureCollapse={toggleFeatureCollapse}
                        setCollapsedFeatures={setCollapsedFeatures}
                        draggedItem={draggedItem} setDraggedItem={setDraggedItem}
                        dragOverId={dragOverId} setDragOverId={setDragOverId}
                        draggedMedia={draggedMedia} setDraggedMedia={setDraggedMedia}
                        setEditingMedia={setEditingMedia} setDeleteTarget={setDeleteTarget}
                        isSwiping={isSwiping}
                      />
                    </div>
                    <div className="w-1/2 h-full flex flex-col bg-panel-bg border border-white/20 dark:border-white/10 rounded-3xl shadow-sm md:shadow-lg overflow-hidden min-w-0 min-h-0">
                      <BuilderEntitiesTab
                        draftKey={draftKey} updateDraftKey={updateDraftKey} t={t as any}
                        addToast={addToast}
                        selectedEntityId={selectedEntityId} setSelectedEntityId={setSelectedEntityId}
                        collapsedEntities={collapsedEntities} toggleEntityCollapse={toggleEntityCollapse}
                        setCollapsedEntities={setCollapsedEntities}
                        draggedItem={draggedItem} setDraggedItem={setDraggedItem}
                        dragOverId={dragOverId} setDragOverId={setDragOverId}
                        draggedMedia={draggedMedia} setDraggedMedia={setDraggedMedia}
                        setEditingMedia={setEditingMedia} setDeleteTarget={setDeleteTarget}
                        isSwiping={isSwiping}
                      />
                    </div>
                  </div>
                </div>
              ) : (
                <>
                  {/* Mobile Separated Features */}
                  <div className={`builder-panel ${activeTab === 'features' ? 'active' : ''}`} style={{ willChange: 'auto' }}>
                    <div className="w-full h-full flex flex-col overflow-hidden bg-panel-bg border border-white/20 dark:border-white/10 rounded-3xl shadow-sm md:shadow-lg min-w-0 min-h-0">
                      <BuilderFeaturesTab
                        draftKey={draftKey} updateDraftKey={updateDraftKey} t={t as any}
                        addToast={addToast}
                        selectedFeatureId={selectedFeatureId} setSelectedFeatureId={setSelectedFeatureId}
                        collapsedFeatures={collapsedFeatures} toggleFeatureCollapse={toggleFeatureCollapse}
                        setCollapsedFeatures={setCollapsedFeatures}
                        draggedItem={draggedItem} setDraggedItem={setDraggedItem}
                        dragOverId={dragOverId} setDragOverId={setDragOverId}
                        draggedMedia={draggedMedia} setDraggedMedia={setDraggedMedia}
                        setEditingMedia={setEditingMedia} setDeleteTarget={setDeleteTarget}
                        isSwiping={isSwiping}
                      />
                    </div>
                  </div>

                  {/* Mobile Separated Entities */}
                  <div className={`builder-panel ${activeTab === 'entities' ? 'active' : ''}`} style={{ willChange: 'auto' }}>
                    <div className="w-full h-full flex flex-col overflow-hidden bg-panel-bg border border-white/20 dark:border-white/10 rounded-3xl shadow-sm md:shadow-lg min-w-0 min-h-0">
                      <BuilderEntitiesTab
                        draftKey={draftKey} updateDraftKey={updateDraftKey} t={t as any}
                        addToast={addToast}
                        selectedEntityId={selectedEntityId} setSelectedEntityId={setSelectedEntityId}
                        collapsedEntities={collapsedEntities} toggleEntityCollapse={toggleEntityCollapse}
                        setCollapsedEntities={setCollapsedEntities}
                        draggedItem={draggedItem} setDraggedItem={setDraggedItem}
                        dragOverId={dragOverId} setDragOverId={setDragOverId}
                        draggedMedia={draggedMedia} setDraggedMedia={setDraggedMedia}
                        setEditingMedia={setEditingMedia} setDeleteTarget={setDeleteTarget}
                        isSwiping={isSwiping}
                      />
                    </div>
                  </div>
                </>
              )}

              <div className={`builder-panel ${activeTab === 'scoring' ? 'active' : ''} min-w-0 min-h-0`} style={{ willChange: 'auto' }}>
                <div className="w-full h-full flex flex-col overflow-hidden bg-panel-bg border border-white/20 dark:border-white/10 rounded-3xl shadow-sm md:shadow-lg min-w-0 min-h-0">
                  <BuilderScoringTab draftKey={draftKey} updateDraftKey={updateDraftKey} t={t as any} isActive={activeTab === 'scoring'} isSwiping={isSwiping} />
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* Mobile Bottom Bar */}
      <div className="flex md:hidden items-center justify-around bg-panel-bg border border-white/20 dark:border-white/10 p-2 shrink-0 z-20 shadow-sm rounded-3xl m-2" style={{ marginBottom: 'calc(0.5rem + env(safe-area-inset-bottom))' }}>
        <button onClick={() => setActiveTab('features')} className={`flex flex-col items-center gap-1 p-2 min-w-[70px] rounded-2xl transition-all duration-300 relative ${activeTab === 'features' ? 'text-accent bg-accent/10 shadow-inner scale-105' : 'text-gray-500 hover:text-accent hover:bg-hover-bg/50'}`}>
          <Icon name="Tags" size={22} className={activeTab === 'features' ? 'drop-shadow-sm' : ''} />
          <span className="text-[10px] font-bold text-center leading-none tracking-tight">{t('kbFeatures')}</span>
          {draftKey.features.length > 0 && <span className="absolute -top-1 -right-1 bg-accent/95 backdrop-blur-sm border border-white/20 text-white text-[9px] font-bold px-1.5 py-0.5 rounded-full shadow-md animate-fade-in-up">{draftKey.features.length > 99 ? '99+' : draftKey.features.length}</span>}
        </button>
        <button onClick={() => setActiveTab('entities')} className={`flex flex-col items-center gap-1 p-2 min-w-[70px] rounded-2xl transition-all duration-300 relative ${activeTab === 'entities' ? 'text-accent bg-accent/10 shadow-inner scale-105' : 'text-gray-500 hover:text-accent hover:bg-hover-bg/50'}`}>
          <Icon name="Boxes" size={22} className={activeTab === 'entities' ? 'drop-shadow-sm' : ''} />
          <span className="text-[10px] font-bold text-center leading-none tracking-tight">{t('kbEntities')}</span>
          {draftKey.entities.length > 0 && <span className="absolute -top-1 -right-1 bg-accent/95 backdrop-blur-sm border border-white/20 text-white text-[9px] font-bold px-1.5 py-0.5 rounded-full shadow-md animate-fade-in-up">{draftKey.entities.length > 99 ? '99+' : draftKey.entities.length}</span>}
        </button>
        <button onClick={() => setActiveTab('scoring')} className={`flex flex-col items-center gap-1 p-2 min-w-[70px] rounded-2xl transition-all duration-300 relative ${activeTab === 'scoring' ? 'text-accent bg-accent/10 shadow-inner scale-105' : 'text-gray-500 hover:text-accent hover:bg-hover-bg/50'}`}>
          <Icon name="Target" size={22} className={activeTab === 'scoring' ? 'drop-shadow-sm' : ''} />
          <span className="text-[10px] font-bold text-center leading-none tracking-tight">{t('kbScoring')}</span>
        </button>
      </div>

      <BuilderMediaEditModal
        isOpen={editingMedia !== null}
        onClose={() => setEditingMedia(null)}
        media={activeEditingMedia}
        t={t as any}
        addToast={addToast}
        onUpdate={handleUpdateMedia}
      />

      <ConfirmModal
        isOpen={deleteTarget !== null}
        onClose={() => setDeleteTarget(null)}
        onConfirm={confirmDelete}
        title={deleteModalTitle}
        message={
          <div className="flex items-start gap-3 text-red-500 bg-red-500/10 p-4 rounded-xl border border-red-500/20">
            <Icon name="TriangleAlert" size={24} className="shrink-0 mt-0.5" />
            <p className="text-sm font-medium leading-relaxed">
              {deleteFeatureStatesCount > 0
                ? t('kbConfirmDeleteFeatureWithStates' as any).replace('{count}', String(deleteFeatureStatesCount))
                : t('kbConfirmDelete' as any)}
            </p>
          </div>
        }
        confirmText={t('kbDelete')}
        cancelText={t('cancel')}
        isDestructive={true}
      />

      <Modal 
        isOpen={keyPromptMode !== null} 
        onClose={() => setKeyPromptMode(null)} 
        title={
          <div className="flex items-center gap-2 min-w-0">
            <Icon name={cachedKeyPromptMode === 'new' ? "File" : "FolderOpen"} size={24} className="text-gray-400 shrink-0" />
            <span className="truncate">{cachedKeyPromptMode === 'new' ? t('kbNewKey' as any) : t('openNativeKey')}</span>
          </div>
        }
      >
        <div className="p-5 md:p-8 overflow-y-auto relative max-h-[85vh] bg-bg/80 backdrop-blur-sm rounded-b-3xl text-text">
          <div className="flex flex-col gap-6 animate-fade-in-up" style={{ willChange: 'auto' }}>
            <div className="flex items-start gap-3 text-yellow-500 bg-yellow-500/10 p-4 rounded-2xl border border-yellow-500/20">
              <Icon name="TriangleAlert" size={24} className="shrink-0 mt-0.5" />
              <p className="text-sm font-medium leading-relaxed">{cachedKeyPromptMode === 'new' ? t('kbNewKeyPrompt' as any) : t('kbOpenKeyPrompt' as any)}</p>
            </div>
            <div className="flex flex-col-reverse md:flex-row justify-end gap-3 mt-2">
              <button onClick={() => setKeyPromptMode(null)} className="w-full md:w-auto px-5 py-2.5 hover:bg-hover-bg/80 rounded-xl font-bold text-gray-500 transition-all duration-300 cursor-pointer">{t('cancel')}</button>
              <button onClick={async () => { const saved = await exportJson(); if (saved) handleConfirmPrompt(); }} className="w-full md:w-auto justify-center px-5 py-2.5 bg-panel-bg border border-white/20 dark:border-white/10 rounded-xl hover:bg-hover-bg/80 hover:shadow-md transition-all duration-300 shadow-sm font-bold flex items-center gap-2 cursor-pointer"><Icon name="FileJson" size={16} /> {t('exportJson')}</button>
              <button onClick={handleConfirmPrompt} className="w-full md:w-auto justify-center px-5 py-2.5 bg-red-500/95 backdrop-blur-md border border-white/20 text-white rounded-xl hover:bg-red-600 transition-all duration-300 shadow-md hover:shadow-lg font-bold cursor-pointer">{cachedKeyPromptMode === 'new' ? t('kbDiscardAndCreate' as any) : t('kbDiscardAndOpen' as any)}</button>
            </div>
          </div>
        </div>
      </Modal>

      <BuilderMetadataModal isOpen={showMetadataModal} onClose={() => setShowMetadataModal(false)} draftKey={draftKey} updateDraftKey={updateDraftKey} t={t as any} addToast={addToast} />
    </div>
  );
};
