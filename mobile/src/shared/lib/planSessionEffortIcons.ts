export type PlanSessionEffortIconName = 'Waves' | 'Zap';

export function getPlanSessionEffortIconNames(depthMarks: number): PlanSessionEffortIconName[] {
  if (depthMarks <= 0) return ['Waves'];
  return Array.from({ length: depthMarks }, () => 'Zap');
}
