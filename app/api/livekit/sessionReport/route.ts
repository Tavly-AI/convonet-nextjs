import { derive_knowledge_base_retrieved_contents_url } from "./session-report-derive-knowledge-base-retrieved-contents-url"
import { NextResponse } from "next/server"
import { completeCallAnalysis } from "./complete-call-analysis"

import { Prisma } from "@/generated/prisma/client"
import { prisma } from "@/lib/prisma"
import type { CallRecordDatabaseData, LiveKitSessionReportPayload } from "./types"
import { calculateLatencyStats, checkIsSessionReportPayload, deriveTranscript } from "./helper-functions"
import type { AgentSessionAgent, PostCallAnalysisSettings } from "@/app/agents/_lib/session-storage/agent-session"
import { billingInitializePostServiceBillingPipeline } from "@/app/dashboard/billing/_actions/billing-initialize-post-service-pipeline"
import { SCRUBBED_POST_SESSION_TRANSCRIPT_WITH_TOOL_CALLS_INNGEST_CONSTANTS } from "@/app/dashboard/batch-call/_lib/batch-call-inngest-constants"
import { scrubbedPostSessionTranscriptWithToolCallsInngestClient } from "./scrubbed_post_session_pipeline-inggest-actions"

export async function POST(request: Request) {
  try {
    const body: unknown = await request.json()
    if (!checkIsSessionReportPayload(body)) { return NextResponse.json({ error: "Invalid LiveKit session report" }, { status: 400 }) }

    const agent = await prisma.agent.findUnique({
      where: { id: body.agentId },
      select: { workspaceId: true, channel: true, config: true, llmConfig: true },
    })
    if (!agent) { return NextResponse.json({ error: "Agent not found" }, { status: 404 }) }

    const chatHistory = body.report.chat_history.items
    const derived_call_analysis = await deriveCallAnalysis(chatHistory, agent.config as PostCallAnalysisSettings)
    const disconnectReason = deriveAgentDisconnectReason(body.report)
    const transcript = deriveTranscript(chatHistory)

    const data = {
      workspaceId: agent.workspaceId,
      call_id: body.report.room,
      channel: agent.channel === "chat" ? "chat" : "voice",
      ...(disconnectReason && {
        disconnection_reason: disconnectReason,
        call_status: deriveCallStatus(disconnectReason),
      }),
      ...deriveDirectData(body),
      ...transcript,
      ...deriveHardcodedFields(),
      ...deriveRecording(body.report),
      latency: deriveLatency(chatHistory),
      llm_token_usage: deriveLlmTokenUsage(body.report.usage),
      call_analysis: derived_call_analysis,
    } as Prisma.CallRecordUncheckedCreateInput

    await prisma.callRecord.upsert({
      where: { call_id: data.call_id },
      create: data,
      update: data,
    })

    // =======================================================
    // =============== RESOLVE SCRUBBING =====================
    // =======================================================

    const agentConfig = agent.config as AgentSessionAgent["config"]
    const piiCategories = agentConfig?.pii_config?.categories

    if (Array.isArray(piiCategories) && piiCategories.length > 0) {
      await scrubbedPostSessionTranscriptWithToolCallsInngestClient.send({
        name: SCRUBBED_POST_SESSION_TRANSCRIPT_WITH_TOOL_CALLS_INNGEST_CONSTANTS.events.created,
        data: {
          callId: data.call_id,
          piiCategories,
        },
      })
    }

    // =======================================================
    // ============= BILLING PIPELINE START ==================
    // =======================================================


    const call_cost = await billingInitializePostServiceBillingPipeline({
      body,
      agent: {
        ...agent,
        channel: agent.channel === "chat" ? "chat" : "voice",
        config: agentConfig,
        llmConfig: agent.llmConfig as AgentSessionAgent["llmConfig"],
      },
    })

    const knowledgeBaseRetrievedContentsUrl = await derive_knowledge_base_retrieved_contents_url({
      workspaceId: agent.workspaceId,
      callId: body.report.room,
      transcript: transcript.transcript_with_tool_calls,
      config: agentConfig,
      llmConfig: agent.llmConfig as AgentSessionAgent["llmConfig"],
    })

    return NextResponse.json({ received: true, knowledge_base_retrieved_contents_url: knowledgeBaseRetrievedContentsUrl, derived_call_analysis, disconnection_reason: disconnectReason, latency: data.latency, call_cost, llm_token_usage: data.llm_token_usage })
  } catch (error) {
    console.error("LiveKit session report failed", error)
    return NextResponse.json({ error: "Failed to persist LiveKit session report" }, { status: 500 })
  }
}

//derive

// https://docs.retellai.com/api-references/get-call#response-one-of-0-call-status
function deriveCallStatus(reason: CallRecordDatabaseData["disconnection_reason"],): CallRecordDatabaseData["call_status"] {
  return reason === "error_asr" ? "error" : "ended"
}

