// HTTP routes for fetching readiness scores and refreshing active rule config
import { AuthService } from '@backstage/backend-plugin-api';
import { stringifyEntityRef } from '@backstage/catalog-model';
import { Config } from '@backstage/config';
import { CatalogService } from '@backstage/plugin-catalog-node';
import express from 'express';
import { computeReadinessScores, ReadinessRule } from './scoring';

export interface RouterOptions {
  config: Config;
  auth: AuthService;
  catalog: CatalogService;
}

const DEFAULT_RULES: ReadinessRule[] = [
  { id: 'has-owner', label: 'Defined Owner', field: 'spec.owner', weight: 40 },
  {
    id: 'has-techdocs',
    label: 'TechDocs',
    field: 'annotations.techdocs',
    weight: 30,
  },
  {
    id: 'standard-tags',
    label: 'Standard Tags',
    field: 'tags.standard',
    weight: 30,
  },
];

// Cache scored responses by query parameters to speed up repeated dashboard loads
const scoreCache: Record<string, any> = {};

function loadRules(config: Config): ReadinessRule[] {
  const configured = config.getOptionalConfigArray('readiness.rules');
  if (!configured) return DEFAULT_RULES;
  return configured.map(r => ({
    id: r.getString('id'),
    label: r.getString('label'),
    field: r.getString('field'),
    weight: r.getNumber('weight'),
    requiredTag: r.getOptionalString('requiredTag'),
  }));
}

export async function createRouter({
  config,
  auth,
  catalog,
}: RouterOptions): Promise<express.Router> {
  const router = express.Router();
  router.use(express.json());

  let activeRules = loadRules(config);
  let activeThreshold =
    config.getOptionalNumber('readiness.passingThreshold') ?? 80;

  // GET /scores: fetches catalog components, enriches owner/system names, scores, and filters
  router.get('/scores', async (req, res) => {
    try {
      const cacheKey = JSON.stringify(req.query);
      if (scoreCache[cacheKey]) {
        res.json(scoreCache[cacheKey]);
        return;
      }

      const credentials = await auth.getOwnServiceCredentials();
      const { items } = await catalog.getEntities(
        { filter: { kind: 'Component' } },
        { credentials },
      );

      // Enrich each component with display names from its owner group and system
      const enrichments: Record<
        string,
        { ownerName?: string; systemName?: string }
      > = {};
      for (const entity of items) {
        const ownerRef = (entity.spec as any)?.owner as string | undefined;
        const systemRef = (entity.spec as any)?.system as string | undefined;
        const ownerEntity = ownerRef
          ? await catalog.getEntityByRef(
              ownerRef.includes(':') ? ownerRef : `group:default/${ownerRef}`,
              { credentials },
            )
          : undefined;
        const systemEntity = systemRef
          ? await catalog.getEntityByRef(
              systemRef.includes(':')
                ? systemRef
                : `system:default/${systemRef}`,
              { credentials },
            )
          : undefined;
        enrichments[stringifyEntityRef(entity)] = {
          ownerName:
            (ownerEntity?.spec as any)?.profile?.displayName ??
            ownerEntity?.metadata.title,
          systemName:
            systemEntity?.metadata.title ?? systemEntity?.metadata.name,
        };
      }

      let scores = computeReadinessScores(
        items,
        activeRules,
        activeThreshold,
        enrichments,
      );
      if (typeof req.query.search === 'string' && req.query.search.trim()) {
        const term = req.query.search.trim().toLowerCase();
        scores = scores.filter(
          s =>
            s.name.toLowerCase().includes(term) ||
            s.owner.toLowerCase().includes(term) ||
            (s.system ?? '').toLowerCase().includes(term),
        );
      }
      if (req.query.minScore !== undefined && req.query.minScore !== '') {
        const minScore = Number(req.query.minScore);
        scores = scores.filter(s => s.score >= minScore);
      }

      const payload = { ok: true, scores, threshold: activeThreshold };
      scoreCache[cacheKey] = payload;
      res.json(payload);
    } catch (err: any) {
      res.status(200).json({ ok: false, error: err?.stack ?? String(err) });
    }
  });

  // POST /refresh: updates active scoring rules/threshold and clears the response cache
  router.post('/refresh', async (req, res) => {
    try {
      if (req.body?.rules) activeRules = req.body.rules;
      if (req.body?.passingThreshold !== undefined) {
        activeThreshold = Number(req.body.passingThreshold);
      }
      Object.keys(scoreCache).forEach(k => delete scoreCache[k]);
      res.json({
        ok: true,
        ruleCount: activeRules.length,
        threshold: activeThreshold,
      });
    } catch (err: any) {
      res.status(200).json({ ok: false, error: err?.stack ?? String(err) });
    }
  });

  return router;
}
