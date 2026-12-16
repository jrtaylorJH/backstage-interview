// Frontend plugin registration: wires the /readiness route, sidebar nav item, and API client
import AssessmentIcon from '@material-ui/icons/Assessment';
import {
  ApiBlueprint,
  createFrontendPlugin,
  createRouteRef,
  discoveryApiRef,
  fetchApiRef,
  PageBlueprint,
} from '@backstage/frontend-plugin-api';
import { readinessApiRef, ReadinessClient } from './api';

const rootRouteRef = createRouteRef();

const readinessPage = PageBlueprint.make({
  params: {
    path: '/readiness',
    title: 'Readiness',
    icon: <AssessmentIcon />,
    routeRef: rootRouteRef,
    loader: () => import('./ReadinessPage').then(m => <m.ReadinessPage />),
  },
});

const readinessApi = ApiBlueprint.make({
  params: defineParams =>
    defineParams({
      api: readinessApiRef,
      deps: { discoveryApi: discoveryApiRef, fetchApi: fetchApiRef },
      factory: deps => new ReadinessClient(deps),
    }),
});

export const readinessPlugin = createFrontendPlugin({
  pluginId: 'readiness',
  title: 'Readiness',
  icon: <AssessmentIcon />,
  routes: { root: rootRouteRef },
  extensions: [readinessPage, readinessApi],
});

export default readinessPlugin;
