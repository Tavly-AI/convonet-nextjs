import { z } from "zod"

import { LLM_MODELS } from "@/app/agents/_components/main/agent-session-model-server"

export const simulationRequestSchema = z.object({
    agentId: z.string().trim().min(1),
    name: z.string().trim().min(1).default("Agent test"),
    userPrompt: z.string().trim().min(1),
    successCriteria: z.string().trim().min(1),
    variables: z.array(z.object({
        name: z.string().trim().min(1),
        value: z.string(),
    })).default([]),
    model: z.enum(LLM_MODELS.map(([model]) => model)).default("gpt-4.1"),
})
