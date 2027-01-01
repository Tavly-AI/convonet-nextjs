import { voice, type JobContext, type SessionReport } from "@livekit/agents";
import { checkIsSessionReportPayload, deriveTranscript, deriveToolCalls, getWebhookRecordingSettings } from "../../../app/api/livekit/sessionReport/helper-functions.ts";
import type { CallRecordDatabaseData } from "../../../app/api/livekit/sessionReport/types.ts";
import type { RuntimeAgentConfig } from "../ingestion/get-agent-config";
import type { Session_agent_JobMetadata } from "@/app/agents/_lib/session-storage/session_agent_job_metadata";
import type { webhook_global_level_webhooks_call_ended, webhook_global_level_webhooks_call_started, webhook_global_level_webhooks_chat_started, webhook_global_level_webhooks_chat_ended } from "./webhook-events-and-types";
import { deriveCallType } from "../data-hooks/main.ts";

import type {
    webhook_global_level_webhooks_call_analyzed,
    webhook_global_level_webhooks_chat_analyzed,
    webhook_global_level_webhooks_transcript_updated,
    webhook_global_level_webhooks_transfer_started,
    webhook_global_level_webhooks_transfer_bridged,
    webhook_global_level_webhooks_transfer_cancelled,
    webhook_global_level_webhooks_transfer_ended,
} from "./webhook-events-and-types";

export async function webhook_global_level_webhooks_call_started_action(ctx: JobContext, agentId: string, agentConfig: RuntimeAgentConfig): Promise<void> {

    const callId = ctx.room.name;
    if (agentConfig.channel !== 'voice' || !callId) return;

    try {
        const timestamp = Date.now();
        // resolved simulation-userdara and normal-job-metadata
        const metadata = (ctx.simulationContext()?.userdata() ?? JSON.parse(ctx.job.metadata || '{}')) as Partial<Session_agent_JobMetadata>;
        const dynamicVariables = metadata.session_dynamic_variables;

        const { data_storage_setting, opt_in_signed_url } = agentConfig.config;

        const payload = {
            event: 'call_started',
            event_timestamp: timestamp,
            call: {
                call_id: callId,
                call_type: deriveCallType(ctx),
                agent_id: agentId,
                agent_version: 0,
                agent_name: agentConfig.name,
                call_status: 'ongoing',
                start_timestamp: timestamp,
                access_token: null,
                ...(dynamicVariables && { session_dynamic_variables: dynamicVariables }),
                latency: {},
                call_cost: {
                    product_costs: [],
                    total_duration_unit_price: 0,
                    total_duration_seconds: 0,
                    combined_cost: 0,
                },
                ...(data_storage_setting !== undefined && { data_storage_setting }),
                ...(opt_in_signed_url !== undefined && { opt_in_signed_url }),
            },
        } satisfies webhook_global_level_webhooks_call_started;

        await sendWebhook(agentConfig, payload);
    } catch (error) {
        console.warn('Failed to send call_started webhook', { callId, error });
    }
}

