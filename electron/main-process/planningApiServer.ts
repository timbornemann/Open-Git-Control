import { nativeMessage, readNativeLanguage } from './nativeMessage';
import { PLANNER_PRIORITIES, PLANNER_STATUSES } from './projectPlannerStore';
import { AUTH_HEADER_NAME, ApiError, SERVER_NAME } from './planningApiTypes';
import type { PlanningApiServerHandle, JsonObject, PlanningApiServerOptions, RequestContext } from './planningApiTypes';
import {
  getRepositories,
  getTabs,
  createTodoFromBody,
  ensureApiRepositoryProject,
  getTodos,
  parseStatus,
  queryOptionsFromUrl,
  cleanString,
} from './planningApiDomain';
import { handleProjectsRoute } from './planningProjectsController';
import { handleTodosRoute } from './planningTodosController';
import { startPlanningApiHost } from './planningApiServerHost';
import { getMcpTools, callMcpTool, handleMcpRpc } from './mcpServer';

export type { PlanningApiServerHandle };

type RouteResult = { handled: false } | { handled: true; value: unknown };

const unhandledRoute = (): RouteResult => ({ handled: false });

const handleHealthRoute = (ctx: RequestContext, resource: string): RouteResult => {
  if (resource !== 'health' || ctx.method !== 'GET') return unhandledRoute();

  return {
    handled: true,
    value: {
      name: SERVER_NAME,
      status: 'ok',
      baseUrl: `${ctx.baseUrl}/api/`,
      mcpUrl: `${ctx.baseUrl}/mcp`,
      auth: {
        required: true,
        headerName: AUTH_HEADER_NAME,
        bearerSupported: true,
      },
      statuses: PLANNER_STATUSES,
      priorities: PLANNER_PRIORITIES,
    },
  };
};

const handleTabsRoute = (ctx: RequestContext, resource: string | undefined, idOrAction: string | undefined, nested: string | undefined): RouteResult => {
  if (resource !== 'tabs') return unhandledRoute();
  if (!idOrAction && ctx.method === 'GET') return { handled: true, value: getTabs() };
  if (idOrAction && nested === 'todos' && ctx.method === 'GET') {
    return { handled: true, value: { todos: getTodos(queryOptionsFromUrl(ctx.url, { status: parseStatus(idOrAction, 'tab') })) } };
  }
  if (idOrAction && nested === 'todos' && ctx.method === 'POST') {
    return { handled: true, value: createTodoFromBody(ctx.body, parseStatus(idOrAction, 'tab')) };
  }
  return unhandledRoute();
};

const handleRepositoriesRoute = (ctx: RequestContext, resource: string | undefined, idOrAction: string | undefined): RouteResult => {
  if (resource !== 'repositories') return unhandledRoute();
  if (!idOrAction && ctx.method === 'GET') return { handled: true, value: { repositories: getRepositories() } };
  if (idOrAction === 'ensure' && ctx.method === 'POST') {
    return { handled: true, value: ensureApiRepositoryProject(ctx.body.repoPath) };
  }
  if (idOrAction === 'todos' && ctx.method === 'GET') {
    return { handled: true, value: { todos: getTodos(queryOptionsFromUrl(ctx.url, { kind: 'repository' })) } };
  }
  return unhandledRoute();
};

const handleAgentRoute = (ctx: RequestContext, resource: string | undefined, idOrAction: string | undefined): RouteResult => {
  if (resource === 'agent' && idOrAction === 'next' && ctx.method === 'GET') {
    return { handled: true, value: { todos: getTodos(queryOptionsFromUrl(ctx.url, { includeDone: false, limit: 20 })) } };
  }
  return unhandledRoute();
};

const handleMcpToolsRoute = async (
  ctx: RequestContext,
  resource: string | undefined,
  idOrAction: string | undefined,
  nested: string | undefined,
): Promise<RouteResult> => {
  if (resource !== 'mcp' || idOrAction !== 'tools') return unhandledRoute();
  if (!nested && ctx.method === 'GET') return { handled: true, value: { tools: getMcpTools() } };
  if (nested === 'call' && ctx.method === 'POST') {
    const name = cleanString(ctx.body.name);
    const args = (ctx.body.arguments && typeof ctx.body.arguments === 'object' ? ctx.body.arguments : {}) as JsonObject;
    return { handled: true, value: await callMcpTool(name, args) };
  }
  return unhandledRoute();
};

