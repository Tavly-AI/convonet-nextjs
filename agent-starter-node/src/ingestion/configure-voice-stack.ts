import { inference, llm as livekitLlm, tts as livekitTts } from "@livekit/agents";
import * as openai from "@livekit/agents-plugin-openai";
import * as anthropic from "@livekit/agents-plugin-anthropic";

import * as elevenlabs from "@livekit/agents-plugin-elevenlabs";
import * as sarvam from "@livekit/agents-plugin-sarvam";

import { VOICES_UPDATED, agent_session_model_get_tts_provider, type Voice } from "../../../app/agents/_data/voices-updated.ts";
import type { RuntimeAgentConfig } from "./get-agent-config.ts";
import { agent_session_model_get_llm_provider, type LlmProvider } from "../../../app/agents/_components/main/agent-session-model-server.tsx";
import type { BILLING_GLOBAL_CONFIG_VALUES } from "../../../app/dashboard/billing/_lib/billing-payment-config.ts";
import { realtime_transcription_resolveBoostedKeywords } from "../agent-config/realtime-transcription-settings/realtime-transcription-boosted-keywords.ts";
import { realtime_transcription_resolveTranscriptionMode } from "../agent-config/realtime-transcription-settings/realtime-transcription-transcription-mode.ts";

type TtsVoice = Pick<Voice, "provider" | "voice_id" | "model">;
export type VoiceStack = Awaited<ReturnType<typeof createVoiceStack>>;

export async function createVoiceStack(agentId: string, agentConfig: RuntimeAgentConfig) {

    // ============================================================
    // =========================== LLM ============================
    // ============================================================

    const model = agentConfig.llmConfig.model.trim() || "gpt-4.1";

    const temperature = agentConfig.llmConfig.model_temperature ?? 0.2;

    // Keep the runtime temperature between 0.2 and 0.8, even at the slider extremes.
    const boundedTemprature = Number.isFinite(temperature) ? Math.max(0.2, Math.min(0.8, temperature)) : 0.2;

    let llm;

    if (agent_session_model_get_llm_provider(model) === "gpt") {
        llm = new inference.LLM({ model: `openai/${model}`, modelOptions: { max_completion_tokens: 512, reasoning_effort: "none", }, });
    } else if (agent_session_model_get_llm_provider(model) === "claude") {
        llm = new anthropic.LLM({ model, temperature: boundedTemprature });
    } else if (agent_session_model_get_llm_provider(model) === "gemini") {
        llm = new inference.LLM({ model: `google/${model}` });
    } else {
        llm = openai.LLM.withGroq({ model: "openai/gpt-oss-120b", temperature: boundedTemprature });
    }
    llm.prewarm();

    // ============================================================
    // ===================== LLM FALLBACK =========================
    // ============================================================

    const llmFallbackAdapter = new livekitLlm.FallbackAdapter({ llms: [llm, new inference.LLM({ model: "google/gemini-3.1-flash-lite" })], maxRetryPerLLM: 0, });

    // ============================================================
    // ===================== STT FALLBACK =========================
    // ============================================================

    const sttFallback = [{ model: "assemblyai/universal-3-5-pro" }];

    // ============================================================
    // =========================== STT ============================
    // ============================================================

    // note: add sarvam in future for hindi
    const languages = getProviderLanguages(agentConfig.config.language);

    const sttModel = "nova-3" satisfies keyof typeof BILLING_GLOBAL_CONFIG_VALUES.stt.deepgram;
    const stt = new inference.STT({
        model: `deepgram/${sttModel}`,
        language: languages.deepgram,
        fallback: sttFallback,
        modelOptions: {
            punctuate: true,
            smart_format: true,
            filler_words: false,
            ...(agentConfig.channel === 'voice' ? {
                ...realtime_transcription_resolveTranscriptionMode(agentConfig.config),
                ...realtime_transcription_resolveBoostedKeywords(agentConfig.config),
            } : {}),
        },
    });

    // ============================================================
    // =========================== TTS ============================
    // ============================================================

    const voiceId = agentConfig.config.voiceId?.trim() || "db6b0ed5-d5d3-463d-ae85-518a07d3c2b4";

    let voice_updated: TtsVoice | undefined = VOICES_UPDATED.find((voice) => voice.voice_id === voiceId);

    if (!voice_updated) { voice_updated = await solveCustomVoice(agentId, voiceId) }

    let tts;

    if (voice_updated?.provider === "cartesia") {
        const model = formatModelId(agent_session_model_get_tts_provider(agentConfig.config.voice_model) === "cartesia" ? agentConfig.config.voice_model ?? voice_updated.model : voice_updated.model);
        tts = new inference.TTS({
            model: `cartesia/${model}`,
            voice: voice_updated.voice_id,
            language: languages.cartesia,
            modelOptions: {
                speed: agentConfig.config.voice_speed ?? 1,
                volume: agentConfig.config.volume ?? 1,
            },
        });
    } else if (voice_updated?.provider === "elevenlabs") {
        tts = new elevenlabs.TTS({
            model: agent_session_model_get_tts_provider(agentConfig.config.voice_model) === "elevenlabs" ? agentConfig.config.voice_model ?? voice_updated.model : voice_updated.model,
            voiceId: voice_updated.voice_id,
            language: languages.elevenlabs,
            enableSsmlParsing: Boolean(agentConfig.config.pronunciation_dictionary?.length),
            voiceSettings: {
                ...resolve_elevenlabs_temperature(agentConfig.config.voice_temperature),
                speed: resolve_elevenlabs_speed(agentConfig.config.voice_speed),
            },
        });
    } else if (voice_updated?.provider === "inworld") {
        const model = agent_session_model_get_tts_provider(agentConfig.config.voice_model) === "inworld" ? agentConfig.config.voice_model ?? voice_updated.model : voice_updated.model;
        tts = new inference.TTS({
            model: `inworld/${model}`,
            voice: voice_updated.voice_id,
            language: languages.inworld,
        });
    } else {
        tts = new sarvam.TTS({
            model: "bulbul:v3",
            speaker: "shubh",
            targetLanguageCode: "en-IN",
            sampleRate: 22050,
        });
    }

    // ============================================================
    // ===================== TTS FALLBACK =========================
    // ============================================================

    const cartesiaFallbackTts = new inference.TTS({ model: "cartesia/sonic-3.5", voice: "db6b0ed5-d5d3-463d-ae85-518a07d3c2b4", language: languages.cartesia, });
    const ttsFallbackAdapter = new livekitTts.FallbackAdapter({ ttsInstances: [tts, cartesiaFallbackTts], maxRetryPerTTS: 0, });


    return { llm, stt, tts };
}



