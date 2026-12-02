import { nativeMessage, nativeErrorMessage } from './nativeMessage';
import { PLANNER_PRIORITIES, PLANNER_STATUSES, createPlannedProject, deletePlannerItem } from './projectPlannerStore';
import type { JsonObject } from './planningApiTypes';
import { MCP_PROTOCOL_VERSION, SERVER_NAME, ApiError } from './planningApiTypes';
import {
  cleanString,
  getRepositories,
  getTabs,
  createTodoFromBody,
  ensureApiRepositoryProject,
  getTodos,
  listProjectsForTool,
  moveTodoFromBody,
  toolTodoOptions,
  updateTodoFromBody,
} from './planningApiDomain';

export const callMcpTool = async (name: string, args: JsonObject): Promise<unknown> => {
  switch (name) {
    case 'list_tabs':
      return getTabs();
    case 'list_projects':
      return listProjectsForTool(args);
    case 'list_repositories':
      return { repositories: getRepositories() };
    case 'list_todos':
      return { todos: getTodos(toolTodoOptions(args)) };
    case 'get_next_todos':
      return { todos: getTodos(toolTodoOptions(args, { includeDone: false, limit: 20 })) };
    case 'create_project':
      return createPlannedProject({
        name: cleanString(args.name),
        description: cleanString(args.description),
      });
    case 'ensure_repository_project':
      return ensureApiRepositoryProject(args.repoPath);
    case 'create_todo': {
      return createTodoFromBody(args);
    }
    case 'update_todo': {
      const itemId = cleanString(args.itemId);
      if (!itemId) throw new ApiError(400, 'TODO_REQUIRED', nativeMessage('backend.mcpServer.itemidRequired'));
      return updateTodoFromBody(itemId, args);
    }
    case 'move_todo': {
      const itemId = cleanString(args.itemId);
      if (!itemId) throw new ApiError(400, 'TODO_REQUIRED', nativeMessage('backend.mcpServer.itemidRequired'));
      return moveTodoFromBody(itemId, args);
    }
    case 'delete_todo': {
      const itemId = cleanString(args.itemId);
      if (!itemId) throw new ApiError(400, 'TODO_REQUIRED', nativeMessage('backend.mcpServer.itemidRequired'));
      deletePlannerItem(itemId);
      return { deleted: true };
    }
    default:
      throw new ApiError(404, 'TOOL_NOT_FOUND', nativeMessage('backend.mcpServer.unknownToolName', { name }));
  }
};

export const getMcpTools = () => [
  {
    name: 'list_tabs',
    title: nativeMessage('planner.tools.list_tabs.title'),
    description: nativeMessage('planner.tools.list_tabs.description'),
    inputSchema: { type: 'object', properties: {} },
  },
  {
    name: 'list_projects',
    title: nativeMessage('planner.tools.list_projects.title'),
    description: nativeMessage('planner.tools.list_projects.description'),
    inputSchema: {
      type: 'object',
      properties: {
        kind: { type: 'string', enum: ['repository', 'planned'] },
        includeTodos: { type: 'boolean' },
        includeDone: { type: 'boolean' },
      },
    },
  },
  {
    name: 'list_repositories',
    title: nativeMessage('planner.tools.list_repositories.title'),
    description: nativeMessage('planner.tools.list_repositories.description'),
    inputSchema: { type: 'object', properties: {} },
  },
  {
    name: 'list_todos',
    title: nativeMessage('planner.tools.list_todos.title'),
    description: nativeMessage('planner.tools.list_todos.description'),
    inputSchema: todoFilterSchema(),
  },
  {
    name: 'get_next_todos',
    title: nativeMessage('planner.tools.get_next_todos.title'),
    description: nativeMessage('planner.tools.get_next_todos.description'),
    inputSchema: todoFilterSchema(),
  },
  {
    name: 'create_project',
    title: nativeMessage('planner.tools.create_project.title'),
    description: nativeMessage('planner.tools.create_project.description'),
    inputSchema: {
      type: 'object',
      properties: {
        name: { type: 'string' },
        description: { type: 'string' },
      },
      required: ['name'],
    },
  },
  {
    name: 'ensure_repository_project',
    title: nativeMessage('planner.tools.ensure_repository_project.title'),
    description: nativeMessage('planner.tools.ensure_repository_project.description'),
    inputSchema: {
      type: 'object',
      properties: {
        repoPath: { type: 'string' },
      },
      required: ['repoPath'],
    },
  },
  {
    name: 'create_todo',
    title: nativeMessage('planner.tools.create_todo.title'),
    description: nativeMessage('planner.tools.create_todo.description'),
    inputSchema: todoMutationSchema(['title']),
  },
  {
    name: 'update_todo',
    title: nativeMessage('planner.tools.update_todo.title'),
    description: nativeMessage('planner.tools.update_todo.description'),
    inputSchema: todoMutationSchema(['itemId']),
  },
  {
    name: 'move_todo',
    title: nativeMessage('planner.tools.move_todo.title'),
    description: nativeMessage('planner.tools.move_todo.description'),
    inputSchema: {
      type: 'object',
      properties: {
        itemId: { type: 'string' },
        status: { type: 'string', enum: PLANNER_STATUSES },
        tab: { type: 'string' },
        projectId: { type: 'string' },
        projectName: { type: 'string' },
        repoPath: { type: 'string' },
      },
      required: ['itemId'],
    },
  },
  {
    name: 'delete_todo',
    title: nativeMessage('planner.tools.delete_todo.title'),
    description: nativeMessage('planner.tools.delete_todo.description'),
    inputSchema: {
      type: 'object',
      properties: {
        itemId: { type: 'string' },
      },
      required: ['itemId'],
    },
  },
];