export async function webhook_global_level_webhooks_call_ended_action({ report, agentId, agentConfig, callType, fromNumber, toNumber, disconnectionReason, latency, knowledgeBaseRetrievedContentsUrl, call_cost, llm_token_usage, }: { report: SessionReport; agentId: string; agentConfig: RuntimeAgentConfig; callType: CallRecordDatabaseData["call_type"]; fromNumber: string | null; toNumber: string | null; disconnectionReason?: CallRecordDatabaseData["disconnection_reason"]; latency?: CallRecordDatabaseData["latency"]; knowledgeBaseRetrievedContentsUrl?: string | null; call_cost?: CallRecordDatabaseData["call_cost"]; llm_token_usage?: CallRecordDatabaseData["llm_token_usage"]; }): Promise<webhook_global_level_webhooks_call_ended | undefined> {

    const callId = report.room;
    if (!callId) return;

    try {
        const sessionReport = {
            agentId,
            callType: callType ?? "webrtc",
            fromNumber,
            toNumber,
            report: voice.sessionReportToJSON(report),
        };

        if (!checkIsSessionReportPayload(sessionReport)) { throw new Error("Invalid LiveKit session report"); }

        const { transcript, transcript_object, transcript_with_tool_calls } = deriveTranscript(sessionReport.report.chat_history.items);

        const { recordingBaseUrl, scrubbedRecordingUrl } = getWebhookRecordingSettings(agentConfig.config, callId);

        const payload = {
            event: "call_ended",
            event_timestamp: report.timestamp,
            call: {
                call_id: callId,
                agent_id: agentId,
                agent_version: 0,
                agent_name: agentConfig.name,
                call_type: sessionReport.callType,
                call_status: "ended",
                scrubbed_session_dynamic_variables: null,
                scrubbed_transcript_with_tool_calls: null,
                ...(disconnectionReason != null && { disconnection_reason: disconnectionReason }),
                recording_url: null,
                recording_multi_channel_url: recordingBaseUrl ? `${recordingBaseUrl}/${encodeURIComponent(callId)}.ogg` : null,
                scrubbed_recording_url: null,
                scrubbed_recording_multi_channel_url: scrubbedRecordingUrl,
                ...(latency != null && { latency }),
                ...(call_cost != null && { call_cost }),
                ...(llm_token_usage != null && { llm_token_usage }),
                data_storage_setting: agentConfig.config.data_storage_setting,
                opt_in_signed_url: agentConfig.config.opt_in_signed_url,
                knowledge_base_retrieved_contents_url: knowledgeBaseRetrievedContentsUrl ?? null,
                public_log_url: null,
                scrubbed_public_log_url: null,
                start_timestamp: report.startedAt,
                end_timestamp: report.timestamp,
                duration_ms: report.duration ?? Math.max(0, report.timestamp - report.startedAt),
                ...(fromNumber && { from_number: fromNumber }),
                ...(toNumber && { to_number: toNumber }),
                ...(transcript && { transcript }),
                ...(transcript_object?.length && { transcript_object }),
                tool_calls: deriveToolCalls(transcript_with_tool_calls, report.startedAt),
                ...(transcript_with_tool_calls?.length && { transcript_with_tool_calls }),
            },
        } satisfies webhook_global_level_webhooks_call_ended;

        await sendWebhook(agentConfig, payload);
        return payload;
    } catch (error) {
        console.warn("Failed to send call_ended webhook", { callId, error });
        return undefined;
    }
}

export async function webhook_global_level_webhooks_transcript_updated_action(report: SessionReport, agentConfig: RuntimeAgentConfig, callType: NonNullable<CallRecordDatabaseData["call_type"]>, callStatus: "ongoing" | "ended",): Promise<void> {
    const sessionId = report.room;
    if (!sessionId) return;

    try {
        const sessionReport = {
            agentId: agentConfig.id,
            callType,
            report: voice.sessionReportToJSON(report),
        };
        if (!checkIsSessionReportPayload(sessionReport)) { throw new Error("Invalid LiveKit session report"); }

        const { transcript, transcript_object, transcript_with_tool_calls } = deriveTranscript(sessionReport.report.chat_history.items);
        const event = { event: "transcript_updated" as const, event_timestamp: Date.now() };

        if (agentConfig.channel === "chat") {
            const { data_storage_setting } = agentConfig.config;
            const chat = {
                chat_id: sessionId,
                chat_type: "api_chat" as const,
                agent_id: agentConfig.id,
                agent_version: 0,
                agent_name: agentConfig.name,
                start_timestamp: report.startedAt,
                latency: {},
                access_token: null,
                disconnection_reason: null,
                transcript: transcript ?? "",
                message_with_tool_calls: transcript_with_tool_calls ?? [],
                chat_cost: { product_costs: [], combined_cost: 0 },
                ...(data_storage_setting !== undefined && { data_storage_setting }),
            };

            await sendWebhook(agentConfig, {
                ...event,
                chat: callStatus === "ended"
                    ? { ...chat, chat_status: "ended", end_timestamp: report.timestamp }
                    : { ...chat, chat_status: "ongoing" },
            } satisfies webhook_global_level_webhooks_transcript_updated);
            return;
        }

        const { data_storage_setting, opt_in_signed_url } = agentConfig.config;
        const call = {
            call_id: sessionId,
            call_type: callType,
            agent_id: agentConfig.id,
            agent_version: 0,
            agent_name: agentConfig.name,
            start_timestamp: report.startedAt,
            transcript: transcript ?? "",
            transcript_object: transcript_object ?? [],
            transcript_with_tool_calls: transcript_with_tool_calls ?? [],
            latency: {},
            call_cost: {
                product_costs: [],
                total_duration_unit_price: 0,
                total_duration_seconds: 0,
                combined_cost: 0,
            },
            ...(data_storage_setting !== undefined && { data_storage_setting }),
            ...(opt_in_signed_url !== undefined && { opt_in_signed_url }),
            access_token: null,
            disconnection_reason: null,
        };
        const payload = {
            ...event,
            call: callStatus === "ended" ? {
                ...call,
                call_status: "ended",
                end_timestamp: report.timestamp,
                duration_ms: report.duration ?? Math.max(0, report.timestamp - report.startedAt),
            } : { ...call, call_status: "ongoing" },
        } satisfies webhook_global_level_webhooks_transcript_updated;

        await sendWebhook(agentConfig, payload);
    } catch (error) {
        console.warn("Failed to send transcript_updated webhook", { sessionId, error });
    }
}

