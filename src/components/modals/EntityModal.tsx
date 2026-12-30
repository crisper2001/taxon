import React, { useState, useEffect, useMemo, useRef } from 'react';
import { Modal } from './Modal';
import { Icon, ImageViewer, Markdown } from '../common';
import type { KeyData, Media, ScoreType, Characteristic } from '../../types';
import { translations } from '../../constants';
import { useSwipe } from '../../hooks';
import { findEntityNodePath } from '../../utils/treeUtils';
import { useAppContext } from '../../context/AppContext';

const SCORE_VALUE_MAP: Record<ScoreType, keyof typeof translations['en']> = {
  '0': 'scoreUncertain',
  '1': 'scoreCommon',
  '2': 'scoreRare',
  '3': 'scoreUncertain',
  '4': 'scoreCommonMisinterpret',
  '5': 'scoreRareMisinterpret'
};

interface GroupNode {
  name: string;
  path: string;
  subgroups: Record<string, GroupNode>;
  chars: Characteristic[];
}

const countGroupChars = (node: GroupNode): number =>
  node.chars.length + Object.values(node.subgroups).reduce((sum, sub) => sum + countGroupChars(sub), 0);

const RenderFeatureGroup: React.FC<{
  node: GroupNode;
  collapsedGroups: Set<string>;
  toggleGroup: (path: string) => void;
  getIconForChar: (char: Characteristic) => React.ReactElement;
  getBadge: (char: Characteristic) => React.ReactElement;
}> = ({ node, collapsedGroups, toggleGroup, getIconForChar, getBadge }) => {
  const sortedSubgroups = (Object.values(node.subgroups) as GroupNode[]).sort((a, b) => a.name.localeCompare(b.name, undefined, { numeric: true }));
  const sortedChars = [...node.chars].sort((a, b) => a.text.localeCompare(b.text, undefined, { numeric: true }));

  return (
    <div className="flex flex-col gap-1.5">
      {sortedSubgroups.map(subgroup => {
        const isCollapsed = collapsedGroups.has(subgroup.path);
        const charCount = countGroupChars(subgroup);
        return (
          <div key={subgroup.path} className="flex flex-col">
            <button
              onClick={() => toggleGroup(subgroup.path)}
              className="w-full text-left font-bold text-gray-500 flex items-center text-sm bg-panel-bg/80 backdrop-blur-sm border border-black/5 dark:border-white/10 hover:bg-hover-bg/80 transition-colors py-2 px-3 rounded-xl shadow-xs cursor-pointer focus:outline-none focus:ring-2 focus:ring-accent/50 gap-2"
            >
              <span className="shrink-0 flex items-center justify-center">
                <Icon name="ChevronRight" size={16} className={`transition-transform duration-200 ${isCollapsed ? '' : 'rotate-90'}`} />
              </span>
              <span className="text-text wrap-break-words min-w-0 flex-1">{subgroup.name}</span>
              <span className="text-[11px] font-bold px-2 py-0.5 rounded-full bg-black/5 dark:bg-white/10 text-gray-500 shrink-0">
                {charCount}
              </span>
            </button>
            {!isCollapsed && (
              <div className="border-l-2 border-border/60 ml-4 pl-2.5 mt-1.5 mb-1">
                <RenderFeatureGroup
                  node={subgroup}
                  collapsedGroups={collapsedGroups}
                  toggleGroup={toggleGroup}
                  getIconForChar={getIconForChar}
                  getBadge={getBadge}
                />
              </div>
            )}
          </div>
        );
      })}
      {sortedChars.length > 0 && (
        <div className="flex flex-col divide-y divide-border/50 rounded-xl bg-bg/40 dark:bg-white/[0.02] border border-black/5 dark:border-white/5 overflow-hidden">
          {sortedChars.map((char, i) => (
            <div key={i} className="flex justify-between items-center py-2 px-3 text-sm gap-3 hover:bg-hover-bg/50 transition-colors">
              <div className="flex items-center gap-2.5 min-w-0">
                <span className="shrink-0 flex items-center justify-center">{getIconForChar(char)}</span>
                <span className="wrap-break-words min-w-0 text-text/90">{char.text}</span>
              </div>
              {getBadge(char)}
            </div>
          ))}
        </div>
      )}
    </div>
  );
};

interface EntityModalProps {
  isOpen: boolean;
  onClose: () => void;
  entityId: string;
  keyData: KeyData | null;
  t: (key: keyof typeof translations['en']) => string;
  onImageClick: (media: Media[], startIndex: number) => void;
}

