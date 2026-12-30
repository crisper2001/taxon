import React, { useState, useMemo, useEffect, useRef, useCallback } from 'react';
import { Panel } from './Panel';
import type { KeyData, ChosenFeature, FeatureNode } from '../../types';
import { RenderFeatureNode } from './FeatureNodeRenderer';
import { useAppContext } from '../../context/AppContext';
import { Icon } from '../common/Icon';
import { useAutoHideFooter, useSearchAutoScroll } from '../../hooks';
import { countUniqueFeatures } from '../../utils/FeatureUtils';
import { findMatchingFeatureIds } from '../../utils/treeUtils';

// --- ChosenFeaturesPanel ---
interface ChosenFeaturesPanelProps {
  chosenFeatures: Map<string, ChosenFeature>;
  keyData: KeyData;
  onFeatureChange: (id: string, value: string | boolean | number, isNumeric: boolean, parentId?: string) => void;
  onImageClick: (featureId: string) => void;
  t: (key: string) => string;
}

export const ChosenFeaturesPanel: React.FC<ChosenFeaturesPanelProps> = React.memo(({ chosenFeatures, keyData, onFeatureChange, onImageClick, t }) => {
  const [searchTerm, setSearchTerm] = useState('');
  const [expandedNodes, setExpandedNodes] = useState(new Set<string>());
  const [matchingIds, setMatchingIds] = useState<Set<string> | null>(null);
  const containerRef = useRef<HTMLDivElement>(null);
  const [currentMatchIndex, setCurrentMatchIndex] = useState(0);
  const [matchCount, setMatchCount] = useState(0);
  const { resetKey } = useAppContext();
  const { isFooterVisible, showFooter, hideFooter } = useAutoHideFooter();
  const hadSearchRef = useRef(false);

  const handleToggleNode = useCallback((id: string) => {
    setExpandedNodes(prev => {
      const newSet = new Set(prev);
      if (newSet.has(id)) newSet.delete(id);
      else newSet.add(id);
      return newSet;
    });
  }, []);

  // 1. Create a new tree containing only chosen features and their ancestors
  const chosenTree = useMemo(() => {
    const filterTree = (nodes: FeatureNode[]): FeatureNode[] => {
      return nodes.map(node => {
        // Recursively filter children first
        const newChildren = node.children ? filterTree(node.children) : [];

        // Keep the node if it's chosen OR if it's an ancestor of a chosen node
        if (chosenFeatures.has(node.id) || newChildren.length > 0) {
          return { ...node, children: newChildren };
        }
        return null;
      }).filter((node): node is FeatureNode => node !== null);
    };
    return filterTree(keyData.featureTree);
  }, [keyData.featureTree, chosenFeatures]);

  useEffect(() => {
    if (!searchTerm) {
      setMatchingIds(null);
      if (hadSearchRef.current) {
        setExpandedNodes(prev => prev.size > 0 ? new Set() : prev);
        hadSearchRef.current = false;
      }
      return;
    }

    hadSearchRef.current = true;
    const { matchingIds: newMatching, expandedIds: newExpanded } = findMatchingFeatureIds(chosenTree, searchTerm);
    setMatchingIds(newMatching);
    setExpandedNodes(newExpanded);
  }, [searchTerm, chosenTree]);

  // Reset match index when search changes
  useEffect(() => {
    setCurrentMatchIndex(0);
  }, [searchTerm, matchingIds]);

  useSearchAutoScroll(containerRef, searchTerm, matchingIds, currentMatchIndex, setCurrentMatchIndex, setMatchCount);

  // 2. Calculate the count of unique features (not states)
  const featureCount = useMemo(() => countUniqueFeatures(chosenFeatures, keyData.allFeatures), [chosenFeatures, keyData.allFeatures]);

  const clearButton = chosenFeatures.size > 0 ? (
    <div
      className={`p-4 md:p-2 transition-opacity duration-300 ${isFooterVisible ? 'opacity-100 pointer-events-auto' : 'max-md:opacity-100 max-md:pointer-events-auto opacity-0 pointer-events-none'}`}
    >
      <button onClick={resetKey} title={t('clearFeatures')} className="w-14 h-14 md:w-8 md:h-8 bg-red-500/95 backdrop-blur-md border border-white/20 text-white rounded-xl md:rounded-md shadow-lg flex items-center justify-center hover:bg-red-600 active:scale-95 transition-all z-50 cursor-pointer">
        <Icon name="Trash2" className="w-6 h-6 md:w-[18px] md:h-[18px]" />
      </button>
    </div>
  ) : undefined;

  return (
    <Panel
      title={t('featuresChosen')}
      icon="ListChecks"
      count={featureCount}
      onSearch={setSearchTerm}
      currentMatchIndex={currentMatchIndex}
      matchCount={matchCount}
      onPrevMatch={() => setCurrentMatchIndex(prev => prev - 1)}
      onNextMatch={() => setCurrentMatchIndex(prev => prev + 1)}
      footer={clearButton}
      onMouseEnter={showFooter}
      onMouseLeave={hideFooter}
    >
      <div ref={containerRef} className="h-full min-h-[50px] p-1 flex flex-col" style={{ willChange: 'auto' }}>
        {chosenTree.map(node => (
          <RenderFeatureNode
            key={node.id}
            node={node}
            keyData={keyData}
            chosenFeatures={chosenFeatures}
            onFeatureChange={onFeatureChange}
            onImageClick={onImageClick}
            t={t}
            expandedNodes={expandedNodes}
            onToggleNode={handleToggleNode}
            matchingIds={matchingIds}
          />
        ))}
      </div>
    </Panel>
  );
});
