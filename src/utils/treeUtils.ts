import type { EntityNode, FeatureNode } from '../types';

export const filterEntityTree = (nodes: EntityNode[], allowedIds: Set<string>, directIds: Set<string>, directlyDiscarded?: Set<string>): EntityNode[] => {
  const result: EntityNode[] = [];
  for (const node of nodes) {
    if (allowedIds.has(node.id)) {
      if (node.isGroup) {
        const children = filterEntityTree(node.children, allowedIds, directIds, directlyDiscarded);
        // A group node is only kept if it's a direct match or has children in the filtered set.
        if (children.length === 0 && !directIds.has(node.id)) {
          continue;
        }
        result.push({ ...node, children });
      } else {
        // For leaf nodes, preserve the original reference to save memory and GC overhead
        result.push(node);
      }
    } else if (node.isGroup) {
      // A discarded group node is kept if it has children that need to be shown.
      const children = filterEntityTree(node.children, allowedIds, directIds, directlyDiscarded);
      if (children.length > 0) {
        const isSelfDiscarded = directlyDiscarded?.has(node.id) ?? false;
        result.push({ ...node, children, isDimmed: !isSelfDiscarded });
      }
    }
  }
  return result;
};

export const findEntityNodePath = (nodes: EntityNode[], targetId: string, path: EntityNode[] = []): EntityNode[] | null => {
  for (const node of nodes) {
    const currentPath = [...path, node];
    if (node.id === targetId) return currentPath;
    if (node.children && node.children.length > 0) {
      const found = findEntityNodePath(node.children, targetId, currentPath);
      if (found) return found;
    }
  }
  return null;
};

export const MAX_TREE_DEPTH = 9;

export const hasCycle = <T extends { id: string; parentId?: string }>(
  items: T[],
  draggedId: string,
  targetId: string
): boolean => {
  let current: string | undefined = targetId;
  while (current) {
    if (current === draggedId) return true;
    current = items.find(x => x.id === current)?.parentId;
  }
  return false;
};

export const getItemDepth = <T extends { id: string; parentId?: string }>(
  items: T[],
  id: string | undefined
): number => {
  if (!id) return 0;
  const parentById = new Map<string, string | undefined>();
  for (let i = 0; i < items.length; i++) {
    parentById.set(items[i].id, items[i].parentId);
  }
  let depth = 0;
  let currentId: string | undefined = id;
  const visited = new Set<string>();
  while (currentId && !visited.has(currentId)) {
    visited.add(currentId);
    const parent = parentById.get(currentId);
    if (!parent) break;
    depth++;
    currentId = parent;
  }
  return depth;
};

export const getSubtreeHeight = <T extends { id: string; parentId?: string }>(
  items: T[],
  rootId: string
): number => {
  const childrenByParent = new Map<string, string[]>();
  for (let i = 0; i < items.length; i++) {
    const pid = items[i].parentId;
    if (pid) {
      let arr = childrenByParent.get(pid);
      if (!arr) {
        arr = [];
        childrenByParent.set(pid, arr);
      }
      arr.push(items[i].id);
    }
  }
  const visited = new Set<string>();
  const calc = (id: string): number => {
    if (visited.has(id)) return 0;
    visited.add(id);
    const children = childrenByParent.get(id);
    if (!children || children.length === 0) return 0;
    let maxH = 0;
    for (let i = 0; i < children.length; i++) {
      const h = calc(children[i]);
      if (h > maxH) maxH = h;
    }
    return 1 + maxH;
  };
  return calc(rootId);
};

export const canPlaceUnderParent = <T extends { id: string; parentId?: string }>(
  items: T[],
  draggedId: string,
  newParentId: string | undefined,
  maxDepth: number = MAX_TREE_DEPTH
): boolean => {
  if (!newParentId) return true;
  if (hasCycle(items, draggedId, newParentId)) return false;
  const newDepth = getItemDepth(items, newParentId) + 1;
  const subtreeHeight = getSubtreeHeight(items, draggedId);
  return newDepth + subtreeHeight <= maxDepth;
};

export const findMatchingFeatureIds = (
  nodes: FeatureNode[],
  searchTerm: string
): { matchingIds: Set<string>; expandedIds: Set<string> } => {
  const matchingIds = new Set<string>();
  const expandedIds = new Set<string>();
  const lower = searchTerm.toLowerCase();

  const traverse = (list: FeatureNode[], parents: string[]): boolean => {
    let subtreeHasMatch = false;
    for (const node of list) {
      const selfMatches = node.name.toLowerCase().includes(lower);
      let childrenMatch = false;
      if (!node.isState && node.type !== 'numeric') {
        parents.push(node.id);
        childrenMatch = traverse(node.children, parents);
        parents.pop();
      }
      if (selfMatches) matchingIds.add(node.id);
      if (selfMatches || childrenMatch) {
        subtreeHasMatch = true;
        parents.forEach(p => expandedIds.add(p));
      }
    }
    return subtreeHasMatch;
  };

  traverse(nodes, []);
  return { matchingIds, expandedIds };
};

export const findMatchingEntityIds = (
  nodes: EntityNode[],
  searchTerm: string
): { matchingIds: Set<string>; expandedIds: Set<string> } => {
  const matchingIds = new Set<string>();
  const expandedIds = new Set<string>();
  const lower = searchTerm.toLowerCase();

  const traverse = (list: EntityNode[], parents: string[]): boolean => {
    let subtreeHasMatch = false;
    for (const node of list) {
      const selfMatches = node.name.toLowerCase().includes(lower);
      let childrenMatch = false;
      if (node.isGroup) {
        parents.push(node.id);
        childrenMatch = traverse(node.children, parents);
        parents.pop();
      }
      if (selfMatches) matchingIds.add(node.id);
      if (selfMatches || childrenMatch) {
        subtreeHasMatch = true;
        parents.forEach(p => expandedIds.add(p));
      }
    }
    return subtreeHasMatch;
  };

  traverse(nodes, []);
  return { matchingIds, expandedIds };
};
