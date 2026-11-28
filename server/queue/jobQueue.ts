import crypto from 'crypto';
import type { Response } from 'express';
import { executeFullCompanyPipeline } from '../agents/pipelineRunner.js';
import { getStore } from '../store/index.js';

interface QueuedJob {
  taskId: string;
  userId: string;
}

interface SseClient {
  id: string;
  userId: string;
  res: Response;
}

const sseClients = new Map<string, SseClient>();
const pendingQueue: QueuedJob[] = [];
let activeCount = 0;
const MAX_CONCURRENT_JOBS = 1;

export function registerSseClient(userId: string, res: Response): string {
  const clientId = crypto.randomUUID();
  sseClients.set(clientId, { id: clientId, userId, res });
  return clientId;
}

export function unregisterSseClient(clientId: string): void {
  sseClients.delete(clientId);
}

function broadcastCompanyEvent(
  event: string,
  data: Record<string, unknown>,
  targetUserId?: string,
): void {
  const payload = `event: ${event}\ndata: ${JSON.stringify(data)}\n\n`;
  for (const client of sseClients.values()) {
    if (targetUserId && client.userId !== targetUserId && event !== 'agent_update') {
      continue;
    }
    try {
      client.res.write(payload);
    } catch {
      sseClients.delete(client.id);
    }
  }
}

export function enqueueTask(taskId: string, userId: string): void {
  pendingQueue.push({ taskId, userId });
  void drainQueue();
}

async function drainQueue(): Promise<void> {
  if (activeCount >= MAX_CONCURRENT_JOBS) return;
  const next = pendingQueue.shift();
  if (!next) return;

  activeCount++;
  try {
    const store = await getStore();
    await executeFullCompanyPipeline(next.taskId, next.userId, {
      onAgentsChanged: async () => {
        const agents = await store.getAgents();
        broadcastCompanyEvent('agent_update', {
          agents,
          timestamp: new Date().toISOString(),
        });
      },
      onTaskChanged: (payload) => {
        broadcastCompanyEvent('task_update', payload, payload.userId);
      },
      onLog: (taskId, userId, log) => {
        broadcastCompanyEvent('task_log', { taskId, log }, userId);
      },
    });
  } catch {
    // Error already persisted and logged by pipelineRunner
  } finally {
    activeCount--;
    if (pendingQueue.length > 0) {
      void drainQueue();
    }
  }
}
