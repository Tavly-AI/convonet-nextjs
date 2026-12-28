import { beta, getJobContext, type voice } from '@livekit/agents';
import type { GeneralTool } from '../../../../app/agents/_lib/functions/general-tools.ts';
import { getAgentConfig, getAgentIdFromJob } from '../../ingestion/get-agent-config.ts';

export const endCallTool = beta.createEndCallTool({
    deleteRoom: true,
    endInstructions: null,
    ignoreOnEnter: true,
    onToolCalled: async ({ ctx }) => {
        try {
            await resolve_talk_while_running_support_tool_extension('end_call', ctx.session);
        } catch (error) {
            console.warn('Could not play the end-call message.', error);
        }
    },
});

export async function resolve_talk_while_running_support_tool_extension(toolType: GeneralTool['type'], session: voice.AgentSession,): Promise<void> {
    const job = getJobContext(false);
    const agent = job ? await getAgentConfig(getAgentIdFromJob(job), job) : undefined;
    const tool = agent?.config.generalTools.find((tool) => tool.type === toolType);
    const config = tool && 'speak_during_execution' in tool ? tool : undefined;

    const message = config?.speak_during_execution && config.execution_message_description?.trim();
    if (!message) return;

    const speech = config?.execution_message_type === 'static_text' ? session.say(message, { allowInterruptions: false }) : session.generateReply({ instructions: message, allowInterruptions: false, toolChoice: 'none' });

    await speech.waitForPlayout();
}
