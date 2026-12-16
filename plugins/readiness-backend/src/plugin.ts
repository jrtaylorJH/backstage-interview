import {
  coreServices,
  createBackendPlugin,
} from '@backstage/backend-plugin-api';
import { catalogServiceRef } from '@backstage/plugin-catalog-node';
import { createRouter } from './router';

// Backend plugin entry point: mounts the readiness Express router under /api/readiness
export const readinessPlugin = createBackendPlugin({
  pluginId: 'readiness',
  register(env) {
    env.registerInit({
      deps: {
        httpRouter: coreServices.httpRouter,
        config: coreServices.rootConfig,
        auth: coreServices.auth,
        catalog: catalogServiceRef,
      },
      async init({ httpRouter, config, auth, catalog }) {
        httpRouter.use(await createRouter({ config, auth, catalog }));
        // Allow CI pipelines and scheduled jobs to trigger scorecard refreshes directly
        httpRouter.addAuthPolicy({
          path: '/refresh',
          allow: 'unauthenticated',
        });
      },
    });
  },
});
