import { getJobContext, voice, type JobContext, type SessionReport } from "@livekit/agents";
import { checkIsSessionReportPayload, deriveTranscript } from "../../../app/api/livekit/sessionReport/helper-functions.ts";
import type { CallRecordDatabaseData } from "../../../app/api/livekit/sessionReport/types.ts";
import type { RuntimeAgentConfig } from "../ingestion/get-agent-config";
import type { Session_agent_JobMetadata } from "@/app/agents/_lib/session-storage/session_agent_job_metadata";
import type { webhook_global_level_webhooks_call_ended, webhook_global_level_webhooks_call_started, webhook_global_level_webhooks_chat_started, webhook_global_level_webhooks_chat_ended } from "./webhook-events-and-types";
import { deriveCallType } from "../data-hooks/main.ts";

import type {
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

        const payload: webhook_global_level_webhooks_call_started = {
            event: 'call_started',
            event_timestamp: timestamp,
            call: {
                call_id: callId,
                call_type: deriveCallType(ctx),
                agent_id: agentId,
                agent_name: agentConfig.name,
                call_status: 'ongoing',
                start_timestamp: timestamp,
                ...(dynamicVariables && {
                    retell_llm_dynamic_variables: dynamicVariables,
                }),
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
        };

        await sendWebhook(agentConfig, payload);
    } catch (error) {
        console.warn('Failed to send call_started webhook', { callId, error });
    }
}


export async function webhook_global_level_webhooks_call_ended_action({ report, agentId, agentConfig, callType, fromNumber, toNumber, }: { report: SessionReport; agentId: string; agentConfig: RuntimeAgentConfig; callType: CallRecordDatabaseData["call_type"]; fromNumber: string | null; toNumber: string | null; }): Promise<void> {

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

        const payload: webhook_global_level_webhooks_call_ended = {
            event: "call_ended",
            event_timestamp: report.timestamp,
            call: {
                call_id: callId,
                agent_id: agentId,
                call_type: sessionReport.callType,
                call_status: "ended",
                start_timestamp: report.startedAt,
                end_timestamp: report.timestamp,
                duration_ms: report.duration ?? Math.max(0, report.timestamp - report.startedAt),
                ...(fromNumber && { from_number: fromNumber }),
                ...(toNumber && { to_number: toNumber }),
                ...(transcript && { transcript }),
                ...(transcript_object?.length && { transcript_object }),
                ...(transcript_with_tool_calls?.length && { transcript_with_tool_calls }),
            },
        };

        await sendWebhook(agentConfig, payload);
    } catch (error) {
        console.warn("Failed to send call_ended webhook", { callId, error });
    }
}

export async function webhook_global_level_webhooks_chat_started_action(ctx: JobContext, agentId: string, agentConfig: RuntimeAgentConfig): Promise<void> {
    const chatId = ctx.room.name;
    if (agentConfig.channel !== 'chat' || !chatId) return;

    try {
        const timestamp = Date.now();
        const { data_storage_setting } = agentConfig.config;
        const payload: webhook_global_level_webhooks_chat_started = {
            event: 'chat_started',
            event_timestamp: timestamp,
            chat: {
                chat_id: chatId,
                chat_type: 'api_chat',
                agent_id: agentId,
                agent_name: agentConfig.name,
                chat_status: 'ongoing',
                start_timestamp: timestamp,
                chat_cost: { product_costs: [], combined_cost: 0 },
                ...(data_storage_setting !== undefined && { data_storage_setting }),
            },
        };

        await sendWebhook(agentConfig, payload);
    } catch (error) {
        console.warn('Failed to send chat_started webhook', { chatId, error });
    }
}