const routeApi = async (ctx: RequestContext): Promise<unknown> => {
  const [root, resource, idOrAction, nested] = ctx.segments;
  if (root !== 'api') throw new ApiError(404, 'NOT_FOUND', nativeMessage('backend.planningApiServer.routeNotFound'));

  if (!resource) {
    return apiIndex(ctx.baseUrl);
  }

  const healthRoute = handleHealthRoute(ctx, resource);
  if (healthRoute.handled) return healthRoute.value;

  if (resource === 'openapi.json' && ctx.method === 'GET') {
    return openApiSpec(ctx.baseUrl);
  }

  const projectsRoute = await handleProjectsRoute(ctx);
  if (projectsRoute.handled) return projectsRoute.value;

  const todosRoute = await handleTodosRoute(ctx);
  if (todosRoute.handled) return todosRoute.value;

  const tabsRoute = handleTabsRoute(ctx, resource, idOrAction, nested);
  if (tabsRoute.handled) return tabsRoute.value;

  const repositoriesRoute = handleRepositoriesRoute(ctx, resource, idOrAction);
  if (repositoriesRoute.handled) return repositoriesRoute.value;

  const agentRoute = handleAgentRoute(ctx, resource, idOrAction);
  if (agentRoute.handled) return agentRoute.value;

  const mcpToolsRoute = await handleMcpToolsRoute(ctx, resource, idOrAction, nested);
  if (mcpToolsRoute.handled) return mcpToolsRoute.value;

  throw new ApiError(404, 'NOT_FOUND', nativeMessage('backend.planningApiServer.routeNotFound'));
};

export async function startPlanningApiServer(options: PlanningApiServerOptions = {}): Promise<PlanningApiServerHandle> {
  const serverVersion = options.serverVersion?.trim() || '0.0.0';
  return startPlanningApiHost(options, {
    routeApi,
    handleMcpRpc: (payload) => handleMcpRpc(payload, serverVersion),
  });
}

// Escape catalog text before adding markup for code examples supplied by the app.
const escapeHtml = (value: string): string => value.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

const helpText = (key: string, code: Record<string, string> = {}): string =>
  escapeHtml(nativeMessage(`planner.help.${key}`)).replace(/\{(\w+)\}/g, (placeholder, name: string) =>
    Object.hasOwn(code, name) ? `<code>${escapeHtml(code[name])}</code>` : placeholder,
  );

const apiIndex = (baseUrl: string): string => {
  const exampleToken = nativeMessage('planner.help.exampleToken');
  return `<!doctype html>
<html lang="${readNativeLanguage()}">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <title>${helpText('title')}</title>
  <style>
    :root { color-scheme: dark; font-family: Inter, Segoe UI, Arial, sans-serif; background: #101418; color: #e7edf2; }
    body { margin: 0; padding: 32px; line-height: 1.5; }
    main { max-width: 1120px; margin: 0 auto; }
    h1, h2 { line-height: 1.2; }
    code, pre { background: #161d24; border: 1px solid #2a3642; border-radius: 6px; }
    code { padding: 2px 5px; }
    pre { padding: 14px; overflow: auto; }
    table { width: 100%; border-collapse: collapse; margin: 16px 0 28px; font-size: 14px; }
    th, td { border-bottom: 1px solid #2a3642; padding: 9px 8px; text-align: left; vertical-align: top; }
    th { color: #93b8d7; font-size: 12px; text-transform: uppercase; letter-spacing: .04em; }
    a { color: #76b7e6; }
  </style>
</head>
<body>
<main>
  <h1>${helpText('title')}</h1>
  <p>${helpText('intro', { apiUrl: `${baseUrl}/api/`, mcpUrl: `${baseUrl}/mcp` })}</p>
  <p>${helpText('auth', { header: `${AUTH_HEADER_NAME}: ${exampleToken}`, bearer: `Authorization: Bearer ${exampleToken}` })}</p>

  <h2>${helpText('rest')}</h2>
  <table>
    <thead><tr><th>${helpText('method')}</th><th>${helpText('path')}</th><th>${helpText('purpose')}</th></tr></thead>
    <tbody>
      <tr><td>GET</td><td><code>/api/health</code></td><td>${helpText('health')}</td></tr>
      <tr><td>GET</td><td><code>/api/openapi.json</code></td><td>${helpText('openApi')}</td></tr>
      <tr><td>GET/POST</td><td><code>/api/projects</code></td><td>${helpText('projects')}</td></tr>
      <tr><td>GET/PATCH/DELETE</td><td><code>/api/projects/:projectId</code></td><td>${helpText('project')}</td></tr>
      <tr><td>GET/POST</td><td><code>/api/projects/:projectId/todos</code></td><td>${helpText('projectTodos')}</td></tr>
      <tr><td>GET</td><td><code>/api/repositories</code></td><td>${helpText('repositories')}</td></tr>
      <tr><td>POST</td><td><code>/api/repositories/ensure</code></td><td>${helpText('ensureRepository', { repoPath: 'repoPath' })}</td></tr>
      <tr><td>GET/POST</td><td><code>/api/todos</code></td><td>${helpText('todos')}</td></tr>
      <tr><td>GET/PATCH/DELETE</td><td><code>/api/todos/:todoId</code></td><td>${helpText('todo')}</td></tr>
      <tr><td>POST</td><td><code>/api/todos/:todoId/move</code></td><td>${helpText('moveTodo')}</td></tr>
      <tr><td>GET</td><td><code>/api/mcp/tools</code></td><td>${helpText('tools')}</td></tr>
      <tr><td>POST</td><td><code>/api/mcp/tools/call</code></td><td>${helpText('callTool', { request: '{"name":"get_next_todos","arguments":{...}}' })}</td></tr>
    </tbody>
  </table>

  <h2>${helpText('rpc')}</h2>
  <p>${helpText('rpcHelp', { endpoint: '/mcp', initialize: 'initialize', list: 'tools/list', call: 'tools/call' })}</p>
  <pre>curl -X POST "${baseUrl}/mcp" -H "${AUTH_HEADER_NAME}: ${escapeHtml(exampleToken)}" -H "content-type: application/json" -d "{\"jsonrpc\":\"2.0\",\"id\":1,\"method\":\"tools/list\"}"</pre>
</main>
</body>
</html>`;
};

