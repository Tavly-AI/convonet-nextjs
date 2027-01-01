import type { JobContext, SessionReport } from '@livekit/agents';
import { voice } from '@livekit/agents';
import type { CallRecordDatabaseData, CallRecordDisconnectionReason } from '../../../app/api/livekit/sessionReport/types.ts';
import type { RuntimeAgentConfig } from "../ingestion/get-agent-config";
import {
    webhook_global_level_webhooks_analyzed_action,
    webhook_global_level_webhooks_call_ended_action,
    webhook_global_level_webhooks_chat_ended_action,
    webhook_global_level_webhooks_transcript_updated_action,
    webhook_global_level_webhooks_transfer_action,
} from '../webhooks/agent-and-global-webhook-handler.ts';

type SessionDataHooksOptions = {
    ctx: JobContext;
    session: voice.AgentSession;
    agentConfig: RuntimeAgentConfig;
    closeEvents?: SessionReport['events']
};

export function registerSessionDataHooks({ ctx, session, agentConfig, closeEvents = [], }: SessionDataHooksOptions) {

    // get values before shutdown-init
    const callType = deriveCallType(ctx);
    const { fromNumber, toNumber } = derivePhoneNumbers(ctx, callType);

    webhook_global_level_webhooks_transcript_updated_client({ ctx, session, agentConfig }, callType);

    // https://docs.livekit.io/deploy/observability/data/#session-reports
    ctx.addShutdownCallback(async () => {
        try {
            const report: SessionReport = ctx.makeSessionReport(session);
            const reportJson = voice.sessionReportToJSON({ ...report, events: [...new Set([...report.events, ...closeEvents])], });
            const result = await sendSessionReport(reportJson, agentConfig.id, ctx, callType, fromNumber, toNumber);
            await handle_all_kinds_of_webhooks_to_emit(ctx, { report, agentId: agentConfig.id, agentConfig, callType, fromNumber, toNumber, disconnectionReason: result?.disconnection_reason ?? null, latency: result?.latency ?? null, knowledgeBaseRetrievedContentsUrl: result?.knowledge_base_retrieved_contents_url ?? null, call_cost: result?.call_cost ?? null, llm_token_usage: result?.llm_token_usage ?? null, }, result?.derived_call_analysis);
        } catch (error) {
            console.error('Failed to send LiveKit session report to Next.js', error);
        }
    });
}



// send to nextjs 
async function sendSessionReport(report: Record<string, unknown>, agentId: string, ctx: JobContext, callType: CallRecordDatabaseData["call_type"], fromNumber: string | null, toNumber: string | null) {
    const baseUrl = process.env.NEXTJS_APP_URL;

    if (!baseUrl) { console.warn('Observability report was not sent because NEXTJS_APP_URL is missing.'); return; }


    console.info("Sending session report to Next.js", { jobId: ctx.job.id, room: ctx.room.name, });
    const response = await fetch(`${baseUrl}/api/livekit/sessionReport`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', },
        body: JSON.stringify({ agentId, report, callType, fromNumber, toNumber }),
    });
    console.info("Session report response from Next.js", { jobId: ctx.job.id, status: response.status, });

    if (!response.ok) { throw new Error(`Observability ingestion failed (${response.status}): ${await response.text()}`); }
    return await response.json() as { received: true; disconnection_reason?: CallRecordDatabaseData["disconnection_reason"]; derived_call_analysis?: NonNullable<CallRecordDatabaseData["call_analysis"]>; } & Partial<Pick<CallRecordDatabaseData, "latency" | "call_cost" | "llm_token_usage" | "knowledge_base_retrieved_contents_url">>;
}

// derivations

export function deriveCallType(ctx: JobContext): NonNullable<CallRecordDatabaseData["call_type"]> {

    const roomName = ctx.room.name || ctx.job.room?.name;
    if (roomName?.startsWith("inbound-")) return "inbound";
    if (roomName?.startsWith("outbound-")) return "outbound";

    const participant = [...ctx.room.remoteParticipants.values()].find((p) => p.attributes["sip.callID"] !== undefined);

    if (!participant) { return "webrtc"; }
    return participant.attributes["sip.ruleID"] ? "inbound" : "outbound";
}

function derivePhoneNumbers(ctx: JobContext, callType: CallRecordDatabaseData["call_type"]): { fromNumber: string | null; toNumber: string | null; } {

    if (callType === "webrtc") { return { fromNumber: null, toNumber: null }; }

    const participant = [...ctx.room.remoteParticipants.values()].find((p) => p.attributes["sip.callID"] !== undefined);
    if (!participant) { return { fromNumber: null, toNumber: null } }

    // https://docs.livekit.io/reference/telephony/sip-participant/#sip-attributes
    const phoneNumber = participant.attributes["sip.phoneNumber"] || null;
    const trunkPhoneNumber = participant.attributes["sip.trunkPhoneNumber"] || null;

    if (callType === "inbound") { return { fromNumber: phoneNumber, toNumber: trunkPhoneNumber, }; }
    return { fromNumber: trunkPhoneNumber, toNumber: phoneNumber };
}

