import React, { useState, useEffect, useRef, useCallback } from 'react';
import { Panel } from './Panel';
import type { KeyData, ChosenFeature } from '../../types';
import { RenderFeatureNode } from './FeatureNodeRenderer';
import { useSearchAutoScroll } from '../../hooks';
import { findMatchingFeatureIds } from '../../utils/treeUtils';

// --- FeaturesPanel ---
interface FeaturesPanelProps {
  keyData: KeyData;
  chosenFeatures: Map<string, ChosenFeature>;
  onFeatureChange: (id: string, value: string | boolean | number, isNumeric: boolean, parentId?: string) => void;
  onImageClick: (featureId: string) => void;
  t: (key: string) => string;
}
export const FeaturesPanel: React.FC<FeaturesPanelProps> = React.memo(({ keyData, chosenFeatures, onFeatureChange, onImageClick, t }) => {
  const [searchTerm, setSearchTerm] = useState('');
  const [expandedNodes, setExpandedNodes] = useState(new Set<string>());
  const [matchingIds, setMatchingIds] = useState<Set<string> | null>(null);
  const containerRef = useRef<HTMLDivElement>(null);
  const [currentMatchIndex, setCurrentMatchIndex] = useState(0);
  const [matchCount, setMatchCount] = useState(0);
  const hadSearchRef = useRef(false);
  // Note: we require `FeatureNodeRenderer.tsx` to bind data-search-match="true" for full support.

  const handleToggleNode = useCallback((id: string) => {
    setExpandedNodes(prev => {
      const newSet = new Set(prev);
      if (newSet.has(id)) newSet.delete(id);
      else newSet.add(id);
      return newSet;
    });
  }, []);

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
    const { matchingIds: newMatching, expandedIds: newExpanded } = findMatchingFeatureIds(keyData.featureTree, searchTerm);
    setMatchingIds(newMatching);
    setExpandedNodes(newExpanded);
  }, [searchTerm, keyData.featureTree]);

  // Reset match index when search changes
  useEffect(() => {
    setCurrentMatchIndex(0);
  }, [searchTerm, matchingIds]);

  useSearchAutoScroll(containerRef, searchTerm, matchingIds, currentMatchIndex, setCurrentMatchIndex, setMatchCount);

  return (
    <Panel
      title={t('kbFeatures')}
      icon="ListTodo"
      count={keyData.totalFeaturesCount}
      onSearch={setSearchTerm}
      currentMatchIndex={currentMatchIndex}
      matchCount={matchCount}
      onPrevMatch={() => setCurrentMatchIndex(prev => prev - 1)}
      onNextMatch={() => setCurrentMatchIndex(prev => prev + 1)}
    >
      <div ref={containerRef} className="p-1 flex flex-col" style={{ willChange: 'auto' }}>
        {keyData.featureTree.map(node => (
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