export const handleMcpRpc = async (payload: unknown, serverVersion: string): Promise<unknown> => {
  if (Array.isArray(payload)) {
    if (payload.length === 0) {
      return jsonRpcError(null, -32600, nativeMessage('backend.mcpServer.invalidRequest'));
    }
    const responses = (await Promise.all(payload.map((entry) => handleMcpMessage(entry, serverVersion)))).filter((entry) => entry !== null);
    return responses.length > 0 ? responses : null;
  }
  return handleMcpMessage(payload, serverVersion);
};

function todoFilterSchema(): JsonObject {
  return {
    type: 'object',
    properties: {
      projectId: { type: 'string' },
      projectName: { type: 'string' },
      repoPath: { type: 'string' },
      status: { type: 'string', enum: PLANNER_STATUSES },
      tab: { type: 'string', description: nativeMessage('planner.tools.statusAlias') },
      priority: { type: 'string', enum: PLANNER_PRIORITIES },
      tag: { type: 'string' },
      query: { type: 'string' },
      includeDone: { type: 'boolean' },
      limit: { type: 'number' },
      sort: { type: 'string', enum: ['urgency', 'updated'] },
    },
  };
}

function todoMutationSchema(required: string[]): JsonObject {
  return {
    type: 'object',
    properties: {
      itemId: { type: 'string' },
      projectId: { type: 'string' },
      projectName: { type: 'string' },
      repoPath: { type: 'string' },
      title: { type: 'string' },
      description: { type: 'string' },
      priority: { type: 'string', enum: PLANNER_PRIORITIES },
      status: { type: 'string', enum: PLANNER_STATUSES },
      tab: { type: 'string' },
      tags: {
        oneOf: [{ type: 'array', items: { type: 'string' } }, { type: 'string' }],
      },
    },
    required,
  };
}

const hasOwn = (value: JsonObject, key: string): boolean => Object.prototype.hasOwnProperty.call(value, key);

const isValidRequestId = (value: unknown): value is string | number | null => value === null || typeof value === 'string' || typeof value === 'number';

const isJsonObject = (value: unknown): value is JsonObject => Boolean(value) && typeof value === 'object' && !Array.isArray(value);

const isStructuredValue = (value: unknown): boolean => isJsonObject(value) || Array.isArray(value);

const handleMcpMessage = async (message: unknown, serverVersion: string): Promise<unknown> => {
  if (!isJsonObject(message)) {
    return jsonRpcError(null, -32600, nativeMessage('backend.mcpServer.invalidRequest'));
  }

  const request = message;
  const hasId = hasOwn(request, 'id');
  const isNotification = !hasId;
  const id = hasId ? request.id : null;
  const method = typeof request.method === 'string' ? request.method : '';
  const rawParams = request.params === undefined ? {} : request.params;

  if (request.jsonrpc !== '2.0' || !method || (hasId && !isValidRequestId(id)) || !isStructuredValue(rawParams)) {
    return isNotification ? null : jsonRpcError(null, -32600, nativeMessage('backend.mcpServer.invalidRequest'));
  }

  // A JSON-RPC notification is a valid request without an id. It is still
  // executed, but it must never receive a result or an error response.
  try {
    let response: JsonObject;
    switch (method) {
      case 'initialize':
        response = jsonRpcResult(id, {
          protocolVersion: MCP_PROTOCOL_VERSION,
          capabilities: {
            tools: {
              listChanged: false,
            },
          },
          serverInfo: {
            name: SERVER_NAME,
            title: nativeMessage('planner.tools.serverName'),
            version: serverVersion,
          },
          instructions: nativeMessage('planner.tools.instructions'),
        });
        break;
      case 'notifications/initialized':
        response = jsonRpcResult(id, {});
        break;
      case 'ping':
        response = jsonRpcResult(id, {});
        break;
      case 'tools/list':
        response = jsonRpcResult(id, { tools: getMcpTools() });
        break;
      case 'tools/call': {
        if (!isJsonObject(rawParams)) {
          response = jsonRpcError(id, -32602, nativeMessage('backend.mcpServer.invalidParams'));
          break;
        }
        const params = rawParams;
        const toolName = cleanString(params.name);
        const args = isJsonObject(params.arguments) ? params.arguments : {};
        const structuredContent = await callMcpTool(toolName, args);
        response = jsonRpcResult(id, {
          content: [{ type: 'text', text: JSON.stringify(structuredContent, null, 2) }],
          structuredContent,
          isError: false,
        });
        break;
      }
      default:
        response = jsonRpcError(id, -32601, nativeMessage('backend.mcpServer.methodNotFoundMethod', { method }));
        break;
    }
    return isNotification ? null : response;
  } catch (error) {
    const apiError = error instanceof ApiError ? error : null;
    const response = jsonRpcResult(id, {
      content: [{ type: 'text', text: apiError ? `${apiError.code}: ${apiError.message}` : nativeErrorMessage(error) }],
      ...(apiError ? { structuredContent: { error: { code: apiError.code, message: apiError.message } } } : {}),
      isError: true,
    });
    return isNotification ? null : response;
  }
};

const jsonRpcResult = (id: unknown, result: unknown): JsonObject => ({
  jsonrpc: '2.0',
  id: id ?? null,
  result,
});

const jsonRpcError = (id: unknown, code: number, message: string): JsonObject => ({
  jsonrpc: '2.0',
  id: id ?? null,
  error: { code, message },
});
