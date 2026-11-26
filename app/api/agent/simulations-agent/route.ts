import { z } from "zod"
import { NextResponse } from "next/server"

import { simulations_agent_db_createSimulation } from "@/app/agents/_simulations-agent/_lib/simulations-agent-db-actions"
import { simulations_agent_livekit_startRun } from "@/app/agents/_simulations-agent/_lib/simulations-agent-livekit-actions"
import { simulationRequestSchema } from "@/app/agents/_simulations-agent/_lib/simulations-agent-global-types"
import { getCurrentUserId } from "@/lib/auth"
import { prisma } from "@/lib/prisma"

export const runtime = "nodejs"

export async function POST(request: Request) {
    const userId = await getCurrentUserId()
    if (!userId) { return NextResponse.json({ error: "Unauthorized" }, { status: 401 }) }

    const body = await request.json().catch(() => null)
    const savedSimulationId = new URL(request.url).searchParams.get("savedSimulationId")
    const batchSchema = z.object({
        agentId: simulationRequestSchema.shape.agentId,
        savedSimulationIds: z.array(z.string().trim().min(1)).min(1).max(250).refine(ids => new Set(ids).size === ids.length),
    })

    const isBatch = body !== null && typeof body === "object" && "savedSimulationIds" in body
    const batch = isBatch ? batchSchema.safeParse(body) : undefined
    const inline = isBatch ? undefined : simulationRequestSchema.safeParse(body)

    const agentId = batch?.data?.agentId ?? inline?.data?.agentId
    if (!agentId || (isBatch && savedSimulationId !== null)) { return NextResponse.json({ error: "Invalid simulation settings or test case selection." }, { status: 400 }) }

    const ids = batch?.data?.savedSimulationIds ?? (savedSimulationId ? [savedSimulationId] : [])

    try {
        const user = await prisma.user.findUnique({
            where: { id: userId },
            select: { workspaceId: true },
        })
        if (!user?.workspaceId) { return NextResponse.json({ error: "Workspace access required" }, { status: 403 }) }

        const agent = await prisma.agent.findFirst({
            where: { id: agentId, workspaceId: user.workspaceId },
            select: { id: true, workspaceId: true },
        })
        if (!agent) { return NextResponse.json({ error: "Agent not found" }, { status: 404 }) }

        const caseFilter = { agentId: agent.id, agent: { workspaceId: agent.workspaceId } }
        const savedCases = ids.length ? await prisma.agentSimulation.findMany({
            where: { ...caseFilter, id: { in: ids } },
            select: { id: true, name: true, userPrompt: true, successCriteria: true, variables: true },
        }) : []

        const casesById = new Map(savedCases.map(testCase => [testCase.id, testCase]))
        const scenarios = ids.length ? ids.map(id => casesById.get(id)) : [inline?.data]
        if (scenarios.some(scenario => !scenario)) { return NextResponse.json({ error: "Test case not found" }, { status: 404 }) }

        const run = await simulations_agent_livekit_startRun(agent.id, scenarios.filter(scenario => scenario !== undefined))
        if (!run.ok) return NextResponse.json({ error: run.error }, { status: run.status })
        const { simulationRunId } = run

        try {
            if (ids.length) {
                await prisma.$transaction([...ids].sort().map(id => prisma.agentSimulation.update({
                    where: { ...caseFilter, id },
                    data: { simulationIds: { push: simulationRunId } },
                })))
            } else if (inline?.success) {
                await simulations_agent_db_createSimulation(inline.data, simulationRunId)
            }
        } catch (error) {
            console.error("Failed to save agent simulation", simulationRunId, error)
            return NextResponse.json({ simulationRunId, error: "LiveKit accepted the run, but saving it failed" }, { status: 500 },)
        }

        return NextResponse.json({ simulationRunId }, { status: 202 })
    } catch (error) {
        console.error("Failed to start agent simulation", error)
        return NextResponse.json({ error: "Failed to start the simulation" }, { status: 500 })
    }
}
