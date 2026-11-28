export type AgentId = 'azril_al' | 'mansuer' | 'andik' | 'azril_muz';

export type RoomId =
  | 'admin'
  | 'research'
  | 'production'
  | 'qc'
  | 'meeting'
  | 'break';

export type TaskStatus =
  | 'pending'
  | 'assigned'
  | 'analyzing'
  | 'researching'
  | 'processing'
  | 'document_creation'
  | 'quality_check'
  | 'revision'
  | 'completed'
  | 'failed';

export type JobType =
  | 'Pengerjaan soal'
  | 'Laporan'
  | 'Makalah'
  | 'Proposal'
  | 'PowerPoint'
  | 'Penelitian'
  | 'Analisis data'
  | 'Artikel ilmiah'
  | 'Lainnya';

export type OutputFormat = 'DOCX' | 'PDF' | 'PPTX' | 'XLSX' | 'TXT';

export type CitationStyle = 'APA 7' | 'IEEE' | 'Harvard' | 'Vancouver';

export type GraphicsQuality = 'LOW' | 'MEDIUM' | 'HIGH';

export type CharacterAnimState =
  | 'Idle'
  | 'Walk'
  | 'Sit'
  | 'Type'
  | 'Read'
  | 'Carry'
  | 'Give'
  | 'Receive'
  | 'Think'
  | 'Celebrate';

export interface AgentProfile {
  agent_id: AgentId;
  name: string;
  role: string;
  description: string;
  room: RoomId;
  roomLabel: string;
  status: 'idle' | 'working' | 'handover' | 'revising' | 'celebrating' | 'error';
  activity: string;
  current_task_id: string | null;
  current_task_title?: string | null;
  progress: number;
  screenText: string;
  updated_at: string;
}

export interface TaskRecord {
  id: string;
  user_id: string;
  title: string;
  job_type: JobType;
  description: string;
  instructions: string;
  output_format: OutputFormat;
  citation_style: CitationStyle;
  status: TaskStatus;
  current_agent: AgentId | null;
  progress: number;
  template_filename: string | null;
  reference_filename: string | null;
  error_message: string | null;
  created_at: string;
  started_at: string | null;
  completed_at: string | null;
}

export interface AgentLogRecord {
  id: number;
  task_id: string;
  agent_id: AgentId | 'system';
  agent_name: string;
  stage: TaskStatus;
  message: string;
  level: 'info' | 'success' | 'warning' | 'error';
  created_at: string;
}

export interface ReferenceRecord {
  id: string;
  task_id: string;
  title: string;
  authors: string;
  publication_year: number | null;
  journal: string;
  doi: string | null;
  source_type?: string | null;
  source_url: string | null;
  cited_by_count: number;
  verified: boolean;
  formatted_citation: string;
  created_at: string;
}

export interface DocumentTable {
  caption?: string;
  headers: string[];
  rows: string[][];
}

export interface DocumentSection {
  heading: string;
  subheadings?: {
    title: string;
    paragraphs: string[];
    bulletPoints?: string[];
  }[];
  paragraphs: string[];
  bulletPoints?: string[];
  table?: DocumentTable;
  callout?: string;
}

export interface DocumentPreview {
  title: string;
  subtitle: string;
  authorLine: string;
  dateLine: string;
  executiveSummary: string;
  tableOfContents: string[];
  sections: DocumentSection[];
  references: string[];
  citationStyle: CitationStyle;
  qcSummary?: {
    approved: boolean;
    scoreLabel: string;
    structureCheck: string;
    grammarCheck: string;
    citationCheck: string;
    similarityNote: string;
    aiIndicationNote: string;
    reviewerNotes: string[];
  };
}

export interface TaskDocumentRecord {
  id: string;
  task_id: string;
  user_id: string;
  filename: string;
  format: OutputFormat;
  mime_type: string;
  size_bytes: number;
  preview: DocumentPreview | null;
  version: number;
  created_at: string;
}

export interface TaskRevisionRecord {
  id: number;
  task_id: string;
  revision_number: number;
  requested_by: AgentId;
  issues: string[];
  notes: string;
  status: string;
  created_at: string;
}

export interface TaskDetailPayload {
  task: TaskRecord;
  logs: AgentLogRecord[];
  references: ReferenceRecord[];
  documents: TaskDocumentRecord[];
  revisions: TaskRevisionRecord[];
}

export interface UserSession {
  id: string;
  email: string;
  name: string;
  role: 'guest';
  token: string;
}

export interface CompanyStats {
  totalTasks: number;
  runningTasks: number;
  completedTasks: number;
  failedTasks: number;
}

export type ServerRackStatus = 'Online' | 'Idle' | 'Processing' | 'Warning' | 'Offline';

export type CoolingStatus =
  | 'Normal Airflow'
  | 'High RPM Fan'
  | 'Water Mist Active'
  | 'Cooldown';

export interface ServerRackTelemetry {
  id: string;
  label: string;
  bayLabel: string;
  assignedAgentId: AgentId;
  assignedAgentName: string;
  status: ServerRackStatus;
  cpuUsage: number;
  ramUsage: number;
  networkTrafficMbps: number;
  temperatureC: number;
  uptime: string;
  coolingStatus: CoolingStatus;
  isDemoSimulation: boolean;
}
