import type { DraftStateValue } from '../types';

export const generateId = (): string => Math.random().toString(36).slice(2, 11);

export const getDefaultStateValues = (t: (key: string) => string): DraftStateValue[] => [
  { id: '1', name: t('kbScoreCommon') || 'Common' },
  { id: '2', name: t('kbScoreRare') || 'Rare' },
  { id: '3', name: t('scoreUncertain') || 'Uncertain' },
  { id: '4', name: t('scoreCommonMisinterpret') || 'Common (misinterpreted)' },
  { id: '5', name: t('scoreRareMisinterpret') || 'Rare (misinterpreted)' }
];

export const reorderArray = <T,>(arr: T[], from: number, to: number): T[] => {
  const next = [...arr];
  const [moved] = next.splice(from, 1);
  next.splice(to, 0, moved);
  return next;
};
