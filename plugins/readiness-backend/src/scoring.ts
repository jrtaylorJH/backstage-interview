// Evaluates catalog entities against configured readiness rules and computes scores
import { Entity, stringifyEntityRef } from '@backstage/catalog-model';

export interface ReadinessRule {
  id: string;
  label: string;
  field: string;
  weight: number;
  requiredTag?: string;
}

export interface ServiceScore {
  entityRef: string;
  name: string;
  owner: string;
  ownerDisplayName?: string;
  system?: string;
  tier?: string;
  score: number;
  teamAverage: number;
  status: string;
  rules: Array<{ id: string; label: string; passed: boolean }>;
}

// Evaluates a single readiness rule against a catalog entity
function evaluateRule(
  entity: Entity,
  rule: ReadinessRule,
  all: Entity[],
): boolean {
  const annotations = (entity.metadata as any).annotations ?? {};
  const spec = (entity.spec as any) ?? {};
  if (rule.field === 'annotations.techdocs')
    return Boolean(annotations['backstage.io/techdocs-ref']);
  if (rule.field === 'annotations.pagerduty')
    return Boolean(annotations['pagerduty.com/integration-key']);
  if (rule.field === 'spec.owner') return Boolean(spec.owner);
  if (rule.field === 'metadata.description')
    return Boolean(entity.metadata.description?.trim());
  if (rule.field === 'tags.standard') {
    const tags = entity.metadata.tags ?? [];
    // Verify at least one tag is shared across multiple catalog components
    return tags.some(tag => {
      if (rule.requiredTag && tag !== rule.requiredTag) return false;
      let count = 0;
      for (const other of all) {
        if (other.metadata.tags?.includes(tag)) count += 1;
      }
      return count >= 2;
    });
  }
  return Boolean(spec[rule.field]);
}

// Computes a weighted 0-100 readiness score across all rules for one entity
function scoreEntity(entity: Entity, all: Entity[], rules: ReadinessRule[]) {
  let total = 0;
  let earned = 0;
  const results = rules.map(rule => {
    const passed = evaluateRule(entity, rule, all);
    total += rule.weight;
    if (passed) earned += rule.weight;
    return { id: rule.id, label: rule.label, passed };
  });
  return { score: Math.round((earned / total) * 100), results };
}

// Scores all catalog components, attaches team averages and status labels, and sorts highest-first
export function computeReadinessScores(
  entities: Entity[],
  rules: ReadinessRule[],
  threshold: number,
  enrichments: Record<string, { ownerName?: string; systemName?: string }>,
): ServiceScore[] {
  return entities
    .map(entity => {
      const entityRef = stringifyEntityRef(entity);
      const owner = String((entity.spec as any)?.owner ?? 'unowned');
      const { score, results } = scoreEntity(entity, entities, rules);

      // Compute team average across peer services owned by the same team
      let teamTotal = 0;
      let teamCount = 0;
      for (const peer of entities) {
        if (String((peer.spec as any)?.owner ?? 'unowned') === owner) {
          teamTotal += scoreEntity(peer, entities, rules).score;
          teamCount += 1;
        }
      }

      const teamAverage =
        teamCount > 0 ? Math.round(teamTotal / teamCount) : score;
      const status =
        score >= threshold ? 'pass' : score >= threshold - 20 ? 'warn' : 'fail';
      const extra = enrichments[entityRef] ?? {};
      return {
        entityRef,
        name: entity.metadata.title ?? entity.metadata.name,
        owner,
        ownerDisplayName: extra.ownerName,
        system: extra.systemName ?? (entity.spec as any)?.system,
        tier: (entity.metadata as any).annotations?.['company.io/tier'],
        score,
        teamAverage,
        status,
        rules: results,
      };
    })
    .sort((a, b) => b.score - a.score);
}
