import type { CallRecord, Prisma } from "@/generated/prisma/client"

type CallRecordCallType = "inbound" | "outbound" | "webrtc"
type CallRecordChannel = "voice" | "chat"
type CallRecordStatus = "registered" | "not_connected" | "ongoing" | "ended" | "error"

export type CallRecordDisconnectionReason =

    // app/dashboard/live-monitoring/_lib/live-monitoring-remove-agent-from-session.ts
    | "manual_stopped"
    | "call_take_over"

    // automatic 
    // app/api/livekit/sessionReport/route.ts
    | "user_hangup"
    | "agent_hangup"
    | "error_asr"
    | "error_unknown"


    // livekit-webhooks
    | "error_no_audio_received"
    | "registered_call_timeout"
    | "error_user_not_joined"


    // app/dashboard/phone-numbers/_lib/outbound-call-actions.ts
    | "user_declined"
    | "invalid_destination"
    | "dial_busy"
    | "dial_no_answer"
    | "telephony_provider_permission_denied"
    | "telephony_provider_unavailable"
    | "sip_routing_error"
    | "dial_failed"

    // handled inside agent-code
    | "voicemail_reached"
    | "ivr_reached"
    | "inactivity"

    // app/api/livekit/create-token/route.ts
    // app/dashboard/phone-numbers/_lib/outbound-call-actions.ts
    | "no_valid_payment"

    // agent-starter-node/src/agent-config/general-tools/call-transfer.ts
    | "call_transfer"
    | "transfer_bridged"
    | "transfer_cancelled"

    // in progress
    | "error_llm_websocket_open"
    | "error_llm_websocket_lost_connection"
    | "error_llm_websocket_runtime"
    | "error_llm_websocket_corrupt_payload"

    | "concurrency_limit_reached"
    | "no_concurrency_fallback"

    | "scam_detected"
    | "marked_as_spam"

    | "max_duration_reached"

    // legacy
    | "error_retell";


type CallRecordJson = Prisma.JsonValue

// ====================================================
// ======== LIVEKIT TRANSCRIPTION OBJECT TYPES ========
// ====================================================

type CallRecordTranscriptItem = {
    type: "message"
    role: "user" | "assistant" | "system"
    content: string
    start_timestamp: number
    end_timestamp: number
}

type CallRecordTranscriptFunctionCall = {
    type: "function_call"
    call_id: string
    name: string
    arguments: string
    start_timestamp: number
}

type CallRecordTranscriptFunctionOutput = {
    type: "function_call_output"
    call_id: string
    name: string
    output: string
    is_error: boolean
    start_timestamp: number
}

type CallRecordTranscriptEvent =
    | CallRecordTranscriptItem
    | CallRecordTranscriptFunctionCall
    | CallRecordTranscriptFunctionOutput

// ====================================================
// ===== LIVEKIT TRANSCRIPTION OBJECT TYPES END =======
// ====================================================


type CallRecordAnalysis = {
    call_summary: string
    call_successful: boolean
    user_sentiment: "Positive" | "Negative" | "Neutral"
    in_voicemail: boolean
    custom_analysis_data: Record<string, CallRecordJson>
}

type CallRecordLatencyStats = {
    p50: number
    p90: number
    p95: number
    p99: number
    max: number
    min: number
    num: number
    values: number[]
}

type CallRecordLatency = Record<"e2e" | "asr" | "llm" | "llm_websocket_network_rtt" | "tts" | "knowledge_base" | "s2s", CallRecordLatencyStats>

type CallRecordCost = {
    product_costs: Array<{ product: string; cost: number; unit_price: number; is_transfer_leg_cost: boolean; model_used_in_session?: string }>
    total_duration_seconds: number
    total_duration_unit_price: number
    combined_cost: number
}

type CallRecordLlmTokenUsage = { values: number[]; average: number; num_requests: number }

/** Prisma's generated CallRecord model with JSON columns narrowed for this app's readers. */
export type CallRecordDatabaseData = Omit<
    CallRecord,
    "call_type" | "channel" | "call_status" | "disconnection_reason" | "transcript_object" | "transcript_with_tool_calls" | "scrubbed_post_session_transcript_with_tool_calls" | "latency" | "call_analysis" | "call_cost" | "llm_token_usage"
> & {
    call_type: CallRecordCallType | null
    channel: CallRecordChannel
    call_status: CallRecordStatus
    disconnection_reason: CallRecordDisconnectionReason | null
    transcript_object: CallRecordTranscriptItem[] | null
    transcript_with_tool_calls: CallRecordTranscriptEvent[] | null
    scrubbed_post_session_transcript_with_tool_calls: CallRecordTranscriptEvent[] | null
    latency: CallRecordLatency | null
    call_analysis: CallRecordAnalysis | null
    call_cost: CallRecordCost | null
    llm_token_usage: CallRecordLlmTokenUsage | null
}

type LiveKitChatItem = {
    type: string
    created_at: number
    role?: "user" | "assistant" | "system"
    content?: unknown[]
    metrics?: {
        transcription_delay?: unknown
        llm_node_ttft?: unknown
        tts_node_ttfb?: unknown
        e2e_latency?: unknown
        started_speaking_at?: number
        stopped_speaking_at?: number
        [key: string]: unknown
    }
    [key: string]: unknown
}

type LiveKitReportUsage = { type: string;[key: string]: unknown }

/** The subset of the snake_case LiveKit session-report JSON consumed by this API. */
export type LiveKitSessionReportPayload = {
    agentId: CallRecordDatabaseData["agent_id"]
    callType: CallRecordDatabaseData["call_type"]
    fromNumber: CallRecordDatabaseData["from_number"]
    toNumber: CallRecordDatabaseData["to_number"]
    report: {
        job_id: string
        room: string
        chat_history: { items: LiveKitChatItem[] }
        events?: unknown
        usage?: LiveKitReportUsage[] | null
    }
}