// global & agent webhook resolve
function webhook_global_level_webhooks_transcript_updated_client({ ctx, session, agentConfig }: SessionDataHooksOptions, callType: NonNullable<CallRecordDatabaseData["call_type"]>,) {
    const startedAt = session._startedAt ?? Date.now();

    session.on(voice.AgentSessionEventTypes.ConversationItemAdded, ({ item, createdAt }) => {
        if (item.type !== 'message' || (item.role !== 'user' && item.role !== 'assistant')) return;

        const report = voice.createSessionReport({
            jobId: ctx.job.id,
            roomId: ctx.job.room?.sid ?? '',
            room: ctx.room.name ?? '',
            options: session.sessionOptions,
            events: [],
            chatHistory: session.history.copy(),
            startedAt,
            timestamp: createdAt,
        });

        void webhook_global_level_webhooks_transcript_updated_action(report, agentConfig, callType, 'ongoing',);
    });
}


// ==============================================================
// ================ HANDLE CLOSE AND ERROR EVENTS ===============
// ==============================================================

// reportCloseEvents.get(session)?.push(voice.createCloseEvent('call_transfer'));
// session.shutdown({ drain: false, reason: 'ivr_reached' satisfies CallRecordDisconnectionReason });
export const reportCloseEvents = new WeakMap<voice.AgentSession, SessionReport['events']>();

export function registerSessionCloseAndErrorEvents(ctx: JobContext, session: voice.AgentSession,): SessionReport['events'] {

    // add manual disconnect-reason from agent-code to events[] in sessionReport
    const closeEvents: SessionReport['events'] = [];
    reportCloseEvents.set(session, closeEvents);

    registerSessionCloseEvents(session, closeEvents);
    registerSessionErrorEvents(ctx, session, closeEvents);
    return closeEvents;
}

function registerSessionCloseEvents(session: voice.AgentSession, closeEvents: SessionReport['events'],) {

    const close = {
        sdk_reasons: [
            'error',
            'job_shutdown',
            'participant_disconnected',
            'user_initiated',
        ],
        custom_reasons_used_by_your_app: [
            'inactivity',
            'voicemail_reached',
            'ivr_reached',
        ],
        error: null,
    } as const satisfies {
        sdk_reasons: readonly `${voice.CloseReason}`[];
        custom_reasons_used_by_your_app: readonly CallRecordDisconnectionReason[];
        error: voice.CloseEvent['error'];
    };

    session.once(voice.AgentSessionEventTypes.Close, event => { closeEvents.push(event); });
}

function registerSessionErrorEvents(ctx: JobContext, session: voice.AgentSession, closeEvents: SessionReport['events'],) {

    const error = {
        types: [
            'tts_error',
            'llm_error',
            'stt_error',
            'realtime_model_error',
            'interruption_detection_error',
        ],
        recoverable: [true, false],
    } as const satisfies {
        types: readonly voice.ErrorEvent['error']['type'][];
        recoverable: readonly voice.ErrorEvent['error']['recoverable'][];
    };

    session.once(voice.AgentSessionEventTypes.Error, event => {
        closeEvents.push(event);
        void ctx.deleteRoom().finally(() => ctx.shutdown(event.error.type));
    });
}


async function handle_all_kinds_of_webhooks_to_emit(ctx: JobContext, options: Parameters<typeof webhook_global_level_webhooks_call_ended_action>[0], analysis?: NonNullable<CallRecordDatabaseData["call_analysis"]>,) {
    const { report, agentId, agentConfig } = options;


    // ===================================================================
    // =================== ENDED CALL WEBHOOKS ========================
    // ===================================================================

    const ended = agentConfig.channel === 'chat'
        ? await webhook_global_level_webhooks_chat_ended_action(report, agentId, agentConfig, ctx, options.call_cost)
        : await webhook_global_level_webhooks_call_ended_action(options);

    // ===================================================================
    // =================== ANALYZED CALL WEBHOOKS ========================
    // ===================================================================

    if (ended && analysis) { await webhook_global_level_webhooks_analyzed_action(agentConfig, ended, analysis); }

    // ===================================================================
    // =================== TRANSFER CALL WEBHOOKS ========================
    // ===================================================================

    const transferTool = agentConfig.config.generalTools.find(tool => tool.type === 'transfer_call');
    if (!transferTool) return;

    for (const item of report.chatHistory.items) {
        if (item.type !== 'function_call' || item.name !== transferTool.name.trim()) continue;

        let destination = transferTool.transfer_destination;

        if (destination.type === 'inferred') {
            let args: { destination?: unknown } | null;

            try { args = JSON.parse(item.args); } catch { continue }

            if (typeof args?.destination !== 'string') continue;
            destination = { type: 'predefined', number: args.destination };
        }

        const destination_number = destination.number.trim().replace(/^tel:/i, '');
        if (!destination_number) continue;

        const transfer = {
            transfer_destination: {
                number: destination_number,
                ...(destination.extension !== undefined && { extension: destination.extension }),
            },
            transfer_option: transferTool.transfer_option,
        };
        for (const event of ['transfer_started', 'transfer_bridged', 'transfer_ended'] as const) {
            await webhook_global_level_webhooks_transfer_action(event, report, agentConfig, transfer, options.callType ?? 'webrtc', ctx, options.knowledgeBaseRetrievedContentsUrl);
        }
    }
}
