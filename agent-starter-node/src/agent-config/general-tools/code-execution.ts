// optimize file use forking
import { getJobContext, tool, ToolResult, voice } from '@livekit/agents';
import { getQuickJS } from 'quickjs-emscripten';
import type { CodeTool } from '../../../../app/agents/_lib/functions/general-tools.ts';
import type { RuntimeAgentConfig } from '../../ingestion/get-agent-config.ts';
import { resolve_talk_while_running_support_tool_extension } from './end-call.ts';

function getCodeTools(agentConfig: RuntimeAgentConfig): CodeTool[] {

    //  prevent duplicate code-tool names.
    const seenNames = new Set<string>();

    return agentConfig.config.generalTools.flatMap((configuredTool) => {
        if (configuredTool.type !== 'code') return [];

        const name = configuredTool.name.trim();
        if (!name || seenNames.has(name)) return [];

        seenNames.add(name);
        return [{ ...configuredTool, name }];
    });
}

async function runConfiguredCode(code: string, timeoutMs: number | undefined, abortSignal: AbortSignal,): Promise<unknown> {
    const quickJS = await getQuickJS();
    abortSignal.throwIfAborted();

    // Limit memory and interrupt execution on cancellation or timeout.
    const timeout = getTimeoutMs(timeoutMs);
    const deadline = Date.now() + timeout;
    using runtime = quickJS.newRuntime();
    runtime.setMemoryLimit(16 * 1024 * 1024);
    runtime.setInterruptHandler(() => abortSignal.aborted || Date.now() >= deadline);

    // Wrap the snippet so it can use return and await.
    using context = runtime.newContext();
    using promise = context.unwrapResult(context.evalCode(`(async () => {\n${code}\n})()`));
    // Drain queued promise callbacks before checking whether the snippet finished.
    context.unwrapResult(runtime.executePendingJobs());
    const state = context.getPromiseState(promise);
    if (state.type === 'pending') throw new Error('Code execution returned a promise that did not settle.');
    using result = context.unwrapResult(state);
    // Convert the QuickJS result to a host value and validate it for LiveKit.
    return normalizeCodeResult(context.dump(result));
}

export function createCodeExecutionTools(agentConfig: RuntimeAgentConfig) {
    return getCodeTools(agentConfig).map((config) =>
        tool({
            name: config.name,
            description: config.description.trim(),
            execute: async (_, { abortSignal, ctx }) => {
                let typingPlayer: voice.BackgroundAudioPlayer | undefined;
                try {
                    await resolve_talk_while_running_support_tool_extension('code', ctx.session);

                    // ================================================================
                    // ======================= TYPING SOUND ===========================
                    // ================================================================

                    if (agentConfig.channel === 'voice') { typingPlayer = await resolve_enable_typing_sound_support_tool_extension(config, ctx.session); }
                    abortSignal.throwIfAborted();

                    // ================================================================
                    // ======================= RUN MAIN CODE ==========================
                    // ================================================================

                    const result = await runConfiguredCode(config.code, config.timeout_ms, abortSignal);

                    // ================================================================
                    // ===================== SPEAK AFTER CODE =========================
                    // ================================================================

                    return resolve_speak_after_execution_support_tool_extension(config, result);
                } catch (error) {
                    if (abortSignal.aborted) throw error;

                    console.error(`Configured code tool "${config.name}" failed.`, error);

                    // ================================================================
                    // ===================== SPEAK AFTER ERROR ========================
                    // ================================================================
                    return resolve_speak_after_execution_support_tool_extension(config, { status: 'error', message: error instanceof Error ? error.message : 'Code execution failed.', });
                } finally {

                    // ================================================================
                    // ==================== CLOSE TYPING SOUND ========================
                    // ================================================================

                    await typingPlayer?.close().catch(console.warn);
                }
            },
        }),
    );
}



export function resolve_speak_after_execution_support_tool_extension(config: { speak_after_execution?: boolean }, result: unknown): unknown {
    return config.speak_after_execution === false ? new ToolResult(result, { replyRequired: false }) : result;
}

export async function resolve_enable_typing_sound_support_tool_extension(config: { enable_typing_sound?: boolean }, session: voice.AgentSession) {
    if (!config.enable_typing_sound) return;

    const room = session._roomIO?.rtcRoom ?? getJobContext(false)?.room;
    if (!room) return;

    const player = new voice.BackgroundAudioPlayer();
    try {
        await player.start({ room });
        player.play(voice.BuiltinAudioClip.KEYBOARD_TYPING, true);
        return player;
    } catch (error) {
        console.warn('Could not play code tool typing audio.', error);
        await player.close().catch(console.warn);
        return undefined;
    }
}


// calc timeout

const DEFAULT_TIMEOUT_MS = 30_000;
const MAX_TIMEOUT_MS = 60_000;

function getTimeoutMs(timeoutMs: number | undefined): number {
    if (timeoutMs === undefined || !Number.isFinite(timeoutMs)) return DEFAULT_TIMEOUT_MS;
    return Math.min(Math.max(Math.floor(timeoutMs), 1), MAX_TIMEOUT_MS);
}



// run code

/**
 * QuickJS values are dumped into the host JavaScript realm before validation. LiveKit
 * validates object results with `instanceof Object`, so returning a sandbox
 * object directly makes an otherwise valid result appear invalid. Rebuild the
 * supported JSON-like values in this realm before giving them to LiveKit.
 */
function normalizeCodeResult(value: unknown, seen = new WeakSet<object>()): unknown {
    if (value === null || value === undefined) return value;

    if (typeof value === 'string' || typeof value === 'boolean') return value;
    if (typeof value === 'number') {
        if (Number.isFinite(value)) return value;
        throw new TypeError('Code tool results cannot contain non-finite numbers.');
    }

    if (typeof value !== 'object') {
        throw new TypeError(`Code tool results must be JSON-like values; received ${typeof value}.`);
    }

    if (seen.has(value)) throw new TypeError('Code tool results cannot contain circular references.');
    seen.add(value);

    if (Array.isArray(value)) return value.map((item) => normalizeCodeResult(item, seen));

    if (Object.prototype.toString.call(value) !== '[object Object]') {
        throw new TypeError('Code tool results may only contain plain objects and arrays.');
    }

    const result: Record<string, unknown> = {};
    for (const [key, item] of Object.entries(value)) result[key] = normalizeCodeResult(item, seen);
    return result;
}