export const EntityModal: React.FC<EntityModalProps> = ({ isOpen, onClose, entityId, keyData, t, onImageClick }) => {
  const { lang } = useAppContext();
  const isRtl = lang === 'ar' || lang === 'he';
  const [activeEntityId, setActiveEntityId] = useState(entityId);
  const [isCopied, setIsCopied] = useState(false);
  const [navigationHistory, setNavigationHistory] = useState<string[]>([]);
  const [collapsedGroups, setCollapsedGroups] = useState<Set<string>>(new Set());
  const detailsRef = useRef<HTMLDivElement>(null);
  const [showBackToTop, setShowBackToTop] = useState(false);
  const [mobileTab, setMobileTab] = useState<'image' | 'details' | 'features'>('image');

  const { swipeOffset, isSwiping, handleTouchStart, handleTouchMove, handleTouchEnd } = useSwipe(
    () => {
      if (isRtl) {
        if (mobileTab === 'features') setMobileTab('details');
        else if (mobileTab === 'details') setMobileTab('image');
      } else {
        if (mobileTab === 'image') setMobileTab('details');
        else if (mobileTab === 'details') setMobileTab('features');
      }
    },
    () => {
      if (isRtl) {
        if (mobileTab === 'image') setMobileTab('details');
        else if (mobileTab === 'details') setMobileTab('features');
      } else {
        if (mobileTab === 'features') setMobileTab('details');
        else if (mobileTab === 'details') setMobileTab('image');
      }
    },
    isRtl ? mobileTab === 'features' : mobileTab === 'image',
    isRtl ? mobileTab === 'image' : mobileTab === 'features'
  );

  useEffect(() => {
    if (isOpen) {
      setActiveEntityId(entityId);
      setNavigationHistory([]);
      setCollapsedGroups(new Set());
      setMobileTab('image');
    }
    setIsCopied(false);
  }, [isOpen, entityId]);

  useEffect(() => {
    if (isOpen) {
      setShowBackToTop(false);
      document.querySelectorAll('.entity-modal-panel, .entity-modal-desktop-right-pane').forEach(el => el.scrollTop = 0);
    }
  }, [activeEntityId, isOpen]);

  const entity = keyData?.allEntities.get(activeEntityId);
  const media = keyData?.entityMedia.get(activeEntityId) || [];
  const profile = keyData?.entityProfiles.get(activeEntityId);

  const entityHierarchy = useMemo(
    () => (keyData && activeEntityId ? findEntityNodePath(keyData.entityTree, activeEntityId) : []) || [],
    [keyData, activeEntityId]
  );

  const featureTree = useMemo(() => {
    const root: GroupNode = { name: '', path: '', subgroups: {}, chars: [] };
    (profile?.characteristics || []).forEach(char => {
      const parts = char.parent.split(' > ');
      let current = root;
      let currentPath = '';

      parts.forEach(part => {
        currentPath = currentPath ? `${currentPath} > ${part}` : part;
        if (!current.subgroups[part]) {
          current.subgroups[part] = { name: part, path: currentPath, subgroups: {}, chars: [] };
        }
        current = current.subgroups[part];
      });

      current.chars.push(char);
    });
    return root;
  }, [profile?.characteristics]);

  if (!entity) return <Modal isOpen={isOpen} onClose={onClose} title={t('loading')}><div /></Modal>;

  const getBadge = (char: Characteristic) => {
    let badgeClass = 'bg-gray-500/15 text-gray-600 dark:text-gray-300 border-gray-500/20';
    let badgeTextKey: keyof typeof translations['en'] = 'scoreUncertain';
    let badgeText = '';
    let style: React.CSSProperties = {};

    if (char.type === 'numeric') {
      badgeClass = 'bg-gray-500/15 text-gray-600 dark:text-gray-300 border-gray-500/20';
      badgeTextKey = 'scoreInterval';
      badgeText = t(badgeTextKey);
    } else if (char.score) {
      if (SCORE_VALUE_MAP[char.score]) {
        badgeTextKey = SCORE_VALUE_MAP[char.score];
        switch (badgeTextKey) {
          case 'scoreCommon': badgeClass = 'bg-blue-500/15 text-blue-600 dark:text-blue-400 border-blue-500/25'; break;
          case 'scoreRare': badgeClass = 'bg-green-500/15 text-green-600 dark:text-green-400 border-green-500/25'; break;
          case 'scoreUncertain': badgeClass = 'bg-gray-500/15 text-text border-gray-500/25'; break;
          case 'scoreCommonMisinterpret': badgeClass = 'bg-red-500/15 text-red-600 dark:text-red-400 border-red-500/25'; break;
          case 'scoreRareMisinterpret': badgeClass = 'bg-yellow-500/15 text-yellow-700 dark:text-yellow-400 border-yellow-500/25'; break;
        }
        badgeText = t(badgeTextKey);
      } else {
        badgeClass = '';
        badgeText = char.scoreName || char.score;
        const c = char.scoreColor || 'var(--color-accent)';
        style = {
          backgroundColor: `color-mix(in srgb, ${c} 15%, transparent)`,
          color: c,
          borderColor: `color-mix(in srgb, ${c} 30%, transparent)`
        };
      }
    } else {
      badgeText = t(badgeTextKey);
    }
    return <span className={`char-badge text-[10px] px-2.5 py-0.5 rounded-full font-bold shrink-0 whitespace-nowrap uppercase tracking-wider border ${badgeClass}`} style={style}>{badgeText}</span>;
  }

  const getIconForChar = (char: Characteristic): React.ReactElement => {
    if (char.type === 'numeric') {
      return (
        <div className="w-6 h-6 rounded-md flex items-center justify-center shrink-0 bg-gray-500/10 text-gray-500">
          <Icon name="ArrowUpDown" size={14} />
        </div>
      );
    } else if (char.score) {
      if (SCORE_VALUE_MAP[char.score]) {
        const badgeTextKey = SCORE_VALUE_MAP[char.score];
        let bgClass = '';
        let inner = <Icon name="Check" size={14} />;
        switch (badgeTextKey) {
          case 'scoreCommon': bgClass = 'bg-blue-500/10 text-blue-500'; break;
          case 'scoreRare': bgClass = 'bg-green-500/10 text-green-500'; break;
          case 'scoreUncertain': bgClass = 'bg-gray-500/10 text-text'; inner = <span className="font-bold text-[15px] leading-none">?</span>; break;
          case 'scoreCommonMisinterpret': bgClass = 'bg-red-500/10 text-red-500'; break;
          case 'scoreRareMisinterpret': bgClass = 'bg-yellow-500/10 text-yellow-500'; break;
          default: bgClass = 'bg-gray-500/10 text-gray-500'; inner = <Icon name="CircleQuestionMark" size={14} />;
        }
        return <div className={`w-6 h-6 rounded-md flex items-center justify-center shrink-0 ${bgClass}`}>{inner}</div>;
      } else {
        let inner = <Icon name="Check" size={14} style={char.scoreColor ? { color: char.scoreColor } : {}} />;
        if (char.scoreIcon === 'question') {
          inner = <span className="font-bold text-[14px] leading-none" style={char.scoreColor ? { color: char.scoreColor } : {}}>?</span>;
        }
        if (char.scoreIcon === 'exclamation') {
          inner = <span className="font-bold text-[14px] leading-none" style={char.scoreColor ? { color: char.scoreColor } : {}}>!</span>;
        }
        return (
          <div className="w-6 h-6 rounded-md flex items-center justify-center shrink-0 border border-border" style={{ backgroundColor: `color-mix(in srgb, ${char.scoreColor || 'var(--color-accent)'} 15%, transparent)` }}>
            {inner}
          </div>
        );
      }
    }

    return (
      <div className="w-6 h-6 rounded-md flex items-center justify-center shrink-0 bg-gray-500/10 text-gray-500">
        <Icon name="Check" size={14} />
      </div>
    );
  };

  const handleCopy = () => {
    if (!entity) return;
    navigator.clipboard.writeText(entity.name).then(() => {
      setIsCopied(true);
      setTimeout(() => setIsCopied(false), 2000);
    });
  };

  const handleNavigate = (newEntityId: string) => {
    setNavigationHistory(prev => [...prev, activeEntityId]);
    setActiveEntityId(newEntityId);
  };

  const handleBack = () => {
    if (navigationHistory.length > 0) {
      const previousId = navigationHistory[navigationHistory.length - 1];
      setNavigationHistory(prev => prev.slice(0, -1));
      setActiveEntityId(previousId);
    }
  };

  const toggleGroup = (groupName: string) => {
    setCollapsedGroups(prev => {
      const next = new Set(prev);
      if (next.has(groupName)) next.delete(groupName);
      else next.add(groupName);
      return next;
    });
  };

  const handleExpandAll = (e: React.MouseEvent) => {
    e.stopPropagation();
    setCollapsedGroups(new Set());
  };

  const handleCollapseAll = (e: React.MouseEvent) => {
    e.stopPropagation();
    const allPaths = new Set<string>();
    const traverse = (node: GroupNode) => {
      if (node.path) allPaths.add(node.path);
      Object.values(node.subgroups).forEach(traverse);
    };
    traverse(featureTree);
    setCollapsedGroups(allPaths);
  };

  const handleScroll = (e: React.UIEvent<HTMLDivElement>) => {
    setShowBackToTop(e.currentTarget.scrollTop > 300);
  };

  const scrollToTop = () => {
    document.querySelectorAll('.entity-modal-panel, .entity-modal-desktop-right-pane').forEach(el => el.scrollTo({ top: 0, behavior: 'smooth' }));
  };

  const tabIndex = mobileTab === 'image' ? 0 : mobileTab === 'details' ? 1 : 2;

  const modalTitle = (
    <div className="flex items-center gap-2 min-w-0">
      {navigationHistory.length > 0 && (
        <button onClick={handleBack} className="p-1.5 rounded-full hover:bg-hover-bg transition-colors border border-transparent hover:border-border hover:shadow-sm cursor-pointer shrink-0" title={t('back')}><Icon name="ArrowLeft" size={20} /></button>
      )}
      <Icon name="Box" size={24} className="text-gray-400 shrink-0" />
      <span className="truncate">{entity.name}</span>
      <button onClick={handleCopy} className="text-gray-400 hover:text-accent hover:bg-hover-bg p-1.5 rounded-full transition-colors cursor-pointer shrink-0" title={t('copy' as any)}><Icon name={isCopied ? 'Check' : 'Copy'} size={18} /></button>
    </div>
  );

  return (
    <Modal isOpen={isOpen} onClose={onClose} title={modalTitle} size="lg">
      <div className="flex flex-col h-[75vh] bg-bg/80 backdrop-blur-sm rounded-b-3xl overflow-hidden relative">
        <div className="flex md:contents flex-col grow min-h-0 overflow-hidden relative" onTouchStart={handleTouchStart} onTouchMove={handleTouchMove} onTouchEnd={handleTouchEnd}>
          <div className={`entity-modal-mobile-view grow ${isSwiping ? 'is-swiping' : ''}`} style={{ '--mobile-tab-offset': isRtl ? `${tabIndex * 100}%` : `-${tabIndex * 100}%`, '--swipe-offset': `${swipeOffset}px` } as React.CSSProperties}>
            <ImageViewer
              media={media}
              altText={entity.name}
              noImageText={t('noImageAvailable')}
              onImageClick={onImageClick}
              className="entity-modal-panel is-image md:border-r border-white/10 dark:border-white/5 bg-panel-bg/50"
            />
            <div
              ref={detailsRef}
              onScroll={handleScroll}
              className="entity-modal-desktop-right-pane md:bg-panel-bg/50"
            >
              <div className="entity-modal-panel is-details max-md:bg-panel-bg/50 flex flex-col" onScroll={handleScroll}>
                {entityHierarchy.length > 1 && (
                  <div className="mb-4 shrink-0 bg-panel-bg/50 backdrop-blur-sm p-4 rounded-2xl border border-white/20 dark:border-white/10 shadow-inner">
                    <div className="w-full font-bold flex items-center gap-2 mb-3 text-left tracking-tight">
                      <Icon name="Network" size={18} className="text-accent" />
                      <span className="grow text-base text-accent">{t('hierarchy')}</span>
                    </div>
                    <div className="flex items-center text-sm text-text opacity-90 overflow-x-auto max-w-full pb-1">
                      {entityHierarchy.map((node, index) => {
                        const isLast = index === entityHierarchy.length - 1;
                        return (
                          <React.Fragment key={node.id}>
                            {isLast ? (
                              <span className="font-bold text-text shrink-0">{node.name}</span>
                            ) : (
                              <button onClick={() => handleNavigate(node.id)} className="hover:underline hover:text-accent focus:outline-none focus:ring-2 focus:ring-accent/50 rounded-sm cursor-pointer shrink-0">
                                {node.name}
                              </button>
                            )}
                            {!isLast && <Icon name="ChevronRight" size={16} className="mx-1 opacity-50 shrink-0" />}
                          </React.Fragment>
                        );
                      })}
                    </div>
                  </div>
                )}
                {profile?.description && (
                  <div className="mb-4 flex flex-col grow min-h-0 bg-panel-bg/50 backdrop-blur-sm p-4 rounded-2xl border border-white/20 dark:border-white/10 shadow-inner">
                    <div className="w-full font-bold flex items-center gap-2 mb-3 text-left tracking-tight shrink-0">
                      <Icon name="FileText" size={18} className="text-accent" />
                      <span className="grow text-base text-accent">{t('kbDescription')}</span>
                    </div>
                    <Markdown content={profile.description} className="text-sm opacity-90 md:max-h-[30vh] grow overflow-y-auto pr-2" />
                  </div>
                )}
              </div>
              <div className="entity-modal-panel is-features max-md:bg-panel-bg/50 flex flex-col" onScroll={handleScroll}>
                {(profile?.characteristics || []).length > 0 && (
                  <div className="flex flex-col grow min-h-0 mb-4 bg-panel-bg/50 backdrop-blur-sm p-4 rounded-2xl border border-white/20 dark:border-white/10 shadow-inner">
                    <div className="flex items-center w-full mb-3 shrink-0">
                      <div className="grow font-bold flex items-center gap-2 text-left tracking-tight">
                        <Icon name="List" size={18} className="text-accent" />
                        <span className="grow text-base text-accent">{t('features')}</span>
                      </div>
                      <div className="flex items-center gap-1 ml-2 text-xs font-semibold">
                        <button onClick={handleCollapseAll} className="flex items-center text-gray-500 hover:text-accent transition-colors py-1 px-2 rounded-lg hover:bg-hover-bg border border-transparent hover:border-border hover:shadow-sm cursor-pointer">
                          <Icon name="ChevronUp" size={14} className="mr-1" />
                          {t('collapseAll')}
                        </button>
                        <button onClick={handleExpandAll} className="flex items-center text-gray-500 hover:text-accent transition-colors py-1 px-2 rounded-lg hover:bg-hover-bg border border-transparent hover:border-border hover:shadow-sm cursor-pointer">
                          <Icon name="ChevronDown" size={14} className="mr-1" />
                          {t('expandAll')}
                        </button>
                      </div>
                    </div>
                    <div className="grow overflow-y-auto pr-1 -mr-1">
                      <RenderFeatureGroup
                        node={featureTree}
                        collapsedGroups={collapsedGroups}
                        toggleGroup={toggleGroup}
                        getIconForChar={getIconForChar}
                        getBadge={getBadge}
                      />
                    </div>
                  </div>
                )}
              </div>
            </div>
          </div>
        </div>

        <div className="flex md:hidden items-center justify-around bg-panel-bg/85 backdrop-blur-xl border border-white/20 dark:border-white/10 p-2 shrink-0 z-20 shadow-lg rounded-3xl m-2 mb-3">
          <button onClick={() => setMobileTab('image')} className={`flex flex-col items-center gap-1 p-2 min-w-[70px] rounded-2xl transition-all duration-300 ${mobileTab === 'image' ? 'text-accent bg-accent/10 shadow-inner scale-105' : 'text-gray-500 hover:text-accent hover:bg-hover-bg/50'}`}>
            <Icon name="Image" size={22} />
            <span className="text-[10px] font-bold text-center leading-none tracking-tight">{t('preview')}</span>
          </button>
          <button onClick={() => setMobileTab('details')} className={`flex flex-col items-center gap-1 p-2 min-w-[70px] rounded-2xl transition-all duration-300 ${mobileTab === 'details' ? 'text-accent bg-accent/10 shadow-inner scale-105' : 'text-gray-500 hover:text-accent hover:bg-hover-bg/50'}`}>
            <Icon name="FileText" size={22} />
            <span className="text-[10px] font-bold text-center leading-none tracking-tight">{t('kbDescription')}</span>
          </button>
          <button onClick={() => setMobileTab('features')} className={`flex flex-col items-center gap-1 p-2 min-w-[70px] rounded-2xl transition-all duration-300 ${mobileTab === 'features' ? 'text-accent bg-accent/10 shadow-inner scale-105' : 'text-gray-500 hover:text-accent hover:bg-hover-bg/50'}`}>
            <Icon name="List" size={22} />
            <span className="text-[10px] font-bold text-center leading-none tracking-tight">{t('features')}</span>
          </button>
        </div>

        <button
          onClick={scrollToTop}
          className={`absolute md:bottom-6 bottom-20 right-8 p-3 bg-accent/95 backdrop-blur-md border border-white/20 text-white rounded-full shadow-lg hover:bg-accent-hover transition-all duration-300 z-10 ${showBackToTop ? 'opacity-100 translate-y-0' : 'opacity-0 translate-y-8 pointer-events-none'}`}
        >
          <Icon name="ArrowUp" size={20} />
        </button>
      </div>
    </Modal>
  );
};