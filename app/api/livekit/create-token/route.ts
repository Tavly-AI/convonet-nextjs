import { AccessToken, LiveKitAPI } from "livekit-server-sdk"
import { handle_outbound_call_and_webrtc_billing_errors_and_update_disconnect_reason_in_CallRecord, liveKit_dynamic_url_resolve_global, start_livekit_agent_auto_egress } from "@/app/dashboard/phone-numbers/_lib/outbound-call-actions"
import { NextResponse } from "next/server"
import { z } from "zod"

import { getCurrentUserId } from "@/lib/auth"
import { randomUUID } from "crypto"
import { VOICE_RUNTIME_AGENT_NAME } from "@/lib/constants"
import { prisma } from "@/lib/prisma"
import type { CallRecordDatabaseData } from "../sessionReport/types"
import { PER_SESSION_TEST_TYPE } from "@/app/agents/_components/main/agent-session-tertiary-server"
import { Session_agent_JobMetadata_DynamicVariables, type Session_agent_JobMetadata } from "@/app/agents/_lib/session-storage/session_agent_job_metadata"

export const runtime = "nodejs"

const createTokenSchema = z.object({
    agentId: z.string().trim().min(1, "agentId is required"),
    overRideAudioToChat: z.boolean().optional().default(false),
})

export async function POST(request: Request) {
    const userId = await getCurrentUserId()
    if (!userId) { return NextResponse.json({ error: "Unauthorized" }, { status: 401 }) }

    let input: z.infer<typeof createTokenSchema>

    try {
        input = createTokenSchema.parse(await request.json())
    } catch {
        return NextResponse.json({ error: "agentId is required" }, { status: 400 })
    }

    const url = await liveKit_dynamic_url_resolve_global(request.headers.get("x-vercel-ip-country"))
    const apiKey = process.env.LIVEKIT_API_KEY
    const apiSecret = process.env.LIVEKIT_API_SECRET
    if (!url || !apiKey || !apiSecret) { return NextResponse.json({ error: "LiveKit is not configured" }, { status: 500 }) }

    try {

        // call is default
        // test-llm is for overRideAgentChannelType
        const roomPrefix = input.overRideAudioToChat ? PER_SESSION_TEST_TYPE.LLM : "call"
        const roomName = `${roomPrefix}-${randomUUID()}`

        const identity = `user-${userId}`
        const token = new AccessToken(apiKey, apiSecret, { identity, ttl: "1h" })

        token.addGrant({
            room: roomName,
            roomJoin: true,
            canPublish: true,
            canSubscribe: true,
            canPublishData: true,
        })

        const livekit = new LiveKitAPI({ host: url, apiKey, secret: apiSecret })
        const session_jobMetadata: Session_agent_JobMetadata = {
            agentId: input.agentId,
            session_dynamic_variables: await Session_agent_JobMetadata_DynamicVariables(),
        }

        await appendDataBaseCallRecord(userId, roomName, input.agentId,)

        await start_livekit_agent_auto_egress(livekit, roomName)

        await livekit.agentDispatch.createDispatch(roomName, VOICE_RUNTIME_AGENT_NAME, {
            metadata: JSON.stringify(session_jobMetadata),
        })

        return NextResponse.json({
            token: await token.toJwt(),
            url,
            roomName,
            identity,
            agentName: VOICE_RUNTIME_AGENT_NAME,
        })
    } catch (error) {
        const message = (error instanceof Error && error.message) || "Failed to create LiveKit token"
        return NextResponse.json({ error: message }, { status: 500 })
    }
}

async function appendDataBaseCallRecord(userId: number, roomName: string, agentId: string) {

    const user = await prisma.user.findUnique({
        where: { id: userId },
        select: { workspaceId: true },
    })
    if (!user?.workspaceId) { throw new Error("Workspace not found") }

    const agent = await prisma.agent.findFirst({
        where: { id: agentId, workspaceId: user.workspaceId },
        select: { channel: true },
    })
    if (!agent) { throw new Error("Agent not found in the current workspace") }

    const data = {
        workspaceId: user.workspaceId,
        call_id: roomName,
        agent_id: agentId,
        channel: agent.channel === "chat" ? "chat" : "voice",
        call_status: "registered" as CallRecordDatabaseData["call_status"],
    }


    // ====================================================================================
    // ==================== HANDLE DISCONNET REASONS  =====================================
    // ====================================================================================

    await handle_outbound_call_and_webrtc_billing_errors_and_update_disconnect_reason_in_CallRecord(data)
    return prisma.callRecord.create({ data })
}
