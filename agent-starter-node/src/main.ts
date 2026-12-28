import { ServerOptions, cli, defineAgent, inference, voice, type JobContext, type SessionReport } from '@livekit/agents';
import dotenv from 'dotenv';
import { existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { createSinglePromptAgentFromData } from './single-prompt/single-prompt-runtime.ts';
import { createConversationalFlowAgentFromData } from './conversational-flow/conversational-flow-runtime.ts';
import { compileFlowSubflows } from './conversational-flow/helper-functions.ts';
import { getAgentConfig, getAgentIdFromJob, type RuntimeAgentConfig } from './ingestion/get-agent-config.ts';
import { getConversationalFlowConfig } from './ingestion/get-conversational-flow-config.ts';
import { createVoiceStack, type VoiceStack } from './ingestion/configure-voice-stack.ts';
import { registerAutoEgress_StopEgressManualy } from './data-hooks/auto-egress-stop-egress.ts';
import { registerSessionCloseAndErrorEvents, registerSessionDataHooks } from './data-hooks/main.ts';
import { registerToolExecutionEvents } from './data-hooks/tool-events.ts';
import { resolveSpeechSettingsPronunciation } from './agent-config/speech-settings/speech-settings-pronounciation.ts';
import { realtime_transcription_resolveDenoisingMode } from './agent-config/realtime-transcription-settings/realtime-transcription-denoising-mode.ts';
import { registerCallSettingsDetectVoicemail } from './agent-config/call-settings/call-settings-detect-voicemail.ts';
import { registerCallSettingsUserDtmf } from './agent-config/call-settings/call-settings-user-dtmf.ts';
import { registerCallSettingsEndCallOnSilence } from './agent-config/call-settings/call-settings-end-call-on-silence.ts';
import { PER_SESSION_TEST_TYPE } from '../../app/agents/_components/main/agent-session-tertiary-server.ts'
import { LIVEKIT_URL_OPTIONS, VOICE_RUNTIME_AGENT_NAME } from '../../lib/constants.ts'
import { setLangfuseSpanProviders } from './langfuse/langfuse-set-span-providers.ts';
import {
  webhook_global_level_webhooks_call_started_action,
  webhook_global_level_webhooks_chat_started_action,
} from './webhooks/agent-and-global-webhook-handler.ts';
import { RoomServiceClient, ServerError } from 'livekit-server-sdk';
import { ParticipantInfo_Kind } from "@livekit/protocol";

dotenv.config({ path: '.env.local' });

export default defineAgent({
  prewarm: (proc) => { proc.userData.shutdownLangfuse = setLangfuseSpanProviders(); },
  entry: async (ctx) => {
    const shutdownLangfuse = ctx.proc.userData.shutdownLangfuse;
    if (typeof shutdownLangfuse === 'function') { ctx.addShutdownCallback(async () => { await shutdownLangfuse(); }); }

    const agentId = getAgentIdFromJob(ctx);
    const agentConfig = await getAgentConfig(agentId, ctx);

    provisionForOverRideAgentChannelType(agentConfig, ctx.job.room?.name);

    const { llm, stt, tts } = await createVoiceStack(agentId, agentConfig);
    const agent = await createRuntimeAgent(agentId, agentConfig)

    const session = createSession({ llm, stt, tts }, agentConfig);
    const close_and_error_events = registerSessionCloseAndErrorEvents(ctx, session);
    if (agentConfig.channel === 'voice') registerAutoEgress_StopEgressManualy(ctx, session);

    registerToolExecutionEvents(ctx, session);
    registerSpeechSettingsReminders(ctx, session, agentConfig);
    await session.start({ agent, room: ctx.room, ...getSessionStartOptions(agentConfig) });
    registerCallSettingsDetectVoicemail(ctx, session, agentConfig);
    registerCallSettingsUserDtmf(ctx, session, agentConfig);
    registerCallSettingsEndCallOnSilence(ctx, session, agentConfig);

    await ctx.connect();
    void webhook_global_level_webhooks_call_started_action(ctx, agentId, agentConfig);
    void webhook_global_level_webhooks_chat_started_action(ctx, agentId, agentConfig);
    registerSessionDataHooks({ ctx, session, agentConfig, closeEvents: close_and_error_events });
    await resolveAmbientSound(ctx, session, agentConfig);
  },
});

if (import.meta.main) {
  cli.runApp(
    new ServerOptions({
      agent: fileURLToPath(import.meta.url),
      agentName: VOICE_RUNTIME_AGENT_NAME,
      wsURL: LIVEKIT_URL_OPTIONS.DEFAULT,
    }),
  );
}


// MISC STATIC CODE

async function createRuntimeAgent(agentId: string, agentConfig: RuntimeAgentConfig,) {
  if (agentConfig.config.agentType === "conversational_flow") {
    const flowSubflowConfig = await getConversationalFlowConfig(agentId)
    const flatGraph = compileFlowSubflows(flowSubflowConfig)
    return createConversationalFlowAgentFromData(flatGraph, agentConfig)
  }

  return createSinglePromptAgentFromData(agentConfig)
}

export function createSession({ llm, stt, tts }: VoiceStack, { channel, config }: RuntimeAgentConfig) {
  const isChat = channel === 'chat';

  return new voice.AgentSession({
    llm,
    connOptions: { ttsConnOptions: { maxRetry: 0 } },
    ...(isChat
      ? { vad: null, turnHandling: { turnDetection: null } }
      : {
        stt, tts, expressive: false,
        ttsTextTransforms: resolveSpeechSettingsPronunciation(tts, config.pronunciation_dictionary),
        userAwayTimeout: (config.reminder_trigger_ms ?? 10000) > 0 && (config.reminder_max_count ?? 1) > 0 ? (config.reminder_trigger_ms ?? 10000) / 1000 : null,
        turnHandling: {
          turnDetection: new inference.TurnDetector(),
          endpointing: resolveSpeechSettingsResponsiveness(config),
          interruption: resolveSpeechSettingsInterruptionSensitivity(config),
          preemptiveGeneration: { enabled: true, preemptiveTts: false },
        },
      }),
  });
}

function getSessionStartOptions(agentConfig: RuntimeAgentConfig) {
  const isChat = agentConfig.channel === 'chat';

  return {
    record: { audio: true },
    inputOptions: isChat
      ? { textEnabled: true, audioEnabled: false, deleteRoomOnClose: true }
      : { deleteRoomOnClose: false, ...realtime_transcription_resolveDenoisingMode(agentConfig.config) },
    ...(isChat && {
      outputOptions: { transcriptionEnabled: true, audioEnabled: false, syncTranscription: false },
    }),
  };
}

function provisionForOverRideAgentChannelType(agentConfig: RuntimeAgentConfig, roomName: string | undefined) {
  if (!roomName) { throw new Error('Room name is missing from job'); }
  if (roomName.startsWith(`${PER_SESSION_TEST_TYPE.LLM}-`)) agentConfig.channel = 'chat';
}


// https://docs.livekit.io/agents/server/agent-dispatch/#check-caller
async function check_if_InboundCaller_is_available(ctx: JobContext): Promise<boolean> {
  const roomName = ctx.job.room?.name;
  if (!roomName?.startsWith("inbound-")) return true;

  const rooms = new RoomServiceClient(LIVEKIT_URL_OPTIONS.DEFAULT, process.env.LIVEKIT_API_KEY!, process.env.LIVEKIT_API_SECRET!,);

  const participants = await rooms.listParticipants(roomName).catch((error) => { if (error instanceof ServerError && error.code === "not_found") return []; throw error; });
  if (participants.some((participant) => participant.kind === ParticipantInfo_Kind.SIP)) { return true; }

  ctx.shutdown("Inbound caller no longer present");
  return false;
}

// ==============================================================================
// ======================== SPEECH SETTINGS =====================================
// ==============================================================================

// https://docs.livekit.io/agents/logic/sessions/#handling-inactive-users
function registerSpeechSettingsReminders(ctx: Parameters<Parameters<typeof defineAgent>[0]["entry"]>[0], session: voice.AgentSession, { channel, config }: RuntimeAgentConfig) {
  const interval = config.reminder_trigger_ms ?? 10000;
  const maxCount = Math.floor(config.reminder_max_count ?? 1);
  if (channel !== 'voice' || interval <= 0 || maxCount <= 0) return;

  const events = voice.AgentSessionEventTypes;
  let count = 0;
  let hasSpoken = false;
  let closed = false;
  let timer: ReturnType<typeof setTimeout> | undefined;
  let reply: voice.SpeechHandle | undefined;

  async function remind() {
    if (closed || !hasSpoken || session.userState !== 'away' || session.agentState !== 'listening') return;
    if (count >= maxCount) {
      cleanup();
      try {
        session.shutdown();
        await session.close();
      } finally {
        await ctx.deleteRoom();
      }
      return;
    }
    count++;
    try {
      reply = session.generateReply({
        instructions: 'The user has been silent. Briefly check whether they are still present, using the conversation language and context. Do not call tools or end the call.',
        toolChoice: 'none',
      });
      await reply.waitForPlayout();
    } catch (error) {
      if (!closed) console.warn('[Reminders] Failed:', error);
    }
  }

  function onStateChanged(event: voice.UserStateChangedEvent | voice.AgentStateChangedEvent) {
    clearTimeout(timer);
    if (event.type === events.UserStateChanged && event.newState !== 'away') {
      reply?.interrupt(true);
      return;
    }
    if (event.type === events.AgentStateChanged && event.newState === 'speaking') hasSpoken = true;
    if (hasSpoken && session.userState === 'away' && session.agentState === 'listening') {
      timer = setTimeout(() => {
        void remind().catch((error) => console.warn('[Reminders] Failed to end call:', error));
      }, event.type === events.UserStateChanged ? 0 : interval);
    }
  }

  function onUserTranscribed(event: voice.UserInputTranscribedEvent) {
    if (!event.isFinal || !event.transcript.trim()) return;
    count = 0;
    clearTimeout(timer);
    reply?.interrupt(true);
  }

  function cleanup() {
    closed = true;
    clearTimeout(timer);
    reply?.interrupt(true);
    session.off(events.UserStateChanged, onStateChanged);
    session.off(events.AgentStateChanged, onStateChanged);
    session.off(events.UserInputTranscribed, onUserTranscribed);
  }

  session.on(events.UserStateChanged, onStateChanged);
  session.on(events.AgentStateChanged, onStateChanged);
  session.on(events.UserInputTranscribed, onUserTranscribed);
  session.once(events.Close, cleanup);
  ctx.addShutdownCallback(async () => { cleanup(); });
}

async function resolveAmbientSound(ctx: Parameters<Parameters<typeof defineAgent>[0]["entry"]>[0], session: voice.AgentSession, agentConfig: RuntimeAgentConfig,) {
  if (agentConfig.channel !== 'voice') return;

  const ambientSound = agentConfig.config.ambient_sound;
  if (!ambientSound || ambientSound === 'none') return;

  const source = fileURLToPath(new URL(`../assets/background-sounds/${ambientSound}.mp3`, import.meta.url));
  if (!existsSync(source)) { console.warn(`Background sound file missing: ${source}`); return; }

  const backgroundAudio = new voice.BackgroundAudioPlayer({ ambientSound: { source, volume: 0.3 }, });

  ctx.addShutdownCallback(() => backgroundAudio.close());
  session.once(voice.AgentSessionEventTypes.Close, () => { void backgroundAudio.close(); });

  await backgroundAudio.start({ room: ctx.room, agentSession: session });
}

// https://docs.livekit.io/reference/agents/turn-handling-options/#dynamic-endpointing
function resolveSpeechSettingsResponsiveness(config: RuntimeAgentConfig["config"]): Partial<voice.EndpointingOptions> {
  const responsiveness = Math.max(0.2, Math.min(1, config.responsiveness ?? 0.84));

  // Bound the minimum endpointing delay to 100–1220 ms.
  const minDelay = Math.round(1500 - responsiveness * 1400);

  return {
    mode: config.enable_dynamic_responsiveness ? 'dynamic' : 'fixed',
    minDelay,
    maxDelay: minDelay + 300,
  };
}

// https://docs.livekit.io/reference/agents/turn-handling-options/#interruptionoptions
function resolveSpeechSettingsInterruptionSensitivity(config: RuntimeAgentConfig["config"]) {
  const sensitivity = config.interruption_sensitivity ?? 0.9;

  // added custom-boundaries so user cannot select extreme values i guess ?
  const boundedSensitivity = Math.max(0.2, Math.min(0.8, sensitivity));

  return {
    enabled: sensitivity > 0,
    mode: 'adaptive' as const,
    // Custom slider mapping; adaptive detection also controls interruption timing.
    // Keep the thresholds within 200–800 ms and 1–3 words.
    minDuration: Math.round(1000 * (1 - boundedSensitivity)),
    minWords: Math.ceil(3 * (1 - boundedSensitivity)),
  };
}
