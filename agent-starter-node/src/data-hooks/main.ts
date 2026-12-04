import type { JobContext, SessionReport } from '@livekit/agents';
import { voice } from '@livekit/agents';
import type { CallRecordDatabaseData } from '../../../app/api/livekit/sessionReport/types.ts';
import type { RuntimeAgentConfig } from "../ingestion/get-agent-config";
import {
    webhook_global_level_webhooks_analyzed_action,
    webhook_global_level_webhooks_call_ended_action,
    webhook_global_level_webhooks_chat_ended_action,
    webhook_global_level_webhooks_transcript_updated_action,
} from '../webhooks/agent-and-global-webhook-handler.ts';

type SessionDataHooksOptions = {
    ctx: JobContext;
    session: voice.AgentSession;
    agentConfig: RuntimeAgentConfig;
};

export function registerSessionDataHooks({ ctx, session, agentConfig }: SessionDataHooksOptions) {

    // get values before shutdown-init
    const callType = deriveCallType(ctx);
    const { fromNumber, toNumber } = derivePhoneNumbers(ctx, callType);

    webhook_global_level_webhooks_transcript_updated_client({ ctx, session, agentConfig }, callType);

    // add manual disconnect-reason from agent-code to events[] in sessionReport
    const closeEvents: SessionReport['events'] = [];
    session.on(voice.AgentSessionEventTypes.Close, (event) => { closeEvents.push(event); });


    // https://docs.livekit.io/deploy/observability/data/#session-reports
    ctx.addShutdownCallback(async () => {
        try {
            const report: SessionReport = ctx.makeSessionReport(session);
            const ended = agentConfig.channel === 'chat'
                ? await webhook_global_level_webhooks_chat_ended_action(report, agentConfig.id, agentConfig)
                : await webhook_global_level_webhooks_call_ended_action({ report, agentId: agentConfig.id, agentConfig, callType, fromNumber, toNumber });
            const reportJson = voice.sessionReportToJSON({ ...report, events: [...new Set([...report.events, ...closeEvents])], });
            const result = await sendSessionReport(reportJson, agentConfig.id, ctx, callType, fromNumber, toNumber);
            if (ended && result?.derived_call_analysis) {
                await webhook_global_level_webhooks_analyzed_action(agentConfig, ended, result.derived_call_analysis);
            }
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
    return await response.json() as { received: true; derived_call_analysis?: NonNullable<CallRecordDatabaseData["call_analysis"]>; };
}

// derivations

export function deriveCallType(ctx: JobContext): NonNullable<CallRecordDatabaseData["call_type"]> {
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