export async function webhook_global_level_webhooks_chat_ended_action(report: SessionReport, agentId: string, agentConfig: RuntimeAgentConfig): Promise<void> {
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

        const payload: webhook_global_level_webhooks_chat_ended = {
            event: 'chat_ended',
            event_timestamp: report.timestamp,
            chat: {
                chat_id: chatId,
                chat_type: 'api_chat',
                agent_id: agentId,
                agent_name: agentConfig.name,
                chat_status: 'ended',
                start_timestamp: report.startedAt,
                end_timestamp: report.timestamp,
                chat_cost: { product_costs: [], combined_cost: 0 },
                ...(data_storage_setting !== undefined && { data_storage_setting }),
                ...(transcript && { transcript }),
                ...(transcript_with_tool_calls?.length && { message_with_tool_calls: transcript_with_tool_calls }),
            },
        };

        await sendWebhook(agentConfig, payload);
    } catch (error) {
        console.warn('Failed to send chat_ended webhook', { chatId, error });
    }
}

export async function webhook_global_level_webhooks_transfer_action(
    event: webhook_global_level_webhooks_transfer_started["event"] | webhook_global_level_webhooks_transfer_bridged["event"] | webhook_global_level_webhooks_transfer_cancelled["event"] | webhook_global_level_webhooks_transfer_ended["event"],
    session: voice.AgentSession,
    agentConfig: RuntimeAgentConfig,
    transfer: Pick<webhook_global_level_webhooks_transfer_started, "transfer_destination" | "transfer_option">,
): Promise<void> {
    try {
        const ctx = getJobContext();
        const eventTimestamp = Date.now();
        const report = ctx.makeSessionReport(session);
        if (!report.room) return;
        const callType = deriveCallType(ctx);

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
        const call = {
            call_id: report.room,
            call_type: callType,
            agent_id: agentConfig.id,
            agent_name: agentConfig.name,
            start_timestamp: report.startedAt,
            ...(data_storage_setting !== undefined && { data_storage_setting }),
            ...(opt_in_signed_url !== undefined && { opt_in_signed_url }),
            ...(transcript && { transcript }),
            ...(transcript_object?.length && { transcript_object }),
            ...(transcript_with_tool_calls?.length && { transcript_with_tool_calls }),
        };

        const ongoingTransferPayload = {
            ...transfer,
            event_timestamp: eventTimestamp,
            call: { ...call, call_status: "ongoing" as const },
        };

        if (event === "transfer_started") {
            await sendWebhook(agentConfig, { ...ongoingTransferPayload, event });
        } else if (event === "transfer_bridged") {
            await sendWebhook(agentConfig, { ...ongoingTransferPayload, event });
        } else if (event === "transfer_cancelled") {
            await sendWebhook(agentConfig, { ...ongoingTransferPayload, event });
        } else if (event === "transfer_ended") {
            await sendWebhook(agentConfig, {
                event,
                event_timestamp: eventTimestamp,
                call: {
                    ...call,
                    call_status: "ended",
                    end_timestamp: report.timestamp,
                    duration_ms: report.duration ?? Math.max(0, report.timestamp - report.startedAt),
                    transfer_end_timestamp: eventTimestamp,
                },
            });
        }
    } catch (error) {
        console.warn(`Failed to send ${event} webhook`, { error });
    }
}

// MISC CODE

async function sendWebhook(agentConfig: RuntimeAgentConfig, payload: webhook_global_level_webhooks_call_started | webhook_global_level_webhooks_call_ended | webhook_global_level_webhooks_chat_started | webhook_global_level_webhooks_chat_ended | webhook_global_level_webhooks_transfer_started | webhook_global_level_webhooks_transfer_bridged | webhook_global_level_webhooks_transfer_cancelled | webhook_global_level_webhooks_transfer_ended): Promise<void> {

    // resolve glboal & agent level webhook-destination-url
    const destination = agentConfig.config.webhook_url?.trim() || agentConfig.workspace?.globalWebhookUrl?.trim();
    if (!destination) return;

    const url = new URL(destination.includes("://") ? destination : `https://${destination}`);
    if (url.protocol !== "https:" && url.protocol !== "http:") { throw new Error("Webhook URL must use HTTP or HTTPS"); }

    const response = await fetch(url, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
        signal: AbortSignal.timeout(5_000),
    });

    if (!response.ok) { throw new Error(`Webhook ${payload.event} failed: HTTP ${response.status}`); }
}
