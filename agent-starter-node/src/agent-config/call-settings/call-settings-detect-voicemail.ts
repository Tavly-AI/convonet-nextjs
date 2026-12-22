import { type JobContext, voice } from '@livekit/agents';
import type { CallRecordDisconnectionReason } from '../../../../app/api/livekit/sessionReport/types.ts';
import type { RuntimeAgentConfig } from '../../ingestion/get-agent-config.ts';

export function registerCallSettingsDetectVoicemail(ctx: JobContext, session: voice.AgentSession, { channel, config }: RuntimeAgentConfig,): void {

    if (!shouldDetectCallSettings(channel, config)) return;

    let detector: voice.AMD | undefined;
    let closed = false;
    let closing: Promise<void> | undefined;

    function cleanup(): Promise<void> {
        closed = true;
        session.off(voice.AgentSessionEventTypes.Close, cleanup);
        return closing ??= (detector?.aclose() ?? Promise.resolve()).catch((error) => {
            console.warn('[Voicemail] Failed to close detection:', error);
        });
    }

    async function detect(): Promise<void> {
        try {
            detector = new voice.AMD(session, { gateReplies: false, llm: null, stt: null });
            session.once(voice.AgentSessionEventTypes.Close, cleanup);
            ctx.addShutdownCallback(cleanup);

            await detector.start();
            const prediction = await detector.execute();
            if (closed) return;

            if (await resolveCallSettingsAndroidIosScreening(config, prediction.category, session, closed)) return;
            if (await resolveCallSettingsIvrDetection(config, prediction.category, session, closed)) return;
            await resolveCallSettingsVocemailDetection(config, prediction.category, session, () => closed);
        } catch (error) {
            if (!closed) console.warn('[Voicemail] Failed:', error);
        } finally {
            await cleanup();
        }
    }

    void detect();
}

// MISC CODE

function shouldDetectCallSettings(channel: RuntimeAgentConfig['channel'], config: RuntimeAgentConfig['config']): boolean {
    return channel === 'voice' && Boolean(config.voicemail_option || config.ivr_option || config.call_screening_option);
}

async function resolveCallSettingsIvrDetection(config: RuntimeAgentConfig['config'], category: voice.AMDCategory, session: voice.AgentSession, closed: boolean,): Promise<boolean> {
    if (!config.ivr_option || category !== voice.AMDCategory.MACHINE_IVR) return false;

    session.input.setAudioEnabled(false);
    await session.interrupt({ force: true }).await;

    if (!closed) session.shutdown({ drain: false, reason: 'ivr_reached' satisfies CallRecordDisconnectionReason });

    return true;
}


async function resolveCallSettingsAndroidIosScreening(config: RuntimeAgentConfig['config'], category: voice.AMDCategory, session: voice.AgentSession, closed: boolean,): Promise<boolean> {
    const option = config.call_screening_option;
    if (!option || category !== voice.AMDCategory.MACHINE_SCREENING) return false;

    const identity = option.agent_identity.trim();
    const purpose = option.call_purpose.trim();
    const response = [identity && `Hi, this is ${identity}.`, purpose && `I'm calling to ${purpose}.`].filter(Boolean).join(' ');
    if (response && !closed) await session.say(response, { allowInterruptions: false }).waitForPlayout();
    return true;
}

async function resolveCallSettingsVocemailDetection(config: RuntimeAgentConfig['config'], category: voice.AMDCategory, session: voice.AgentSession, isClosed: () => boolean,): Promise<void> {

    const action = config.voicemail_option?.action;
    if (!action || action.type === 'bridge_transfer' || category !== voice.AMDCategory.MACHINE_VM) return;

    try {
        session.input.setAudioEnabled(false);
        await session.interrupt({ force: true }).await;
        if (isClosed()) return;

        if (action.type === 'hangup') return;

        if (action.type === 'static_text') {
            if (!action.text.trim()) return;
            const speech = session.say(action.text, { allowInterruptions: false });
            await speech.waitForPlayout();
        }
        else if (action.type === 'prompt') {
            if (!action.text.trim()) return;
            const speech = session.generateReply({ instructions: `You have reached voicemail. Leave only a voicemail message following these instructions:\n${action.text}\nDo not ask questions, call tools, or continue the conversation.`, toolChoice: 'none', allowInterruptions: false, });
            await speech.waitForPlayout();
        }
    } finally {
        if (!isClosed()) session.shutdown({ drain: false, reason: 'voicemail_reached' satisfies CallRecordDisconnectionReason });
    }
}
