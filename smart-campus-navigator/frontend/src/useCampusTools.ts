import { useEffect, useRef } from 'react';
import { api } from './api';
import type { RoutingMode } from './types';

interface ToolRegistry {
  registerTool(tool: { name: string; title: string; description: string; inputSchema: object;
    annotations: { readOnlyHint: boolean; untrustedContentHint: boolean };
    execute: (input: unknown) => Promise<unknown> }, options: { signal: AbortSignal }): void | Promise<void>;
}

// Progressive enhancement: ordinary browsers need no agent API to use the application.
export function useCampusTools(at?: string, studentId = 1) {
  const time = useRef(at);
  time.current = at;
  useEffect(() => {
    const context = (document as Document & { modelContext?: ToolRegistry }).modelContext;
    if (!context?.registerTool) return;
    const lifecycle = new AbortController();
    const register = async () => {
      try {
        await context.registerTool({
          name: 'list_campus_locations', title: 'List campus locations',
          description: 'Read the campus location IDs and names available in Campus Compass.',
          inputSchema: { type: 'object', properties: {}, additionalProperties: false },
          annotations: { readOnlyHint: true, untrustedContentHint: true },
          async execute(input) {
            if (!input || typeof input !== 'object' || Object.keys(input).length) throw new Error('Expected an empty object.');
            return (await api.locations()).map(({ id, name, type, mapped }) => ({ id, name, type, mapped }));
          },
        }, { signal: lifecycle.signal });
        await context.registerTool({
          name: 'compare_campus_routes', title: 'Compare campus walking routes',
          description: 'Read shortest, fastest and context-aware routes using the current campus conditions and active simulator time. Does not change the selected journey.',
          inputSchema: { type: 'object', properties: { sourceId: { type: 'integer', minimum: 1 }, destinationId: { type: 'integer', minimum: 1 } }, required: ['sourceId', 'destinationId'], additionalProperties: false },
          annotations: { readOnlyHint: true, untrustedContentHint: true },
          async execute(input) {
            if (!input || typeof input !== 'object' || Array.isArray(input)) throw new Error('Expected sourceId and destinationId.');
            const value = input as Record<string, unknown>;
            if (Object.keys(value).some(k => k !== 'sourceId' && k !== 'destinationId') || !Number.isSafeInteger(value.sourceId) || !Number.isSafeInteger(value.destinationId) || Number(value.sourceId) < 1 || Number(value.destinationId) < 1) throw new Error('Location IDs must be positive integers.');
            const modes: RoutingMode[] = ['SHORTEST', 'FASTEST', 'CONTEXT_AWARE'];
            return Promise.all(modes.map(async mode => {
              const route = await api.route(Number(value.sourceId), Number(value.destinationId), mode, time.current, studentId);
              return { mode, stops: route.route.map(l => l.name), distanceMeters: route.totalDistanceMeters, timeMinutes: route.estimatedTimeMinutes, reason: route.reason };
            }));
          },
        }, { signal: lifecycle.signal });
      } catch (error) { if (!lifecycle.signal.aborted) console.warn('Optional campus agent tools unavailable.', error); }
    };
    void register();
    return () => lifecycle.abort();
  }, [studentId]);
}
