import { Agent, type voice } from '@livekit/agents';
import { AudioFrame } from '@livekit/rtc-node';

export function custom_tts_node_setup(volume = 1) {
    return async function* (ctx: voice.AgentContext, text: AsyncIterable<string>, modelSettings: voice.ModelSettings) {
        const stream = await Agent.default.ttsNode(ctx.agent, text, modelSettings);
        if (!stream) return;

        // =======================================================
        // ================ HANDLE 11LABS VOLUME =================
        // =======================================================

        for await (const frame of stream) { yield boost_deboost_volume(frame, volume); }
    };
}

function boost_deboost_volume(frame: AudioFrame, volume: number): AudioFrame {
    // Minimum gain is 0. Maximum gain is 2.
    const gain = Number.isFinite(volume) ? Math.max(0, Math.min(2, volume)) : 1;
    if (gain === 1) return frame;

    // Apply gain to synthesized audio frames from every TTS provider.
    const data = frame.data.map(sample => Math.max(-32768, Math.min(32767, Math.round(sample * gain))));
    return new AudioFrame(data, frame.sampleRate, frame.channels, frame.samplesPerChannel, frame.userdata);
}