type SpeechLanguageProvider = Voice["provider"] | "deepgram" | "sarvam";;
type ProviderLanguages = Record<SpeechLanguageProvider | LlmProvider, string>;

export function getProviderLanguages(language: RuntimeAgentConfig["config"]["language"]): ProviderLanguages {

    const DEFAULT_AGENT_LANGUAGE = "en-US";

    const primaryLanguage = Array.isArray(language) ? language[0] : language;
    const locale = primaryLanguage?.trim().replaceAll("_", "-") || DEFAULT_AGENT_LANGUAGE;
    const speechLanguage = locale.split("-")[0]!.toLowerCase();

    return {
        gpt: locale,
        claude: locale,
        gemini: locale,
        deepgram: speechLanguage,
        elevenlabs: speechLanguage,
        cartesia: speechLanguage,
        inworld: speechLanguage,
        sarvam: locale,
    };
}

async function solveCustomVoice(agentId: string, voiceId: string): Promise<TtsVoice | undefined> {

    const baseUrl = process.env.NEXTJS_APP_URL ?? "http://localhost:3000";
    const params = new URLSearchParams({ agentId, voiceId });

    const customVoice = await fetch(`${baseUrl}/api/agent/get-custom-voice-config?${params}`)
        .then(async (response) => response.ok ? await response.json() as { provider?: Voice["provider"] } : null)
        .catch(() => null);

    if (!customVoice?.provider) return undefined;

    const modelByProvider: Record<Voice["provider"], Voice["model"]> = {
        cartesia: "sonic 3.5",
        elevenlabs: "eleven_v3",
        inworld: "inworld-tts-2",
    };

    return {
        provider: customVoice.provider,
        voice_id: voiceId,
        model: modelByProvider[customVoice.provider],
    };
}

// MISC STATIC CODE

/**
 * Converts a display-friendly model name into a provider-compatible model ID.
 *
 * Example:
 * "sonic 3.5" -> "sonic-3.5"
 * "sonic 3"   -> "sonic-3"
 */
function formatModelId(model: string): string {
    return model.trim().replace(/\s+/g, "-");
}

// https://elevenlabs.io/docs/api-reference/voices/settings/get-default
function resolve_elevenlabs_temperature(voiceTemperature = 1) {
    // Minimum voice temperature is 0.05. Maximum voice temperature is 2.
    const boundedVoiceTemperature = Number.isFinite(voiceTemperature) ? Math.max(0.05, Math.min(2, voiceTemperature)) : 1;
    // Higher temperatures allow more variation while 1 preserves the existing settings.
    const temperatureOffset = boundedVoiceTemperature - 1;

    return {
        // Minimum stability is 0.5. Maximum stability is 0.975.
        // stability: Math.max(0.5, 0.5 - temperatureOffset * 0.5),
        stability: 0.5,
        // Minimum similarity boost is 0.5. Maximum similarity boost is 0.9875.
        // similarity_boost: 0.75 - temperatureOffset * 0.25,
        similarity_boost: 0.75,
    };
}

function resolve_elevenlabs_speed(voiceSpeed = 1) {
    // Minimum speed is 0.7. Maximum speed is 1.2.
    return Number.isFinite(voiceSpeed) ? Math.max(0.7, Math.min(1.2, voiceSpeed)) : 1;
}