export async function webhook_global_level_webhooks_chat_started_action(ctx: JobContext, agentId: string, agentConfig: RuntimeAgentConfig): Promise<void> {
    const chatId = ctx.room.name;
    if (agentConfig.channel !== 'chat' || !chatId) return;

    try {
        const timestamp = Date.now();
        const { data_storage_setting } = agentConfig.config;
        const payload = {
            event: 'chat_started',
            event_timestamp: timestamp,
            chat: {
                chat_id: chatId,
                chat_type: 'api_chat',
                agent_id: agentId,
                agent_version: 0,
                agent_name: agentConfig.name,
                chat_status: 'ongoing',
                start_timestamp: timestamp,
                chat_cost: { product_costs: [], combined_cost: 0 },
                ...(data_storage_setting !== undefined && { data_storage_setting }),
            },
        } satisfies webhook_global_level_webhooks_chat_started;

        await sendWebhook(agentConfig, payload);
    } catch (error) {
        console.warn('Failed to send chat_started webhook', { chatId, error });
    }
}

export async function webhook_global_level_webhooks_chat_ended_action(report: SessionReport, agentId: string, agentConfig: RuntimeAgentConfig, ctx: JobContext, callCost?: CallRecordDatabaseData["call_cost"]): Promise<webhook_global_level_webhooks_chat_ended | undefined> {
    const chatId = report.room;
    if (agentConfig.channel !== 'chat' || !chatId) return;

    try {
        const sessionReport = {
            agentId,
            callType: 'webrtc',
            fromNumber: null,
            toNumber: null,
            report: voice.sessionReportToJSON(report),
        };
        if (!checkIsSessionReportPayload(sessionReport)) { throw new Error("Invalid LiveKit session report"); }

        const { transcript, transcript_with_tool_calls } = deriveTranscript(sessionReport.report.chat_history.items);
        const { data_storage_setting } = agentConfig.config;

        const metadata = (ctx.simulationContext()?.userdata() ?? JSON.parse(ctx.job.metadata || "{}")) as Partial<Session_agent_JobMetadata>;
        const dynamicVariables = metadata.session_dynamic_variables;

        const payload = {
            event: 'chat_ended',
            event_timestamp: report.timestamp,
            chat: {
                chat_id: chatId,
                chat_type: 'api_chat',
                agent_id: agentId,
                agent_version: 0,
                agent_name: agentConfig.name,
                chat_status: 'ended',
                is_escalated: null,
                ...(dynamicVariables && { session_dynamic_variables: dynamicVariables }),
                scrubbed_session_dynamic_variables: null,
                start_timestamp: report.startedAt,
                end_timestamp: report.timestamp,
                chat_cost: {
                    product_costs: callCost?.product_costs.map(({ is_transfer_leg_cost, ...productCost }) => productCost) ?? [],
                    combined_cost: callCost?.combined_cost ?? 0,
                },
                ...(data_storage_setting !== undefined && { data_storage_setting }),
                ...(transcript && { transcript }),
                ...(transcript_with_tool_calls?.length && { message_with_tool_calls: transcript_with_tool_calls }),
            },
        } satisfies webhook_global_level_webhooks_chat_ended;

        await sendWebhook(agentConfig, payload);
        return payload;
    } catch (error) {
        console.warn('Failed to send chat_ended webhook', { chatId, error });
        return undefined;
    }
}