function deriveAgentDisconnectReason(report: LiveKitSessionReportPayload["report"]): CallRecordDatabaseData["disconnection_reason"] {
  if (!Array.isArray(report.events)) return null

  // manual reasons appended in events[] in sessionReport
  const manualClose = report.events.findLast(event => event?.type === "close" && (
    event.reason === "inactivity" || event.reason === "voicemail_reached" || event.reason === "ivr_reached" || event.reason === "call_transfer" || event.reason === "transfer_bridged" || event.reason === "transfer_cancelled"
  ))
  if (manualClose) return manualClose.reason

  const close = report.events.findLast(event => event?.type === "close")
  const reason = close?.reason

  // handle error_events
  if (reason === "error" && ["tts_error", "llm_error", "realtime_model_error", "interruption_detection_error",].includes(close?.error?.type ?? "")) { return "error_unknown" }
  if (report.events.some(event => event?.type === "error" && (event.error?.type === "tts_error" || event.error?.type === "llm_error"),)) { return "error_unknown" }

  // automatic reasons appended in events[] in sessionReport
  if (reason === "error" && close?.error?.type === "stt_error") return "error_asr"
  if (reason === "participant_disconnected") return "user_hangup"
  if (reason === "user_initiated" && report.chat_history.items.some(item => item?.type === "function_call" && item.name === "end_call",)) return "agent_hangup"

  return null
}

function deriveDirectData(body: LiveKitSessionReportPayload,): Pick<CallRecordDatabaseData, "agent_id" | "agent_version" | "call_type" | "from_number" | "to_number"> {
  return {
    agent_id: body.agentId,
    agent_version: null,
    call_type: body.callType,
    from_number: body.fromNumber,
    to_number: body.toNumber,
  }
}

function deriveLlmTokenUsage(usage: LiveKitSessionReportPayload["report"]["usage"]) {
  const values = (usage ?? []).flatMap((usage) => {
    if (
      usage.type !== "llm_usage" ||
      !("input_tokens" in usage) || typeof usage.input_tokens !== "number" ||
      !("output_tokens" in usage) || typeof usage.output_tokens !== "number"
    ) return []
    return [usage.input_tokens + usage.output_tokens]
  })

  const num_requests = values.length
  const average = num_requests > 0 ? values.reduce((sum, value) => sum + value, 0) / num_requests : 0

  return { values, average, num_requests }
}

async function deriveCallAnalysis(chatHistory: LiveKitSessionReportPayload["report"]["chat_history"]["items"], config: PostCallAnalysisSettings) {
  const analysis = await completeCallAnalysis(chatHistory, config.post_call_analysis_data, config.post_call_analysis_model)

  return {
    call_summary: analysis.call_summary,
    in_voicemail: false,
    user_sentiment: analysis.user_sentiment,
    call_successful: analysis.call_successful,
    custom_analysis_data: analysis.custom_analysis_data,
  }
}

function deriveHardcodedFields(): Pick<CallRecordDatabaseData, "transfer_destination" | "call_cost" | "knowledge_base_retrieved_contents_url" | "public_log_url" | "transfer_end_timestamp" | "data_storage_setting" | "opt_in_signed_url" | "custom_sip_headers" | "retell_llm_dynamic_variables" | "metadata"> {
  return {
    transfer_destination: null,

    call_cost: {
      product_costs: [],
      total_duration_seconds: 0,
      total_duration_unit_price: 0,
      combined_cost: 0,
    },

    knowledge_base_retrieved_contents_url: null,
    public_log_url: null,
    transfer_end_timestamp: null,
    data_storage_setting: null,
    opt_in_signed_url: null,
    custom_sip_headers: null,
    retell_llm_dynamic_variables: null,
    metadata: null
  }
}

function deriveLatency(chatHistory: LiveKitSessionReportPayload["report"]["chat_history"]["items"]) {
  const e2eValues: number[] = []
  const asrValues: number[] = []
  const llmValues: number[] = []
  const ttsValues: number[] = []

  for (const item of chatHistory) {
    if (item.type !== "message" || !("metrics" in item) || !item.metrics || typeof item.metrics !== "object") continue
    const metrics = item.metrics

    if ("e2e_latency" in metrics && typeof metrics.e2e_latency === "number") { e2eValues.push(Math.round(metrics.e2e_latency * 1000),) }
    if ("transcription_delay" in metrics && typeof metrics.transcription_delay === "number") { asrValues.push(Math.round(metrics.transcription_delay * 1000),) }
    if ("llm_node_ttft" in metrics && typeof metrics.llm_node_ttft === "number") { llmValues.push(Math.round(metrics.llm_node_ttft * 1000),) }
    if ("tts_node_ttfb" in metrics && typeof metrics.tts_node_ttfb === "number") { ttsValues.push(Math.round(metrics.tts_node_ttfb * 1000),) }
  }

  return {
    e2e: calculateLatencyStats(e2eValues),
    asr: calculateLatencyStats(asrValues),
    llm: calculateLatencyStats(llmValues),
    tts: calculateLatencyStats(ttsValues),

    // Not available in report
    llm_websocket_network_rtt: calculateLatencyStats([]),
    knowledge_base: calculateLatencyStats([]),
    s2s: calculateLatencyStats([]),
  }
}

function deriveRecording(report: LiveKitSessionReportPayload["report"],): Pick<CallRecordDatabaseData, | "recording_url" | "recording_multi_channel_url"> {
  const bucket = process.env.EGRESS_RECORDINGS_S3_BUCKET
  const region = process.env.AWS_REGION
  const prefix = process.env.EGRESS_RECORDINGS_S3_BUCKET_PREFIX?.replace(/^\/+|\/+$/g, "",)

  if (!bucket || !region || !prefix) { return { recording_url: null, recording_multi_channel_url: null, } }

  const objectKey = `${prefix}/${report.room}.ogg`

  const recordingUrl = `https://${bucket}.s3.${region}.amazonaws.com/${objectKey}`

  return {
    recording_url: null,
    recording_multi_channel_url: recordingUrl,

  }
}
