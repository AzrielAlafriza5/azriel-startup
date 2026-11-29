import type {
  AgentProfile,
  CitationStyle,
  CompanyStats,
  DocumentPreview,
  JobType,
  OutputFormat,
  TaskDetailPayload,
  TaskRecord,
  UserSession,
} from '../types/company';

const API_BASE = (import.meta.env.VITE_API_BASE_URL || '').replace(/\/+$/, '');

export function getApiBaseUrl(): string {
  return API_BASE;
}

let authToken: string | null = null;

export function setAuthToken(token: string | null): void {
  authToken = token;
}

export function getAuthToken(): string | null {
  return authToken;
}

async function requestJson<T>(url: string, init: RequestInit = {}): Promise<T> {
  const headers = new Headers(init.headers);
  if (authToken) {
    headers.set('Authorization', `Bearer ${authToken}`);
  }
  if (!(init.body instanceof FormData) && !headers.has('Content-Type')) {
    headers.set('Content-Type', 'application/json');
  }

  const res = await fetch(`${API_BASE}${url}`, { ...init, headers });
  const data = (await res.json().catch(() => ({}))) as T & { error?: string };
  if (!res.ok) {
    throw new Error(data.error || `Request failed with status ${res.status}`);
  }
  return data;
}

export async function createGuestSession(): Promise<UserSession> {
  const res = await requestJson<{ session: UserSession }>('/api/auth/guest', { method: 'POST' });
  setAuthToken(res.session.token);
  return res.session;
}

export async function fetchCompanyStatus(): Promise<{
  agents: AgentProfile[];
  stats: CompanyStats;
  geminiConfigured: boolean;
  executionMode?: 'queue' | 'stepped';
  persistenceMode?: string;
}> {
  return requestJson('/api/company/status');
}

export async function fetchTasks(): Promise<{
  tasks: TaskRecord[];
  stats: CompanyStats;
}> {
  return requestJson('/api/tasks');
}

export async function fetchTaskDetail(taskId: string): Promise<TaskDetailPayload> {
  return requestJson(`/api/tasks/${encodeURIComponent(taskId)}`);
}

export async function submitNewTask(payload: {
  title: string;
  jobType: JobType;
  description: string;
  instructions: string;
  outputFormat: OutputFormat;
  citationStyle: CitationStyle;
  templateFile?: File | null;
  referenceFile?: File | null;
}): Promise<TaskDetailPayload & { executionMode?: 'queue' | 'stepped'; stateToken?: string }> {
  const form = new FormData();
  form.append('title', payload.title);
  form.append('jobType', payload.jobType);
  form.append('description', payload.description);
  form.append('instructions', payload.instructions);
  form.append('outputFormat', payload.outputFormat);
  form.append('citationStyle', payload.citationStyle);
  if (payload.templateFile) form.append('templateFile', payload.templateFile);
  if (payload.referenceFile) form.append('referenceFile', payload.referenceFile);

  return requestJson<
    TaskDetailPayload & { executionMode?: 'queue' | 'stepped'; stateToken?: string }
  >('/api/tasks', {
    method: 'POST',
    body: form,
  });
}

export async function stepTaskPipeline(
  taskId: string,
  stateToken?: string,
): Promise<{
  done: boolean;
  detail: TaskDetailPayload | null;
  agents: AgentProfile[];
  stateToken?: string;
  error?: string;
}> {
  const headers = new Headers({ 'Content-Type': 'application/json' });
  if (authToken) {
    headers.set('Authorization', `Bearer ${authToken}`);
  }
  const res = await fetch(`${API_BASE}/api/tasks/${encodeURIComponent(taskId)}/step`, {
    method: 'POST',
    headers,
    body: JSON.stringify(stateToken ? { stateToken } : {}),
  });
  const data = (await res.json().catch(() => ({}))) as {
    done?: boolean;
    detail?: TaskDetailPayload | null;
    agents?: AgentProfile[];
    stateToken?: string;
    error?: string;
  };
  if (!res.ok) {
    return {
      done: true,
      detail: data.detail ?? null,
      agents: data.agents ?? [],
      stateToken: data.stateToken,
      error: data.error || `Tahap agen terhenti (HTTP ${res.status}).`,
    };
  }
  return {
    done: Boolean(data.done),
    detail: data.detail ?? null,
    agents: data.agents ?? [],
    stateToken: data.stateToken,
    error: data.error,
  };
}

export async function downloadTaskDocument(
  taskId: string,
  docId: string,
  filename: string,
  fallbackPreview?: {
    format: OutputFormat;
    document: DocumentPreview;
    version: number;
  },
): Promise<void> {
  const headers = new Headers();
  if (authToken) headers.set('Authorization', `Bearer ${authToken}`);

  let res = await fetch(
    `${API_BASE}/api/tasks/${encodeURIComponent(taskId)}/download/${encodeURIComponent(docId)}`,
    { headers },
  );

  if (!res.ok && res.status === 404 && fallbackPreview) {
    const renderHeaders = new Headers({ 'Content-Type': 'application/json' });
    if (authToken) renderHeaders.set('Authorization', `Bearer ${authToken}`);
    res = await fetch(`${API_BASE}/api/documents/render`, {
      method: 'POST',
      headers: renderHeaders,
      body: JSON.stringify(fallbackPreview),
    });
  }

  if (!res.ok) {
    const err = (await res.json().catch(() => ({}))) as { error?: string };
    throw new Error(err.error || 'Gagal mengunduh dokumen.');
  }
  const blob = await res.blob();
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  URL.revokeObjectURL(url);
}