export async function webhook_global_level_webhooks_transfer_action(
    event: webhook_global_level_webhooks_transfer_started["event"] | webhook_global_level_webhooks_transfer_bridged["event"] | webhook_global_level_webhooks_transfer_cancelled["event"] | webhook_global_level_webhooks_transfer_ended["event"],
    report: SessionReport,
    agentConfig: RuntimeAgentConfig,
    transfer: Pick<webhook_global_level_webhooks_transfer_started, "transfer_destination" | "transfer_option">,
    callType: ReturnType<typeof deriveCallType>,
    ctx: JobContext,
    knowledgeBaseRetrievedContentsUrl?: string | null,
): Promise<void> {
    try {
        const callId = report.room;
        if (!callId) return;
        const eventTimestamp = Date.now();

        const sessionReport = {
            agentId: agentConfig.id,
            callType,
            fromNumber: null,
            toNumber: null,
            report: voice.sessionReportToJSON(report),
        };
        if (!checkIsSessionReportPayload(sessionReport)) { throw new Error("Invalid LiveKit session report"); }

        const { transcript, transcript_object, transcript_with_tool_calls } = deriveTranscript(sessionReport.report.chat_history.items);
        const { data_storage_setting, opt_in_signed_url } = agentConfig.config;

        const metadata = (ctx.simulationContext()?.userdata() ?? JSON.parse(ctx.job.metadata || "{}")) as Partial<Session_agent_JobMetadata>;
        const dynamicVariables = metadata.session_dynamic_variables;

        const { recordingBaseUrl, scrubbedRecordingUrl } = getWebhookRecordingSettings(agentConfig.config, callId);
        const call = {
            call_id: callId,
            call_type: callType,
            agent_id: agentConfig.id,
            agent_version: 0,
            agent_name: agentConfig.name,
            start_timestamp: report.startedAt,
            ...(dynamicVariables && { session_dynamic_variables: dynamicVariables }),
            scrubbed_session_dynamic_variables: null,
            ...(data_storage_setting !== undefined && { data_storage_setting }),
            ...(opt_in_signed_url !== undefined && { opt_in_signed_url }),
            ...(transcript && { transcript }),
            ...(transcript_object?.length && { transcript_object }),
            ...(transcript_with_tool_calls?.length && { transcript_with_tool_calls }),
            scrubbed_transcript_with_tool_calls: null,
            knowledge_base_retrieved_contents_url: knowledgeBaseRetrievedContentsUrl ?? null,
            recording_url: null,
            recording_multi_channel_url: recordingBaseUrl ? `${recordingBaseUrl}/${encodeURIComponent(callId)}.ogg` : null,
            scrubbed_recording_url: null,
            scrubbed_recording_multi_channel_url: scrubbedRecordingUrl,
            public_log_url: null,
            scrubbed_public_log_url: null,
            disconnection_reason: null,
            latency: {},
            llm_token_usage: null,
            tool_calls: deriveToolCalls(transcript_with_tool_calls, report.startedAt),
            access_token: null,
            call_cost: {
                product_costs: [],
                total_duration_unit_price: 0,
                total_duration_seconds: 0,
                combined_cost: 0,
            },
        };

        const ongoingTransferPayload = {
            ...transfer,
            event_timestamp: eventTimestamp,
            call: { ...call, call_status: "ongoing" as const },
        };

        const endedTransferPayload = {
            ...transfer,
            event_timestamp: eventTimestamp,
            call: {
                ...call,
                call_status: "ended" as const,
                end_timestamp: report.timestamp,
                duration_ms: report.duration ?? Math.max(0, report.timestamp - report.startedAt),
                transfer_end_timestamp: eventTimestamp,
            },
        };

        if (event === "transfer_started") {
            await sendWebhook(agentConfig, { ...ongoingTransferPayload, event } satisfies webhook_global_level_webhooks_transfer_started);
        } else if (event === "transfer_bridged") {
            await sendWebhook(agentConfig, { ...ongoingTransferPayload, event } satisfies webhook_global_level_webhooks_transfer_bridged);
        } else if (event === "transfer_cancelled") {
            await sendWebhook(agentConfig, { ...ongoingTransferPayload, event } satisfies webhook_global_level_webhooks_transfer_cancelled);
        } else if (event === "transfer_ended") {
            await sendWebhook(agentConfig, { ...endedTransferPayload, event } satisfies webhook_global_level_webhooks_transfer_ended);
        }
    } catch (error) {
        console.warn(`Failed to send ${event} webhook`, { error });
    }
}

