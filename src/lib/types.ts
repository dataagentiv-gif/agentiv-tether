// Bentuk respons API yang dipakai UI (sumber: route di src/app/api/**).
import type { CampaignStatus, ItemStatus } from "@/db/schema";
export type { CampaignStatus, ItemStatus };

export type Status = {
  waha: "STOPPED" | "STARTING" | "SCAN_QR_CODE" | "WORKING" | "FAILED" | "UNREACHABLE";
  me: string | null;
  quota: { used: number; limit: number };
  window: { open: boolean; start: string; end: string; timezone: string };
  activeCampaignId: number | null;
  activeCampaign: { id: number; name: string; status: CampaignStatus; total: number; nextSendAt: number | null } | null;
  defaultPassword: boolean;
};

export type Attachment = { id: string; filename: string; mime: string; kind: "image" | "file"; size: number };

export type DraftItem = { phone: string; message: string };
export type Draft = {
  name: string;
  attachmentId: string | null;
  attachment?: Attachment | null;
  items: DraftItem[];
  invalid: { phone: string; reason: string }[];
};

export type CampaignListRow = {
  id: number;
  name: string;
  source: "manual" | "agent";
  status: CampaignStatus;
  total: number;
  createdAt: number;
  finishedAt: number | null;
  agentSessionId: string | null;
  counts: { delivered: number; sent: number; failed: number; pending: number; cancelled: number };
};

export type CampaignItem = {
  id: number;
  position: number;
  phone: string;
  message: string;
  status: ItemStatus;
  error: string | null;
  errorDetail: string | null;
  sentAt: number | null;
  deliveredAt: number | null;
};

export type CampaignDetail = {
  id: number;
  name: string;
  source: "manual" | "agent";
  status: CampaignStatus;
  total: number;
  nextSendAt: number | null;
  createdAt: number;
  startedAt: number | null;
  finishedAt: number | null;
  agentSessionId: string | null;
  attachment: Attachment | null;
  counts: Record<ItemStatus, number>;
  items: CampaignItem[];
};

export type Settings = {
  dailyLimit: number;
  minDelaySec: number;
  maxDelaySec: number;
  windowStart: string;
  windowEnd: string;
  timezone: string;
  typingEnabled: boolean;
};

export type Provider = {
  id: number;
  name: string;
  baseUrl: string;
  apiKeyHint: string;
  createdAt: number;
  models: { id: number; modelId: string; source: "sync" | "manual" }[];
};

export type Report = {
  campaignId: number;
  status: "completed" | "cancelled";
  total: number;
  counts: { delivered: number; sent: number; failed: number; cancelled: number };
  failed: { phone: string; error: string | null }[];
  startedAt: number | null;
  finishedAt: number | null;
};

export type AgentSessionRow = { id: string; title: string; status: "active" | "running" | "closed"; updatedAt: number };

export type AgentMessage = {
  id: number;
  role: "user" | "assistant" | "report";
  content: string | Report;
  attachment: Attachment | null;
  createdAt: number;
};

export type AgentSession = {
  id: string;
  title: string;
  status: "active" | "running" | "closed";
  providerId: number | null;
  modelId: number | null;
  campaignId: number | null;
  messages: AgentMessage[];
  draft: Draft | null;
  campaign: { id: number; name: string; status: CampaignStatus; total: number } | null;
};

export const ERROR_TEXT: Record<string, string> = {
  not_on_whatsapp: "Nomor tidak terdaftar di WhatsApp",
  waha_error: "WAHA menolak pengiriman",
  timeout: "WAHA tidak merespons dalam 60 detik",
  ack_error: "WhatsApp melaporkan pesan gagal",
  interrupted: "Aplikasi restart saat pesan sedang dikirim",
  attachment_missing: "File lampiran tidak ditemukan",
  invalid_phone: "Nomor tidak valid",
  empty_message: "Pesan kosong",
};
