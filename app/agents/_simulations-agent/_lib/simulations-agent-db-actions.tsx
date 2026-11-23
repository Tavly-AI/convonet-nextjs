"use server"

import type { z } from "zod"

import { getCurrentWorkspaceId } from "@/app/agents/_lib/helper-actions"
import { prisma } from "@/lib/prisma"

import { simulationRequestSchema } from "./simulations-agent-global-types"

export async function simulations_agent_db_createSimulation(input: z.output<typeof simulationRequestSchema>, simulationId: string | null, savedSimulationId?: string,) {
    const { agentId, ...simulation } = simulationRequestSchema.parse(input)
    if (simulationId !== null && (typeof simulationId !== "string" || !simulationId.trim())) { throw new Error("A LiveKit run ID is required") }
    const workspaceId = await getCurrentWorkspaceId()

    if (savedSimulationId) {
        return prisma.agentSimulation.update({
            where: { id: savedSimulationId, agentId, agent: { workspaceId } },
            data: simulation,
        })
    }

    return prisma.agentSimulation.create({
        data: {
            ...simulation,
            simulationIds: simulationId === null ? [] : [simulationId.trim()],
            agent: { connect: { id: agentId, workspaceId } },
        },
    })
}

export async function simulations_agent_db_listSimulations(agentId: string) {
    const id = simulationRequestSchema.shape.agentId.parse(agentId)
    const workspaceId = await getCurrentWorkspaceId()
    const agent = await prisma.agent.findUnique({
        where: { id, workspaceId },
        select: {
            simulations: { orderBy: { createdAt: "desc" } },
        },
    })

    if (!agent) throw new Error("Agent not found")

    return agent.simulations
}

export async function simulations_agent_db_deleteCase(agentId: string, savedSimulationId: string) {
    const workspaceId = await getCurrentWorkspaceId()
    await prisma.agentSimulation.delete({
        where: { id: savedSimulationId, agentId, agent: { workspaceId } },
    })
}
