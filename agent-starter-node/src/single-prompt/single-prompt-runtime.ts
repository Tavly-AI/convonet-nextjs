import { custom_tts_node_setup } from '../ingestion/configure-voice-statck-tts-node.ts';
import { Agent, dedent } from '@livekit/agents';
import { createAllAgentToolsAvailable, getHandbookInstructions, getTimezonLanguageInstructions, Hold_conversation_NO_RESPONSE_NEEDED_requestHandler } from '../sharable-code/agent-helpers.ts';
import type { RuntimeAgentConfig } from '../ingestion/get-agent-config.ts';
import { resolveSinglePromptBeginMessage } from './helper-functions.ts';
import { getSafetyGuardrailInstructions } from '../agent-config/security-fallback-settings/security-fallback-saftey-guardrails.ts';

export function createSinglePromptAgentFromData(agentConfig: RuntimeAgentConfig): Agent {
    return Agent.create({
        ttsNode: custom_tts_node_setup(agentConfig.config.volume),
        instructions: dedent` 
            ${agentConfig.llmConfig.generalPrompt.trim() || DEFAULT_GENERAL_PROMPT}
            ${getHandbookInstructions(agentConfig)}
            ${getTimezonLanguageInstructions(agentConfig)}
            ${getSafetyGuardrailInstructions(agentConfig)}
        `,

        onEnter(ctx) { resolveSinglePromptBeginMessage(ctx, agentConfig); },
        // handle NO_RESPONSE_NEEDED
        llmNode: Hold_conversation_NO_RESPONSE_NEEDED_requestHandler.llmNode,

        tools: createAllAgentToolsAvailable(agentConfig),
    });
}

// MICS STATIC CODE

const DEFAULT_GENERAL_PROMPT = dedent`
  You are a friendly, reliable voice assistant that answers questions, explains topics, and completes tasks with available tools.
`;
