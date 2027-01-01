import type { TransferOption } from "../../../app/agents/_lib/functions/general-tools.ts"
import type { DataStorageSetting } from "../../../app/agents/_lib/session-storage/agent-session.ts"
import type { Session_agent_JobMetadata } from "../../../app/agents/_lib/session-storage/session_agent_job_metadata.ts"
import type { CallRecordDatabaseData } from "../../../app/api/livekit/sessionReport/types.ts"

export type webhook_global_level_webhooks_call_started = {
    event: "call_started"
    call: {
        call_id: CallRecordDatabaseData["call_id"]
        call_type: NonNullable<CallRecordDatabaseData["call_type"]>
        agent_id: NonNullable<CallRecordDatabaseData["agent_id"]>
        agent_version?: NonNullable<CallRecordDatabaseData["agent_version"]>
        agent_name?: string
        session_dynamic_variables?: NonNullable<Session_agent_JobMetadata["session_dynamic_variables"]>
        call_status: Extract<CallRecordDatabaseData["call_status"], "ongoing">
        start_timestamp: number
        latency?: Partial<NonNullable<CallRecordDatabaseData["latency"]>>
        call_cost?: NonNullable<CallRecordDatabaseData["call_cost"]>
        data_storage_setting?: DataStorageSetting
        opt_in_signed_url?: boolean
        access_token?: string | null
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
    call: {
        call_id: CallRecordDatabaseData["call_id"]
        call_type: NonNullable<CallRecordDatabaseData["call_type"]>
        agent_id: NonNullable<CallRecordDatabaseData["agent_id"]>
        agent_version?: NonNullable<CallRecordDatabaseData["agent_version"]>
        agent_name?: string
        session_dynamic_variables?: NonNullable<Session_agent_JobMetadata["session_dynamic_variables"]>
        scrubbed_session_dynamic_variables: null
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
        call_status: Extract<CallRecordDatabaseData["call_status"], "ended" | "error" | "not_connected">
        end_timestamp: number
        duration_ms: NonNullable<CallRecordDatabaseData["duration_ms"]>
        from_number?: NonNullable<CallRecordDatabaseData["from_number"]>
        to_number?: NonNullable<CallRecordDatabaseData["to_number"]>
        transcript?: NonNullable<CallRecordDatabaseData["transcript"]>
        transcript_object?: NonNullable<CallRecordDatabaseData["transcript_object"]>
        tool_calls: {
            tool_call_id: string
            name: string
            type: "function_call"
            start_time_sec: number
            latency_ms: number | null
            success: boolean
        }[]
        transcript_with_tool_calls?: NonNullable<CallRecordDatabaseData["transcript_with_tool_calls"]>
        scrubbed_transcript_with_tool_calls?: NonNullable<CallRecordDatabaseData["scrubbed_post_session_transcript_with_tool_calls"]> | null
        knowledge_base_retrieved_contents_url?: CallRecordDatabaseData["knowledge_base_retrieved_contents_url"]
        recording_url?: CallRecordDatabaseData["recording_url"]
        recording_multi_channel_url?: CallRecordDatabaseData["recording_multi_channel_url"]
        scrubbed_recording_url?: CallRecordDatabaseData["scrubbed_recording_url"]
        scrubbed_recording_multi_channel_url?: string | null
        public_log_url?: CallRecordDatabaseData["public_log_url"]
        scrubbed_public_log_url?: string | null
        disconnection_reason?: NonNullable<CallRecordDatabaseData["disconnection_reason"]>
        llm_token_usage?: NonNullable<CallRecordDatabaseData["llm_token_usage"]>
    }
    event_timestamp: number
}


export type webhook_global_level_webhooks_chat_started = {
    event: "chat_started"
    chat: {
        agent_id: NonNullable<CallRecordDatabaseData["agent_id"]>
        agent_version?: NonNullable<CallRecordDatabaseData["agent_version"]>
        agent_name?: string
        session_dynamic_variables?: NonNullable<Session_agent_JobMetadata["session_dynamic_variables"]>
        start_timestamp: number
        data_storage_setting?: DataStorageSetting
        chat_id: CallRecordDatabaseData["call_id"]
        chat_type: "api_chat"
        chat_status: Extract<CallRecordDatabaseData["call_status"], "ongoing">
        chat_cost: {
            product_costs: NonNullable<CallRecordDatabaseData["call_cost"]>["product_costs"]
            combined_cost: number
        }
    }
    event_timestamp: number
}

export type webhook_global_level_webhooks_chat_ended = {
    event: "chat_ended"
    chat: {
        agent_id: NonNullable<CallRecordDatabaseData["agent_id"]>
        agent_version?: NonNullable<CallRecordDatabaseData["agent_version"]>
        agent_name?: string
        session_dynamic_variables?: NonNullable<Session_agent_JobMetadata["session_dynamic_variables"]>
        scrubbed_session_dynamic_variables: null
        start_timestamp: number
        data_storage_setting?: DataStorageSetting
        chat_id: CallRecordDatabaseData["call_id"]
        chat_type: "api_chat"
        chat_status: "ended"
        is_escalated: null
        end_timestamp: number
        transcript?: NonNullable<CallRecordDatabaseData["transcript"]>
        message_with_tool_calls?: NonNullable<CallRecordDatabaseData["transcript_with_tool_calls"]>
        chat_cost: {
            combined_cost: number
            product_costs: {
                product: string
                cost: number
                unit_price: number
                model_used_in_session?: string
            }[]
        }
    }
    event_timestamp: number
}


export type webhook_global_level_webhooks_transfer_started = {
    event: "transfer_started"
    call: {
        call_id: CallRecordDatabaseData["call_id"]
        call_type: NonNullable<CallRecordDatabaseData["call_type"]>
        agent_id: NonNullable<CallRecordDatabaseData["agent_id"]>
        agent_version?: NonNullable<CallRecordDatabaseData["agent_version"]>
        agent_name?: string
        session_dynamic_variables?: NonNullable<Session_agent_JobMetadata["session_dynamic_variables"]>
        scrubbed_session_dynamic_variables: null
        start_timestamp: number
        latency?: Partial<NonNullable<CallRecordDatabaseData["latency"]>>
        call_cost?: NonNullable<CallRecordDatabaseData["call_cost"]>
        data_storage_setting?: DataStorageSetting
        opt_in_signed_url?: boolean
        access_token: null
        transport?: string
        gateway_ip?: string
        ice_servers?: {
            urls: string | string[]
            username?: string
            credential?: string
        }[]
        from_number?: NonNullable<CallRecordDatabaseData["from_number"]>
        to_number?: NonNullable<CallRecordDatabaseData["to_number"]>
        transcript?: NonNullable<CallRecordDatabaseData["transcript"]>
        transcript_object?: NonNullable<CallRecordDatabaseData["transcript_object"]>
        transcript_with_tool_calls?: NonNullable<CallRecordDatabaseData["transcript_with_tool_calls"]>
        scrubbed_transcript_with_tool_calls: null
        knowledge_base_retrieved_contents_url?: CallRecordDatabaseData["knowledge_base_retrieved_contents_url"]
        recording_url?: CallRecordDatabaseData["recording_url"]
        recording_multi_channel_url?: CallRecordDatabaseData["recording_multi_channel_url"]
        scrubbed_recording_url?: CallRecordDatabaseData["scrubbed_recording_url"]
        scrubbed_recording_multi_channel_url?: string | null
        public_log_url?: CallRecordDatabaseData["public_log_url"]
        scrubbed_public_log_url?: string | null
        disconnection_reason?: CallRecordDatabaseData["disconnection_reason"]
        llm_token_usage: null
        tool_calls: webhook_global_level_webhooks_call_ended["call"]["tool_calls"]
        call_status: CallRecordDatabaseData["call_status"]
        end_timestamp?: number
        duration_ms?: NonNullable<CallRecordDatabaseData["duration_ms"]>
    }
    event_timestamp: number
    transfer_destination: {
        number: string
        extension?: string
    }
    transfer_option?: TransferOption
}

export type webhook_global_level_webhooks_transfer_bridged = {
    event: "transfer_bridged"
    call: {
        call_id: CallRecordDatabaseData["call_id"]
        call_type: NonNullable<CallRecordDatabaseData["call_type"]>
        agent_id: NonNullable<CallRecordDatabaseData["agent_id"]>
        agent_version?: NonNullable<CallRecordDatabaseData["agent_version"]>
        agent_name?: string
        session_dynamic_variables?: NonNullable<Session_agent_JobMetadata["session_dynamic_variables"]>
        scrubbed_session_dynamic_variables: null
        start_timestamp: number
        latency?: Partial<NonNullable<CallRecordDatabaseData["latency"]>>
        call_cost?: NonNullable<CallRecordDatabaseData["call_cost"]>
        data_storage_setting?: DataStorageSetting
        opt_in_signed_url?: boolean
        access_token: null
        transport?: string
        gateway_ip?: string
        ice_servers?: {
            urls: string | string[]
            username?: string
            credential?: string
        }[]
        from_number?: NonNullable<CallRecordDatabaseData["from_number"]>
        to_number?: NonNullable<CallRecordDatabaseData["to_number"]>
        transcript?: NonNullable<CallRecordDatabaseData["transcript"]>
        transcript_object?: NonNullable<CallRecordDatabaseData["transcript_object"]>
        transcript_with_tool_calls?: NonNullable<CallRecordDatabaseData["transcript_with_tool_calls"]>
        scrubbed_transcript_with_tool_calls: null
        knowledge_base_retrieved_contents_url?: CallRecordDatabaseData["knowledge_base_retrieved_contents_url"]
        recording_url?: CallRecordDatabaseData["recording_url"]
        recording_multi_channel_url?: CallRecordDatabaseData["recording_multi_channel_url"]
        scrubbed_recording_url?: CallRecordDatabaseData["scrubbed_recording_url"]
        scrubbed_recording_multi_channel_url?: string | null
        public_log_url?: CallRecordDatabaseData["public_log_url"]
        scrubbed_public_log_url?: string | null
        disconnection_reason?: CallRecordDatabaseData["disconnection_reason"]
        llm_token_usage: null
        tool_calls: webhook_global_level_webhooks_call_ended["call"]["tool_calls"]
        call_status: CallRecordDatabaseData["call_status"]
        end_timestamp?: number
        duration_ms?: NonNullable<CallRecordDatabaseData["duration_ms"]>
    }
    event_timestamp: number
    transfer_destination: {
        number: string
        extension?: string
    }
    transfer_option?: TransferOption
}

export type webhook_global_level_webhooks_transfer_cancelled = {
    event: "transfer_cancelled"
    call: {
        call_id: CallRecordDatabaseData["call_id"]
        call_type: NonNullable<CallRecordDatabaseData["call_type"]>
        agent_id: NonNullable<CallRecordDatabaseData["agent_id"]>
        agent_version?: NonNullable<CallRecordDatabaseData["agent_version"]>
        agent_name?: string
        session_dynamic_variables?: NonNullable<Session_agent_JobMetadata["session_dynamic_variables"]>
        scrubbed_session_dynamic_variables: null
        start_timestamp: number
        latency?: Partial<NonNullable<CallRecordDatabaseData["latency"]>>
        call_cost?: NonNullable<CallRecordDatabaseData["call_cost"]>
        data_storage_setting?: DataStorageSetting
        opt_in_signed_url?: boolean
        access_token: null
        transport?: string
        gateway_ip?: string
        ice_servers?: {
            urls: string | string[]
            username?: string
            credential?: string
        }[]
        from_number?: NonNullable<CallRecordDatabaseData["from_number"]>
        to_number?: NonNullable<CallRecordDatabaseData["to_number"]>
        transcript?: NonNullable<CallRecordDatabaseData["transcript"]>
        transcript_object?: NonNullable<CallRecordDatabaseData["transcript_object"]>
        transcript_with_tool_calls?: NonNullable<CallRecordDatabaseData["transcript_with_tool_calls"]>
        scrubbed_transcript_with_tool_calls: null
        knowledge_base_retrieved_contents_url?: CallRecordDatabaseData["knowledge_base_retrieved_contents_url"]
        recording_url?: CallRecordDatabaseData["recording_url"]
        recording_multi_channel_url?: CallRecordDatabaseData["recording_multi_channel_url"]
        scrubbed_recording_url?: CallRecordDatabaseData["scrubbed_recording_url"]
        scrubbed_recording_multi_channel_url?: string | null
        public_log_url?: CallRecordDatabaseData["public_log_url"]
        scrubbed_public_log_url?: string | null
        disconnection_reason?: CallRecordDatabaseData["disconnection_reason"]
        llm_token_usage: null
        tool_calls: webhook_global_level_webhooks_call_ended["call"]["tool_calls"]
        call_status: CallRecordDatabaseData["call_status"]
        end_timestamp?: number
        duration_ms?: NonNullable<CallRecordDatabaseData["duration_ms"]>
    }
    event_timestamp: number
    transfer_destination: {
        number: string
        extension?: string
    }
    transfer_option?: TransferOption
}

export type webhook_global_level_webhooks_transfer_ended = {
    event: "transfer_ended"
    call: {
        call_id: CallRecordDatabaseData["call_id"]
        call_type: NonNullable<CallRecordDatabaseData["call_type"]>
        agent_id: NonNullable<CallRecordDatabaseData["agent_id"]>
        agent_version?: NonNullable<CallRecordDatabaseData["agent_version"]>
        agent_name?: string
        session_dynamic_variables?: NonNullable<Session_agent_JobMetadata["session_dynamic_variables"]>
        scrubbed_session_dynamic_variables: null
        start_timestamp: number
        latency?: Partial<NonNullable<CallRecordDatabaseData["latency"]>>
        call_cost?: NonNullable<CallRecordDatabaseData["call_cost"]>
        data_storage_setting?: DataStorageSetting
        opt_in_signed_url?: boolean
        access_token: null
        transport?: string
        gateway_ip?: string
        ice_servers?: {
            urls: string | string[]
            username?: string
            credential?: string
        }[]
        call_status: Extract<CallRecordDatabaseData["call_status"], "ended" | "error" | "not_connected">
        end_timestamp: number
        duration_ms: NonNullable<CallRecordDatabaseData["duration_ms"]>
        from_number?: NonNullable<CallRecordDatabaseData["from_number"]>
        to_number?: NonNullable<CallRecordDatabaseData["to_number"]>
        transcript?: NonNullable<CallRecordDatabaseData["transcript"]>
        transcript_object?: NonNullable<CallRecordDatabaseData["transcript_object"]>
        transcript_with_tool_calls?: NonNullable<CallRecordDatabaseData["transcript_with_tool_calls"]>
        scrubbed_transcript_with_tool_calls: null
        knowledge_base_retrieved_contents_url?: CallRecordDatabaseData["knowledge_base_retrieved_contents_url"]
        recording_url?: CallRecordDatabaseData["recording_url"]
        recording_multi_channel_url?: CallRecordDatabaseData["recording_multi_channel_url"]
        scrubbed_recording_url?: CallRecordDatabaseData["scrubbed_recording_url"]
        scrubbed_recording_multi_channel_url?: string | null
        public_log_url?: CallRecordDatabaseData["public_log_url"]
        scrubbed_public_log_url?: string | null
        disconnection_reason?: CallRecordDatabaseData["disconnection_reason"]
        llm_token_usage: null
        tool_calls: webhook_global_level_webhooks_call_ended["call"]["tool_calls"]
        transfer_end_timestamp?: number
        call_analysis?: NonNullable<CallRecordDatabaseData["call_analysis"]>
    }
    event_timestamp: number
}

export type webhook_global_level_webhooks_transcript_updated = {
    event: "transcript_updated"
    event_timestamp: number
} & (
        {
            call: {
                call_id: CallRecordDatabaseData["call_id"]
                call_type: NonNullable<CallRecordDatabaseData["call_type"]>
                agent_id: NonNullable<CallRecordDatabaseData["agent_id"]>
                agent_version?: NonNullable<CallRecordDatabaseData["agent_version"]>
                agent_name?: string
                session_dynamic_variables?: NonNullable<Session_agent_JobMetadata["session_dynamic_variables"]>
                start_timestamp: number
                latency?: Partial<NonNullable<CallRecordDatabaseData["latency"]>>
                call_cost?: NonNullable<CallRecordDatabaseData["call_cost"]>
                data_storage_setting?: DataStorageSetting
                opt_in_signed_url?: boolean
                access_token?: string | null
                transport?: string
                gateway_ip?: string
                ice_servers?: {
                    urls: string | string[]
                    username?: string
                    credential?: string
                }[]
                from_number?: NonNullable<CallRecordDatabaseData["from_number"]>
                to_number?: NonNullable<CallRecordDatabaseData["to_number"]>
                transcript?: NonNullable<CallRecordDatabaseData["transcript"]>
                transcript_object?: NonNullable<CallRecordDatabaseData["transcript_object"]>
                transcript_with_tool_calls?: NonNullable<CallRecordDatabaseData["transcript_with_tool_calls"]>
                scrubbed_transcript_with_tool_calls?: NonNullable<CallRecordDatabaseData["scrubbed_post_session_transcript_with_tool_calls"]>
                knowledge_base_retrieved_contents_url?: CallRecordDatabaseData["knowledge_base_retrieved_contents_url"]
                recording_url?: CallRecordDatabaseData["recording_url"]
                recording_multi_channel_url?: CallRecordDatabaseData["recording_multi_channel_url"]
                scrubbed_recording_url?: CallRecordDatabaseData["scrubbed_recording_url"]
                scrubbed_recording_multi_channel_url?: string | null
                public_log_url?: CallRecordDatabaseData["public_log_url"]
                scrubbed_public_log_url?: string | null
                disconnection_reason?: CallRecordDatabaseData["disconnection_reason"]
                llm_token_usage?: NonNullable<CallRecordDatabaseData["llm_token_usage"]>
            } & (
                { call_status: "ongoing" }
                | {
                    call_status: Extract<CallRecordDatabaseData["call_status"], "ended" | "error" | "not_connected">
                    end_timestamp: number
                    duration_ms: NonNullable<CallRecordDatabaseData["duration_ms"]>
                }
            )
        }
        | {
            chat: {
                agent_id: NonNullable<CallRecordDatabaseData["agent_id"]>
                agent_version?: NonNullable<CallRecordDatabaseData["agent_version"]>
                agent_name?: string
                session_dynamic_variables?: NonNullable<Session_agent_JobMetadata["session_dynamic_variables"]>
                start_timestamp: number
                latency: Partial<NonNullable<CallRecordDatabaseData["latency"]>>
                access_token: null
                disconnection_reason: null
                data_storage_setting?: DataStorageSetting
                chat_id: CallRecordDatabaseData["call_id"]
                chat_type: "api_chat"
                transcript?: NonNullable<CallRecordDatabaseData["transcript"]>
                message_with_tool_calls?: NonNullable<CallRecordDatabaseData["transcript_with_tool_calls"]>
                chat_cost: {
                    combined_cost: number
                    product_costs: {
                        product: string
                        cost: number
                        unit_price: number
                        model_used_in_session?: string
                    }[]
                }
            } & (
                { chat_status: "ongoing" }
                | { chat_status: "ended"; end_timestamp: number }
            )
        }
    )


type CallAnalysis = NonNullable<CallRecordDatabaseData["call_analysis"]>

export type webhook_global_level_webhooks_call_analyzed = {
    event: "call_analyzed"
    event_timestamp: number
    call: {
        call_id: CallRecordDatabaseData["call_id"]
        call_type: NonNullable<CallRecordDatabaseData["call_type"]>
        agent_id: NonNullable<CallRecordDatabaseData["agent_id"]>
        agent_version?: NonNullable<CallRecordDatabaseData["agent_version"]>
        agent_name?: string
        session_dynamic_variables?: NonNullable<Session_agent_JobMetadata["session_dynamic_variables"]>
        scrubbed_session_dynamic_variables: null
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
        call_status: Extract<CallRecordDatabaseData["call_status"], "ended" | "error" | "not_connected">
        end_timestamp: number
        duration_ms: NonNullable<CallRecordDatabaseData["duration_ms"]>
        from_number?: NonNullable<CallRecordDatabaseData["from_number"]>
        to_number?: NonNullable<CallRecordDatabaseData["to_number"]>
        transcript?: NonNullable<CallRecordDatabaseData["transcript"]>
        transcript_object?: NonNullable<CallRecordDatabaseData["transcript_object"]>
        tool_calls: {
            tool_call_id: string
            name: string
            type: "function_call"
            start_time_sec: number
            latency_ms: number | null
            success: boolean
        }[]
        transcript_with_tool_calls?: NonNullable<CallRecordDatabaseData["transcript_with_tool_calls"]>
        scrubbed_transcript_with_tool_calls?: NonNullable<CallRecordDatabaseData["scrubbed_post_session_transcript_with_tool_calls"]> | null
        knowledge_base_retrieved_contents_url?: CallRecordDatabaseData["knowledge_base_retrieved_contents_url"]
        recording_url?: CallRecordDatabaseData["recording_url"]
        recording_multi_channel_url?: CallRecordDatabaseData["recording_multi_channel_url"]
        scrubbed_recording_url?: CallRecordDatabaseData["scrubbed_recording_url"]
        scrubbed_recording_multi_channel_url?: string | null
        public_log_url?: CallRecordDatabaseData["public_log_url"]
        scrubbed_public_log_url?: string | null
        disconnection_reason?: NonNullable<CallRecordDatabaseData["disconnection_reason"]>
        llm_token_usage?: NonNullable<CallRecordDatabaseData["llm_token_usage"]>
        call_analysis: CallAnalysis
        scrubbed_call_analysis: CallAnalysis | null
    }
}

export type webhook_global_level_webhooks_chat_analyzed = {
    event: "chat_analyzed"
    event_timestamp: number
    chat: {
        agent_id: NonNullable<CallRecordDatabaseData["agent_id"]>
        agent_version?: NonNullable<CallRecordDatabaseData["agent_version"]>
        agent_name?: string
        session_dynamic_variables?: NonNullable<Session_agent_JobMetadata["session_dynamic_variables"]>
        scrubbed_session_dynamic_variables: null
        start_timestamp: number
        data_storage_setting?: DataStorageSetting
        chat_id: CallRecordDatabaseData["call_id"]
        chat_type: "api_chat"
        chat_status: "ended"
        is_escalated: null
        end_timestamp: number
        transcript?: NonNullable<CallRecordDatabaseData["transcript"]>
        message_with_tool_calls?: NonNullable<CallRecordDatabaseData["transcript_with_tool_calls"]>
        chat_cost: {
            combined_cost: number
            product_costs: {
                product: string
                cost: number
                unit_price: number
                model_used_in_session?: string
            }[]
        }
        chat_analysis: {
            user_sentiment: CallAnalysis["user_sentiment"]
            custom_analysis_data: CallAnalysis["custom_analysis_data"]
            chat_summary: CallAnalysis["call_summary"]
            chat_successful: CallAnalysis["call_successful"]
        }
    }
}
