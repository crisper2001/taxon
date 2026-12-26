import type { DraftEntity, DraftFeature, DraftState, DraftStateValue } from '../types';
import { generateId, getDefaultStateValues } from './builderUtils';

const cleanAiItemName = (name: string): string => {
  if (!name) return '';
  return name
    .trim()
    .replace(/_[a-z0-9]{9}$/i, '')
    .replace(/\([a-z0-9]{9}\)$/i, '')
    .trim()
    .toLowerCase();
};

const parseScoreValue = (valStr: string): string | { min: number; max: number } => {
  const lower = String(valStr).toLowerCase();
  if (lower.includes('rare') || lower.includes('raro')) return '2';
  if (lower.includes('uncertain') || lower.includes('incerto') || lower.includes('duvidoso') || lower.includes('unknown')) return '3';
  if (lower.includes('-')) {
    const parts = lower.split('-');
    if (parts.length === 2) {
      const min = parseFloat(parts[0]);
      const max = parseFloat(parts[1]);
      if (!isNaN(min) && !isNaN(max)) return { min, max };
    }
  }
  return '1'; // Default Common
};

const mergeStateValues = (baseValues: DraftStateValue[], incomingValues?: any[]): DraftStateValue[] => {
  let merged = [...baseValues];
  if (!incomingValues) return merged;

  incomingValues.forEach((v: any) => {
    if (v.action === 'delete') {
      if (v.id) merged = merged.filter(mv => mv.id !== v.id);
    } else {
      const vId = v.id || generateId();
      const existingValIdx = merged.findIndex(mv => mv.id === v.id || mv.name === v.name);
      if (existingValIdx >= 0) {
        merged[existingValIdx] = { ...merged[existingValIdx], name: v.name };
      } else {
        merged.push({ id: vId, name: v.name });
      }
    }
  });

  return merged;
};

const findStateId = (
  fName: string,
  sName: string,
  stateIdFromAi: string,
  nameToIdMap: Record<string, string>,
  featuresList: DraftFeature[]
): string | null => {
  if (stateIdFromAi) {
    for (const f of featuresList) {
      if (f.type === 'state' && f.states) {
        const found = f.states.find(s => s.id === stateIdFromAi);
        if (found) return found.id;
      }
    }
  }

  const cleanedSName = cleanAiItemName(sName);
  const cleanedFName = cleanAiItemName(fName);
  const lowerSName = sName ? sName.toLowerCase() : '';
  const lowerFName = fName ? fName.toLowerCase() : '';

  const parentMatches = (f: DraftFeature) =>
    !fName ||
    lowerFName.includes(f.id.toLowerCase()) ||
    (!!f.name && lowerFName.includes(f.name.toLowerCase())) ||
    (!!f.name && cleanedFName === f.name.toLowerCase());

  for (const f of featuresList) {
    if (f.type === 'state' && f.states) {
      const matchBySubstr = f.states.find(s =>
        (s.id && lowerSName.includes(s.id.toLowerCase())) ||
        (s.name && lowerSName === s.name.toLowerCase()) ||
        (s.name && cleanedSName === s.name.toLowerCase())
      );
      if (matchBySubstr && parentMatches(f)) {
        return matchBySubstr.id;
      }
    }
  }

  if (cleanedSName) {
    const targetId = nameToIdMap[`${cleanedFName}::${cleanedSName}`] || nameToIdMap[cleanedSName];
    if (targetId) return targetId;
  }

  let bestPrefixMatch: DraftState | null = null;
  for (const f of featuresList) {
    if (f.type === 'state' && f.states) {
      const sortedStates = [...f.states].sort((a, b) => (b.name || '').length - (a.name || '').length);
      const matchByPrefix = sortedStates.find(s =>
        s.name && s.name.length > 2 && lowerSName.startsWith(s.name.toLowerCase())
      );
      if (matchByPrefix && parentMatches(f)) {
        if (!bestPrefixMatch || matchByPrefix.name.length > bestPrefixMatch.name.length) {
          bestPrefixMatch = matchByPrefix;
        }
      }
    }
  }

  return bestPrefixMatch ? bestPrefixMatch.id : null;
};

const findFeatureId = (fName: string, featureIdFromAi: string, featuresList: DraftFeature[]): string | null => {
  if (featureIdFromAi) {
    const found = featuresList.find(f => f.id === featureIdFromAi);
    if (found) return found.id;
  }

  const cleanedFName = cleanAiItemName(fName);
  const lowerFName = fName ? fName.toLowerCase() : '';

  for (const f of featuresList) {
    if (
      lowerFName.includes(f.id.toLowerCase()) ||
      (f.name && lowerFName.includes(f.name.toLowerCase())) ||
      (f.name && cleanedFName === f.name.toLowerCase())
    ) {
      return f.id;
    }
  }

  return null;
};

export const buildFeatureNameToIdMap = (features: DraftFeature[]): Record<string, string> => {
  const nameToIdMap: Record<string, string> = {};
  features.forEach(f => {
    if (f.name) nameToIdMap[f.name.toLowerCase()] = f.id;
    if (f.type === 'state' && f.states) {
      f.states.forEach(s => {
        if (s.name) {
          if (f.name) nameToIdMap[`${f.name.toLowerCase()}::${s.name.toLowerCase()}`] = s.id;
          nameToIdMap[s.name.toLowerCase()] = s.id;
        }
      });
    }
  });
  return nameToIdMap;
};

