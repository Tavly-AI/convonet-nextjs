import type { TransferDestination, TransferOption } from "../../../app/agents/_lib/functions/general-tools.ts"
import type { DataStorageSetting } from "../../../app/agents/_lib/session-storage/agent-session.ts"
import type { Session_agent_JobMetadata } from "../../../app/agents/_lib/session-storage/session_agent_job_metadata.ts"
import type { CallRecordDatabaseData } from "../../../app/api/livekit/sessionReport/types.ts"

export type webhook_global_level_webhooks_call_started = {
    event: "call_started"
    call: Pick<CallRecordDatabaseData, "call_id"> & {
        call_type: NonNullable<CallRecordDatabaseData["call_type"]>
        agent_id: NonNullable<CallRecordDatabaseData["agent_id"]>
        agent_version?: NonNullable<CallRecordDatabaseData["agent_version"]>
        agent_name?: string
        retell_llm_dynamic_variables?: NonNullable<Session_agent_JobMetadata["session_dynamic_variables"]>
        call_status: Extract<CallRecordDatabaseData["call_status"], "ongoing">
        start_timestamp: number
        latency?: Partial<NonNullable<CallRecordDatabaseData["latency"]>>
        call_cost?: NonNullable<CallRecordDatabaseData["call_cost"]>
        data_storage_setting?: DataStorageSetting
        opt_in_signed_url?: boolean
        access_token?: string
        transport?: string
        gateway_ip?: string
        ice_servers?: {
            urls: string | string[]
            username?: string
            credential?: string
        }[]
    }
    event_timestamp: number
}

export type webhook_global_level_webhooks_call_ended = {
    event: "call_ended"
    call: Omit<
        webhook_global_level_webhooks_call_started["call"],
        "call_status"
    > & {
        call_status: Extract<CallRecordDatabaseData["call_status"], "ended" | "error" | "not_connected">
        end_timestamp: number
        duration_ms: NonNullable<CallRecordDatabaseData["duration_ms"]>
        from_number?: NonNullable<CallRecordDatabaseData["from_number"]>
        to_number?: NonNullable<CallRecordDatabaseData["to_number"]>
        scrubbed_retell_llm_dynamic_variables?: NonNullable<Session_agent_JobMetadata["session_dynamic_variables"]>
        transcript?: NonNullable<CallRecordDatabaseData["transcript"]>
        transcript_object?: NonNullable<CallRecordDatabaseData["transcript_object"]>
        transcript_with_tool_calls?: NonNullable<CallRecordDatabaseData["transcript_with_tool_calls"]>
        scrubbed_transcript_with_tool_calls?: NonNullable<CallRecordDatabaseData["scrubbed_post_session_transcript_with_tool_calls"]>
        knowledge_base_retrieved_contents_url?: NonNullable<CallRecordDatabaseData["knowledge_base_retrieved_contents_url"]>
        recording_url?: NonNullable<CallRecordDatabaseData["recording_url"]>
        recording_multi_channel_url?: NonNullable<CallRecordDatabaseData["recording_multi_channel_url"]>
        scrubbed_recording_url?: NonNullable<CallRecordDatabaseData["scrubbed_recording_url"]>
        public_log_url?: NonNullable<CallRecordDatabaseData["public_log_url"]>
        disconnection_reason?: NonNullable<CallRecordDatabaseData["disconnection_reason"]>
        llm_token_usage?: NonNullable<CallRecordDatabaseData["llm_token_usage"]>
    }
    event_timestamp: number
}


export type webhook_global_level_webhooks_chat_started = {
    event: "chat_started"
    chat: Pick<webhook_global_level_webhooks_call_started["call"],
        "agent_id" | "agent_version" | "agent_name" | "start_timestamp" | "data_storage_setting"
    > & {
        chat_id: CallRecordDatabaseData["call_id"]
        chat_type: "api_chat"
        chat_status: webhook_global_level_webhooks_call_started["call"]["call_status"]
        chat_cost: Pick<NonNullable<CallRecordDatabaseData["call_cost"]>, "product_costs" | "combined_cost">
    }
    event_timestamp: number
}

export type webhook_global_level_webhooks_chat_ended = {
    event: "chat_ended"
    chat: Omit<webhook_global_level_webhooks_chat_started["chat"], "chat_status" | "chat_cost"> & {
        chat_status: Extract<webhook_global_level_webhooks_call_ended["call"]["call_status"], "ended">
        end_timestamp: webhook_global_level_webhooks_call_ended["call"]["end_timestamp"]
        transcript?: NonNullable<CallRecordDatabaseData["transcript"]>
        message_with_tool_calls?: NonNullable<CallRecordDatabaseData["transcript_with_tool_calls"]>
        chat_cost: Pick<NonNullable<CallRecordDatabaseData["call_cost"]>, "combined_cost"> & {
            product_costs: Omit<NonNullable<CallRecordDatabaseData["call_cost"]>["product_costs"][number], "is_transfer_leg_cost">[]
        }
    }
    event_timestamp: number
}


type TransferWebhook<Event extends "transfer_started" | "transfer_bridged" | "transfer_cancelled"> = {
    event: Event
    call: Omit<webhook_global_level_webhooks_call_ended["call"], "call_status" | "end_timestamp" | "duration_ms"> &
    Partial<Pick<webhook_global_level_webhooks_call_ended["call"], "end_timestamp" | "duration_ms">> & {
        call_status: CallRecordDatabaseData["call_status"]
    }
    event_timestamp: number
    transfer_destination: Pick<Extract<TransferDestination, { type: "predefined" }>, "number" | "extension">
    transfer_option?: TransferOption
}

export type webhook_global_level_webhooks_transfer_started = TransferWebhook<"transfer_started">
export type webhook_global_level_webhooks_transfer_bridged = TransferWebhook<"transfer_bridged">
export type webhook_global_level_webhooks_transfer_cancelled = TransferWebhook<"transfer_cancelled">

export type webhook_global_level_webhooks_transfer_ended = {
    event: "transfer_ended"
    call: webhook_global_level_webhooks_call_ended["call"] & {
        transfer_end_timestamp?: number
        call_analysis?: NonNullable<CallRecordDatabaseData["call_analysis"]>
    }
    event_timestamp: number
}

export type webhook_global_level_webhooks_transcript_updated = {
    event: "transcript_updated"
    event_timestamp: number
} & (
    { call: webhook_global_level_webhooks_call_ended["call"] | (Omit<webhook_global_level_webhooks_call_ended["call"], "call_status" | "end_timestamp" | "duration_ms"> & {
        call_status: "ongoing"
    }) }
    | { chat: webhook_global_level_webhooks_chat_ended["chat"] | (Omit<webhook_global_level_webhooks_chat_ended["chat"], "chat_status" | "end_timestamp"> & {
        chat_status: "ongoing"
    }) }
)


type CallAnalysis = NonNullable<CallRecordDatabaseData["call_analysis"]>

export type webhook_global_level_webhooks_call_analyzed = {
    event: "call_analyzed"
    event_timestamp: number
    call: webhook_global_level_webhooks_call_ended["call"] & {
        call_analysis: CallAnalysis
    }
}

export type webhook_global_level_webhooks_chat_analyzed = {
    event: "chat_analyzed"
    event_timestamp: number
    chat: webhook_global_level_webhooks_chat_ended["chat"] & {
        chat_analysis: Pick<CallAnalysis, "user_sentiment" | "custom_analysis_data"> & {
            chat_summary: CallAnalysis["call_summary"]
            chat_successful: CallAnalysis["call_successful"]
        }
    }
}
