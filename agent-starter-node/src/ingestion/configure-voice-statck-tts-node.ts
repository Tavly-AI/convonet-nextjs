import { Agent, type voice } from '@livekit/agents';
import { TTS } from '@livekit/agents-plugin-elevenlabs';
import { AudioFrame } from '@livekit/rtc-node';

export async function* custom_tts_node_setup(ctx: voice.AgentContext, text: AsyncIterable<string>, modelSettings: voice.ModelSettings) {
    const stream = await Agent.default.ttsNode(ctx.agent, text, modelSettings);
    if (!stream) return;

    // =======================================================
    // ================ HANDLE 11LABS VOLUME =================
    // =======================================================

    for await (const frame of stream) { yield boostVolume(frame, ctx); }
}

function boostVolume(frame: AudioFrame, ctx: voice.AgentContext): AudioFrame {

    // only an active 11labs TTS instance reaches the gain calculation. 
    if (!(ctx.agent.getActivityOrThrow().tts instanceof TTS)) return frame;

    const { volume } = ctx.session.userData as { volume?: number };
    if (typeof volume !== 'number' || !Number.isFinite(volume)) return frame;

    const gain = Math.max(0, Math.min(2, volume));
    if (gain === 1) return frame;

    const data = frame.data.map(sample => Math.max(-32768, Math.min(32767, Math.round(sample * gain))));
    return new AudioFrame(data, frame.sampleRate, frame.channels, frame.samplesPerChannel, frame.userdata);
}