export const mergeDraftFeature = (
  prevFeatures: DraftFeature[],
  f: any,
  t: (key: string) => string
): DraftFeature[] => {
  const nextFeatures = [...prevFeatures];
  if (f.action === 'delete') {
    const targetFeature = nextFeatures.find(xf => f.id ? xf.id === f.id : xf.name.toLowerCase() === f.name.toLowerCase());
    if (targetFeature) {
      return nextFeatures
        .filter(xf => xf.id !== targetFeature.id)
        .map(xf => xf.parentId === targetFeature.id ? { ...xf, parentId: undefined } : xf);
    }
    return nextFeatures;
  }

  const existingIdx = nextFeatures.findIndex(xf => f.id ? xf.id === f.id : xf.name.toLowerCase() === f.name.toLowerCase());
  const featureId = existingIdx >= 0 ? nextFeatures[existingIdx].id : (f.id || generateId());

  if (existingIdx >= 0) {
    const oldF = nextFeatures[existingIdx];
    const nextType = f.type || oldF.type;
    let mergedStates = [...(oldF.states || [])];

    if (nextType === 'state' && f.states) {
      f.states.forEach((s: any) => {
        const sName = typeof s === 'string' ? s : s.name;
        if (s.action === 'delete') {
          mergedStates = mergedStates.filter(st => s.id ? st.id !== s.id : st.name.toLowerCase() !== sName.toLowerCase());
        } else {
          const sId = s.id || generateId();
          const existingStateIdx = mergedStates.findIndex(st => st.id === s.id || st.name === sName);
          const baseValues = existingStateIdx >= 0 && mergedStates[existingStateIdx].values
            ? mergedStates[existingStateIdx].values!
            : getDefaultStateValues(t);
          const mergedValues = mergeStateValues(baseValues, s.values);

          if (existingStateIdx >= 0) {
            mergedStates[existingStateIdx] = {
              ...mergedStates[existingStateIdx],
              name: sName,
              description: typeof s === 'string' ? undefined : s.description,
              values: mergedValues
            };
          } else {
            mergedStates.push({
              id: sId,
              name: sName,
              description: typeof s === 'string' ? undefined : s.description,
              values: mergedValues
            });
          }
        }
      });
    }

    nextFeatures[existingIdx] = {
      ...oldF,
      name: f.name || oldF.name,
      description: f.description !== undefined ? f.description : oldF.description,
      type: nextType,
      base_unit: f.base_unit !== undefined ? f.base_unit : oldF.base_unit,
      unit_prefix: f.unit_prefix !== undefined ? f.unit_prefix : oldF.unit_prefix,
      states: nextType === 'numeric' ? [] : mergedStates
    };
  } else {
    const newStates: DraftState[] = f.type === 'state' && f.states
      ? f.states
          .filter((s: any) => s.action !== 'delete')
          .map((s: any) => {
            const sName = typeof s === 'string' ? s : s.name;
            const mergedValues = mergeStateValues(getDefaultStateValues(t), s.values);
            return {
              id: s.id || generateId(),
              name: sName,
              description: typeof s === 'string' ? undefined : s.description,
              values: mergedValues
            };
          })
      : [];

    nextFeatures.push({
      id: featureId,
      name: f.name,
      description: f.description,
      type: f.type,
      base_unit: f.base_unit,
      unit_prefix: f.unit_prefix,
      states: newStates
    });
  }

  return nextFeatures;
};

export const mergeDraftEntity = (
  prevEntities: DraftEntity[],
  ent: any,
  nameToIdMap: Record<string, string>,
  featuresList: DraftFeature[]
): DraftEntity[] => {
  const nextEntities = [...prevEntities];
  if (ent.action === 'delete') {
    const targetEntity = nextEntities.find(xe => ent.id ? xe.id === ent.id : xe.name.toLowerCase() === ent.name.toLowerCase());
    if (targetEntity) {
      return nextEntities
        .filter(xe => xe.id !== targetEntity.id)
        .map(xe => xe.parentId === targetEntity.id ? { ...xe, parentId: undefined } : xe);
    }
    return nextEntities;
  }

  const existingIdx = nextEntities.findIndex(xe => ent.id ? xe.id === ent.id : xe.name.toLowerCase() === ent.name.toLowerCase());
  const oldE = existingIdx >= 0 ? nextEntities[existingIdx] : null;
  const finalScores: Record<string, string | { min: number; max: number }> =
    oldE && ent.action !== 'clear_scores' && !ent.clear_scores ? { ...oldE.scores } : {};

  if (ent.scores && Array.isArray(ent.scores)) {
    ent.scores.forEach((sc: any) => {
      const fName = sc.feature_name || '';
      const sName = sc.state_name || '';
      const fIdFromAi = sc.feature_id || '';
      const sIdFromAi = sc.state_id || '';

      let targetId: string | null = null;
      if (sName || sIdFromAi) {
        targetId = findStateId(fName, sName, sIdFromAi, nameToIdMap, featuresList);
      } else if (fName || fIdFromAi) {
        targetId = findFeatureId(fName, fIdFromAi, featuresList);
      }

      if (targetId) {
        if (sc.action === 'delete') {
          delete finalScores[targetId];
          const feat = featuresList.find(f => f.id === targetId);
          if (feat && feat.type === 'state' && feat.states) {
            feat.states.forEach(st => {
              delete finalScores[st.id];
            });
          }
        } else {
          finalScores[targetId] = parseScoreValue(sc.score_value !== undefined ? sc.score_value : 'Common');
        }
      }
    });
  }

  if (existingIdx >= 0 && oldE) {
    nextEntities[existingIdx] = {
      ...oldE,
      name: ent.name || oldE.name,
      description: ent.description !== undefined ? ent.description : oldE.description,
      scores: finalScores
    };
  } else {
    nextEntities.push({
      id: ent.id || generateId(),
      name: ent.name,
      description: ent.description,
      scores: finalScores
    });
  }

  return nextEntities;
};