export async function webhook_global_level_webhooks_analyzed_action(agentConfig: RuntimeAgentConfig, ended: webhook_global_level_webhooks_call_ended | webhook_global_level_webhooks_chat_ended, analysis: NonNullable<CallRecordDatabaseData["call_analysis"]>,): Promise<void> {
    const eventTimestamp = Date.now();

    try {
        if (ended.event === "chat_ended") {
            await sendWebhook(agentConfig, {
                event: "chat_analyzed",
                event_timestamp: eventTimestamp,
                chat: {
                    ...ended.chat,
                    chat_analysis: {
                        chat_summary: analysis.call_summary,
                        chat_successful: analysis.call_successful,
                        user_sentiment: analysis.user_sentiment,
                        custom_analysis_data: analysis.custom_analysis_data,
                    },
                },
            } satisfies webhook_global_level_webhooks_chat_analyzed);
            return;
        }

        await sendWebhook(agentConfig, {
            event: "call_analyzed",
            event_timestamp: eventTimestamp,
            call: {
                ...ended.call,
                call_analysis: analysis,
                scrubbed_call_analysis: null
            },
        } satisfies webhook_global_level_webhooks_call_analyzed);
    } catch (error) {
        console.warn("Failed to send analyzed webhook", { endedEvent: ended.event, error });
    }
}

// MISC CODE

async function sendWebhook(agentConfig: RuntimeAgentConfig, payload: webhook_global_level_webhooks_call_analyzed | webhook_global_level_webhooks_chat_analyzed | webhook_global_level_webhooks_transcript_updated | webhook_global_level_webhooks_call_started | webhook_global_level_webhooks_call_ended | webhook_global_level_webhooks_chat_started | webhook_global_level_webhooks_chat_ended | webhook_global_level_webhooks_transfer_started | webhook_global_level_webhooks_transfer_bridged | webhook_global_level_webhooks_transfer_cancelled | webhook_global_level_webhooks_transfer_ended): Promise<void> {
    const { webhook_url, webhook_events, webhook_timeout_ms } = agentConfig.config;
    const agentUrl = webhook_url?.trim();

    let destination: string;
    let timeoutMs: number;
    if (agentUrl) {
        if (!webhook_events?.some((event) => event === payload.event)) return;

        destination = agentUrl;
        const hasValidTimeout = Number.isSafeInteger(webhook_timeout_ms) && webhook_timeout_ms > 0 && webhook_timeout_ms <= 30_000;
        timeoutMs = hasValidTimeout ? webhook_timeout_ms : 10_000;
    } else {
        const workspaceUrl = agentConfig.workspace?.globalWebhookUrl?.trim();
        if (!workspaceUrl) return;

        destination = workspaceUrl;
        timeoutMs = 5_000;
    }

    const url = new URL(destination.includes("://") ? destination : `https://${destination}`);
    if (url.protocol !== "https:" && url.protocol !== "http:") { throw new Error("Webhook URL must use HTTP or HTTPS"); }

    const response = await fetch(url, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
        signal: AbortSignal.timeout(timeoutMs),
    });

    if (!response.ok) { throw new Error(`Webhook ${payload.event} failed: HTTP ${response.status}`); }
}
