"use server"

import type { z } from "zod"

import { getCurrentWorkspaceId } from "@/app/agents/_lib/helper-actions"
import type { Session_agent_JobMetadata } from "@/app/agents/_lib/session-storage/session_agent_job_metadata"
import { VOICE_RUNTIME_AGENT_NAME } from "@/lib/constants"
import { prisma } from "@/lib/prisma"

import { simulationRequestSchema } from "./simulations-agent-global-types"

const projectId = process.env.LIVEKIT_PROJECT_ID
const token = process.env.LIVEKIT_SESSION_TOKEN

const runsUrl = projectId
    ? `https://beta-api.livekit.cloud/v0/projects/${encodeURIComponent(projectId)}/simulation-runs`
    : undefined

export async function simulations_agent_livekit_startRun(agentId: string, scenarios: (Pick<z.output<typeof simulationRequestSchema>, "name" | "userPrompt" | "successCriteria"> & { variables?: unknown })[],) {
    if (!Array.isArray(scenarios) || scenarios.length < 1 || scenarios.length > 250) { return { ok: false, status: 400, error: "Select between 1 and 250 test cases" } as const }

    const workspaceId = await getCurrentWorkspaceId()
    const inputs = scenarios.map(scenario => simulationRequestSchema.parse({ ...scenario, agentId }))
    const agent = await prisma.agent.findUnique({ where: { id: agentId, workspaceId }, select: { id: true } })
    if (!agent) return { ok: false, status: 404, error: "Agent not found" } as const

    if (!runsUrl || !token) return { ok: false, status: 503, error: "LiveKit simulations are not configured" } as const

    const response = await fetch(runsUrl, {
        method: "POST",
        headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" },
        body: JSON.stringify({
            agentName: VOICE_RUNTIME_AGENT_NAME,
            mode: "SIMULATION_MODE_TEXT",
            scenarioGroup: {
                name: inputs.length === 1 ? inputs[0].name : "Selected test cases",
                scenarios: inputs.map(input => {
                    const userdata: Session_agent_JobMetadata & { workspaceId: string } = {
                        agentId: agent.id,
                        workspaceId,
                        session_dynamic_variables: Object.fromEntries(input.variables.map(({ name, value }) => [name, value]),),
                    }

                    return {
                        label: input.name,
                        instructions: input.userPrompt,
                        agentExpectations: input.successCriteria,
                        userdata: JSON.stringify(userdata),
                    }
                }),
            },
        }),
        signal: AbortSignal.timeout(15_000),
    })
    if (!response.ok) return { ok: false, status: 502, error: "LiveKit could not start the simulation" } as const

    const run = await response.json().catch(() => null)
    const simulationRunId = typeof run?.simulationRunId === "string" ? run.simulationRunId.trim() : ""
    if (!simulationRunId) return { ok: false, status: 502, error: "LiveKit returned no simulation run ID" } as const

    return { ok: true, simulationRunId } as const
}

export async function simulations_agent_livekit_getRunSummary(savedSimulationId: string, simulationId: string) {
    const workspaceId = await getCurrentWorkspaceId()
    const simulation = await prisma.agentSimulation.findUnique({
        where: { id: savedSimulationId, simulationIds: { has: simulationId }, agent: { workspaceId } },
        select: { id: true },
    })
    if (!simulation) return { status: "error", message: "Simulation run not found." } as const

    if (!runsUrl || !token) return { status: "error", message: "LiveKit simulations are not configured." } as const

    const runUrl = `${runsUrl}/${encodeURIComponent(simulationId)}`
    const requestOptions = {
        headers: { Authorization: `Bearer ${token}` },
        cache: "no-store" as const,
    }
    const response = await fetch(`${runUrl}/summary`, { ...requestOptions, signal: AbortSignal.timeout(15_000), })
    const body = await response.json().catch(() => null)

    if (!response.ok) {
        const errorCode = String(body?.code ?? body?.error?.code ?? "").toLowerCase().replaceAll("_", "")
        if (response.status === 412 || errorCode === "failedprecondition" || errorCode === "9") { return { status: "pending" } as const }
        if (response.status === 404) return { status: "unavailable" } as const
        return { status: "error", message: "Could not load the run summary." } as const
    }

    const summary: {
        passed?: number
        failed?: number
        goingWell?: string
        toImprove?: string
        issues?: { label?: string; description?: string; suggestion?: string }[]
        chatHistory?: Record<string, {
            items?: {
                message?: { role?: string; content?: { text?: string }[] }
                functionCall?: { name?: string; callId?: string; arguments?: string; createdAt?: string }
                functionCallOutput?: { name?: string; callId?: string; output?: string; isError?: boolean; createdAt?: string }
            }[]
        }>
    } | undefined = body?.summary
    if (!summary || typeof summary !== "object") return { status: "unavailable" } as const

    const details = await fetch(runUrl, { ...requestOptions, signal: AbortSignal.timeout(5000) }).then(response => response.ok ? response.json() : null).catch(() => null)
    const run = details?.run
    const score = (value: unknown) => typeof value === "number" && Number.isFinite(value) && value >= 0 && value <= 1 ? value : undefined
    const metrics = { overallScore: score(run?.metrics?.overallScore), conciseness: score(run?.metrics?.conciseness), conversationProgression: score(run?.metrics?.conversationProgression), }

    const jobs = new Map<string, {
        id: string
        label: string
        endedAt?: string
        error?: string
        verdict?: "Passed" | "Failed"
    }>()
    if (Array.isArray(run?.jobs)) {
        for (const job of run.jobs) {
            if (typeof job?.id !== "string" || !job.id) continue
            const completion = job.metrics?.taskCompletion
            jobs.set(job.id, {
                id: job.id,
                label: typeof job.label === "string" && job.label.trim() ? job.label.trim() : `Scenario ${jobs.size + 1}`,
                endedAt: typeof job.endedAt === "string" ? job.endedAt : undefined,
                error: typeof job.error === "string" ? job.error : undefined,
                verdict: completion === 1 ? "Passed" : completion === 0 ? "Failed" : undefined,
            })
        }
    }
    for (const id of Object.keys(summary.chatHistory ?? {})) {
        if (!jobs.has(id)) jobs.set(id, { id, label: `Scenario ${jobs.size + 1}` })
    }

    return { status: "ready", summary, metrics, jobs: [...jobs.values()] } as const
}
