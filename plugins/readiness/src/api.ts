// Frontend Utility API contract and HTTP client for the readiness backend
import {
  createApiRef,
  DiscoveryApi,
  FetchApi,
} from '@backstage/frontend-plugin-api';

export interface ServiceScore {
  entityRef: string;
  name: string;
  owner: string;
  ownerDisplayName?: string;
  system?: string;
  score: number;
  teamAverage: number;
  status: string;
  rules: Array<{ id: string; label: string; passed: boolean; weight: number }>;
}

export interface ReadinessResponse {
  ok: boolean;
  scores: ServiceScore[];
  threshold: number;
}

export interface ReadinessApi {
  getScores(params?: {
    search?: string;
    minScore?: string;
  }): Promise<ReadinessResponse>;
  refreshScores(overrides?: {
    rules?: any[];
    passingThreshold?: number;
  }): Promise<any>;
}

// Backstage dependency-injection token used by components via useApi(readinessApiRef)
export const readinessApiRef = createApiRef<ReadinessApi>().with({
  id: 'plugin.readiness.api',
});

export class ReadinessClient implements ReadinessApi {
  constructor(
    private readonly deps: { discoveryApi: DiscoveryApi; fetchApi: FetchApi },
  ) {}

  async getScores(params?: {
    search?: string;
    minScore?: string;
  }): Promise<ReadinessResponse> {
    const baseUrl = await this.deps.discoveryApi.getBaseUrl('readiness');
    const query = new URLSearchParams();
    if (params?.search) query.set('search', params.search);
    if (params?.minScore) query.set('minScore', params.minScore);
    const qs = query.toString();
    const res = await this.deps.fetchApi.fetch(
      qs ? `${baseUrl}/scores?${qs}` : `${baseUrl}/scores`,
    );
    return (await res.json()) as ReadinessResponse;
  }

  async refreshScores(overrides?: {
    rules?: any[];
    passingThreshold?: number;
  }): Promise<any> {
    const baseUrl = await this.deps.discoveryApi.getBaseUrl('readiness');
    const res = await this.deps.fetchApi.fetch(`${baseUrl}/refresh`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(overrides ?? {}),
    });
    return (await res.json()) as any;
  }
}
