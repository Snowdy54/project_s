import type {
  NodeCategory,
  SkillEdgeData,
  SkillNodeData,
} from '../types/roadmap';
import type { BackendRoadmapNode } from './api';

const VALID_NODE_CATEGORIES = new Set<NodeCategory>([
  'теория',
  'верстка',
  'программирование',
  'инструменты',
  'фреймворки',
  'архитектура и данные',
  'качество кода',
]);

function normalizeNodeCategory(tags?: string[]): NodeCategory {
  const first = tags?.[0]?.trim().toLowerCase() as NodeCategory | undefined;
  return first && VALID_NODE_CATEGORIES.has(first) ? first : 'программирование';
}

export function mapBackendNodesToCanvas(backendNodes: BackendRoadmapNode[]): {
  nodes: SkillNodeData[];
  edges: SkillEdgeData[];
} {
  const nodeById = new Map(backendNodes.map((bn) => [bn.id, bn]));
  const hasExplicitDeps = backendNodes.some(
    (bn) => Array.isArray(bn.dependencies) && bn.dependencies.length > 0
  );

  const nodes: SkillNodeData[] = backendNodes.map((bn, idx) => {
    const y = bn.pos_y || (idx % 2 === 0 ? 220 : 360);
    const deps = Array.isArray(bn.dependencies) ? bn.dependencies : [];
    const prerequisites = hasExplicitDeps
      ? deps
          .map((depId) => nodeById.get(depId)?.name)
          .filter((name): name is string => Boolean(name))
      : idx > 0
        ? [backendNodes[idx - 1].name]
        : [];

    return {
      id: `db-${bn.id}`,
      title: bn.name,
      category: normalizeNodeCategory(bn.tags),
      difficulty: bn.difficulty,
      status: bn.status,
      x: bn.pos_x || 160 + idx * 200,
      y,
      labelPosition: y < 140 ? 'bottom' : idx % 2 === 0 ? 'top' : 'bottom',
      isRoot: hasExplicitDeps ? deps.length === 0 : idx === 0,
      description: bn.description || bn.name,
      prerequisites,
      resources: [],
    };
  });

  const edges: SkillEdgeData[] = hasExplicitDeps
    ? backendNodes.flatMap((bn) =>
        (bn.dependencies ?? [])
          .filter((depId) => nodeById.has(depId))
          .map((depId) => ({
            id: `db-e-${depId}-${bn.id}`,
            source: `db-${depId}`,
            target: `db-${bn.id}`,
          }))
      )
    : backendNodes.slice(1).map((bn, idx) => ({
        id: `db-e-${backendNodes[idx].id}-${bn.id}`,
        source: `db-${backendNodes[idx].id}`,
        target: `db-${bn.id}`,
      }));

  return { nodes, edges };
}

export function computeEdgePath(
  source: Pick<SkillNodeData, 'id' | 'x' | 'y'>,
  target: Pick<SkillNodeData, 'id' | 'x' | 'y'>,
  allNodes: Array<Pick<SkillNodeData, 'id' | 'x' | 'y'>> = []
): string {
  const dx = Math.abs(target.x - source.x);
  const dy = Math.abs(target.y - source.y);

  // Для длинных почти горизонтальных связей добавляем мягкую дугу Безье в обход соседних узлов
  if (dx > 200 && dy < 30) {
    const minX = Math.min(source.x, target.x) + 40;
    const maxX = Math.max(source.x, target.x) - 40;
    const midY = (source.y + target.y) / 2;

    let nodesAbove = 0;
    let nodesBelow = 0;
    for (const n of allNodes) {
      if (n.id === source.id || n.id === target.id) continue;
      if (n.x >= minX && n.x <= maxX) {
        if (n.y < midY && midY - n.y < 95) nodesAbove++;
        if (n.y >= midY && n.y - midY < 95) nodesBelow++;
      }
    }

    const archOffset = nodesAbove <= nodesBelow ? -42 : 42;
    const c1x = source.x + (target.x - source.x) * 0.35;
    const c2x = source.x + (target.x - source.x) * 0.65;
    return `M ${source.x} ${source.y} C ${c1x} ${source.y + archOffset}, ${c2x} ${target.y + archOffset}, ${target.x} ${target.y}`;
  }

  const curveX = Math.max(dx * 0.5, 40);
  const signX = target.x >= source.x ? 1 : -1;
  const c1x = source.x + curveX * signX;
  const c1y = source.y;
  const c2x = target.x - curveX * signX;
  const c2y = target.y;

  return `M ${source.x} ${source.y} C ${c1x} ${c1y}, ${c2x} ${c2y}, ${target.x} ${target.y}`;
}
