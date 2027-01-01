import type { AgentSessionAgent } from "../../../agents/_lib/session-storage/agent-session"
import type { CallRecordDatabaseData, LiveKitSessionReportPayload } from "./types"

export function calculateLatencyStats(values: number[]) {
  if (values.length === 0) {
    return {
      p50: 0,
      p90: 0,
      p95: 0,
      p99: 0,
      max: 0,
      min: 0,
      num: 0,
      values: [],
    }
  }

  const sorted = [...values].sort((a, b) => a - b)

  const percentile = (p: number) => {
    const index = Math.ceil((p / 100) * sorted.length) - 1
    return sorted[Math.max(0, index)]
  }

  return {
    p50: percentile(50),
    p90: percentile(90),
    p95: percentile(95),
    p99: percentile(99),

    max: sorted[sorted.length - 1],
    min: sorted[0],
    num: sorted.length,

    values,
  }
}


export function checkIsSessionReportPayload(value: unknown): value is LiveKitSessionReportPayload & { agentId: string; callType: "inbound" | "outbound" | "webrtc"; report: LiveKitSessionReportPayload["report"] & { job_id: string } } {
  if (!value || typeof value !== "object") return false

  const body = value as Record<string, unknown>
  if (typeof body.agentId !== "string" || !["inbound", "outbound", "webrtc"].includes(body.callType as string)) return false
  if (!body.report || typeof body.report !== "object") return false

  const report = body.report as Record<string, unknown>
  return typeof report.job_id === "string"
    && !!report.chat_history
    && typeof report.chat_history === "object"
    && Array.isArray((report.chat_history as Record<string, unknown>).items)
}

export function deriveTranscript(chatHistory: LiveKitSessionReportPayload["report"]["chat_history"]["items"]): Pick<CallRecordDatabaseData, "transcript" | "transcript_object" | "transcript_with_tool_calls"> {
  const timeline = chatHistory.flatMap<NonNullable<CallRecordDatabaseData["transcript_with_tool_calls"]>[number]>((item) => {
    const start_timestamp = Math.round(item.created_at * 1000)

    if (item.type === "function_call" && typeof item.call_id === "string" && typeof item.name === "string" && typeof item.arguments === "string") {
      return [{ type: "function_call", call_id: item.call_id, name: item.name, arguments: item.arguments, start_timestamp }]
    }
    if (item.type === "function_call_output" && typeof item.call_id === "string" && typeof item.name === "string" && typeof item.output === "string") {
      return [{ type: "function_call_output", call_id: item.call_id, name: item.name, output: item.output, is_error: item.is_error === true, start_timestamp }]
    }
    if (item.type === "message" && Array.isArray(item.content) && item.role) {
      return [{
        type: "message",
        role: item.role,
        content: item.content.filter((value): value is string => typeof value === "string").join(" "),
        start_timestamp: Math.round((item.metrics?.started_speaking_at ?? item.created_at) * 1000),
        end_timestamp: Math.round((item.metrics?.stopped_speaking_at ?? item.created_at) * 1000),
      }]
    }
    return []
  })
  const messages = timeline.filter((item) => item.type === "message")

  return {
    transcript: messages.map(({ role, content }) => `${role}: ${content}`).join("\n"),
    transcript_object: messages,
    transcript_with_tool_calls: timeline,
  }
}

export function getWebhookRecordingSettings(config: AgentSessionAgent["config"], callId: string) {
  const bucket = process.env.EGRESS_RECORDINGS_S3_BUCKET;
  const region = process.env.AWS_REGION;
  const prefix = process.env.EGRESS_RECORDINGS_S3_BUCKET_PREFIX?.replace(/^\/+|\/+$/g, "");
  const recordingBaseUrl = bucket && region && prefix ? `https://${bucket}.s3.${region}.amazonaws.com/${prefix.split("/").map(encodeURIComponent).join("/")}` : null;
  const scrubbingEnabled = Boolean(config.pii_config?.categories?.length);
  const scrubbedRecordingUrl = recordingBaseUrl && scrubbingEnabled ? `${recordingBaseUrl}/scrubbed/${encodeURIComponent(encodeURIComponent(callId))}.mp3` : null;
  return { recordingBaseUrl, scrubbedRecordingUrl };
}

export function deriveToolCalls(transcript: CallRecordDatabaseData["transcript_with_tool_calls"], callStartedAtMs: number,) {

  const events = transcript ?? []
  const outputs = new Map(events.filter(event => event.type === "function_call_output").map(event => [event.call_id, event]),)

  return events.filter(event => event.type === "function_call").map(event => {
    const output = outputs.get(event.call_id)
    return {
      tool_call_id: event.call_id,
      name: event.name,
      type: event.type,
      start_time_sec: Math.max(0, event.start_timestamp - callStartedAtMs) / 1000,
      latency_ms: output ? Math.max(0, output.start_timestamp - event.start_timestamp) : null,
      success: output?.is_error === false,
    }
  })
}
