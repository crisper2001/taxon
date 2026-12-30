import type { ChosenFeature, Feature, FeatureNode } from '../types';

const UNIT_PREFIX_MAP: Record<string, string> = { 'kilo': 'k', 'hecto': 'h', 'deca': 'da', 'deci': 'd', 'centi': 'c', 'milli': 'm', 'micro': 'µ', 'none': '' };
const BASE_UNIT_MAP: Record<string, string> = { 'metre': 'm', 'square metre': 'm²', 'cubic metre': 'm³', 'litre': 'l', 'degrees celcius': '°C', 'degrees planar': '°', 'none': '' };

export const formatUnitSymbol = (baseUnit?: string, unitPrefix?: string): string => {
  const prefix = UNIT_PREFIX_MAP[unitPrefix || 'none'] || '';
  const base = BASE_UNIT_MAP[baseUnit || 'none'] || '';
  return prefix + base;
};

export const getUnitSymbol = (feature: Feature | undefined): string => {
  if (!feature || feature.type !== 'numeric') return '';
  return formatUnitSymbol(feature.base_unit, feature.unit_prefix);
};

export const getFeatureParentNode = (featureId: string, featureTree: FeatureNode[]): FeatureNode | null => {
  const search = (nodes: FeatureNode[], parent: FeatureNode | null): FeatureNode | null => {
    for (const node of nodes) {
      if (node.id === featureId) return parent;
      if (node.children) {
        const found = search(node.children, node);
        if (found) return found;
      }
    }
    return null;
  };
  return search(featureTree, null);
};

export const findFeatureNode = (nodes: FeatureNode[], featureId: string): FeatureNode | null => {
  for (const node of nodes) {
    if (node.id === featureId) return node;
    if (node.children && node.children.length > 0) {
      const found = findFeatureNode(node.children, featureId);
      if (found) return found;
    }
  }
  return null;
};

export const countUniqueFeatures = (
  chosenFeatures: Map<string, ChosenFeature>,
  allFeatures: Map<string, Feature>
): number => {
  const uniqueFeatures = new Set<string>();
  for (const id of chosenFeatures.keys()) {
    const feature = allFeatures.get(id);
    if (!feature) continue;
    if (feature.isState && feature.parentName) {
      uniqueFeatures.add(feature.parentName);
    } else {
      uniqueFeatures.add(feature.id);
    }
  }
  return uniqueFeatures.size;
};