const openApiSpec = (baseUrl: string): JsonObject => ({
  openapi: '3.1.0',
  info: {
    title: nativeMessage('planner.spec.title'),
    version: '1.0.0',
    description: nativeMessage('planner.spec.description'),
  },
  servers: [{ url: `${baseUrl}/api` }],
  components: {
    securitySchemes: {
      openGitControlToken: {
        type: 'apiKey',
        in: 'header',
        name: AUTH_HEADER_NAME,
      },
      bearerToken: {
        type: 'http',
        scheme: 'bearer',
      },
    },
    schemas: {
      PlannerStatus: { type: 'string', enum: PLANNER_STATUSES },
      PlannerPriority: { type: 'string', enum: PLANNER_PRIORITIES },
    },
  },
  security: [{ openGitControlToken: [] }, { bearerToken: [] }],
  paths: {
    '/health': { get: { summary: nativeMessage('planner.spec.health'), security: [] } },
    '/projects': {
      get: { summary: nativeMessage('planner.spec.listProjects') },
      post: { summary: nativeMessage('planner.spec.createProject') },
    },
    '/projects/{projectId}': {
      get: { summary: nativeMessage('planner.spec.getProject') },
      patch: { summary: nativeMessage('planner.spec.updateProject') },
      delete: { summary: nativeMessage('planner.spec.deleteProject') },
    },
    '/projects/{projectId}/todos': {
      get: { summary: nativeMessage('planner.spec.listProjectTodos') },
      post: { summary: nativeMessage('planner.spec.createProjectTodo') },
    },
    '/repositories': { get: { summary: nativeMessage('planner.spec.repositories') } },
    '/repositories/ensure': { post: { summary: nativeMessage('planner.spec.ensureRepository') } },
    '/repositories/todos': { get: { summary: nativeMessage('planner.spec.repositoryTodos') } },
    '/todos': {
      get: { summary: nativeMessage('planner.spec.listTodos') },
      post: { summary: nativeMessage('planner.spec.createTodo') },
    },
    '/todos/next': { get: { summary: nativeMessage('planner.spec.nextTodos') } },
    '/todos/{todoId}': {
      get: { summary: nativeMessage('planner.spec.getTodo') },
      patch: { summary: nativeMessage('planner.spec.updateTodo') },
      delete: { summary: nativeMessage('planner.spec.deleteTodo') },
    },
    '/todos/{todoId}/move': { post: { summary: nativeMessage('planner.spec.moveTodo') } },
    '/tabs': { get: { summary: nativeMessage('planner.spec.listTabs') } },
    '/tabs/{tab}/todos': {
      get: { summary: nativeMessage('planner.spec.listTabTodos') },
      post: { summary: nativeMessage('planner.spec.createTabTodo') },
    },
    '/agent/next': { get: { summary: nativeMessage('planner.spec.nextAgentTodos') } },
    '/mcp/tools': { get: { summary: nativeMessage('planner.spec.listTools') } },
    '/mcp/tools/call': { post: { summary: nativeMessage('planner.spec.callTool') } },
  },
});
