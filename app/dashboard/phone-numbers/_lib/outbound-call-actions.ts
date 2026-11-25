"use server"

import { randomUUID } from "crypto"
import { LiveKitAPI, SipCallError } from "livekit-server-sdk"
import { z } from "zod"

import { getCurrentWorkspaceId } from "@/app/agents/_lib/helper-actions"
import { Session_agent_JobMetadata_DynamicVariables, type Session_agent_JobMetadata } from "@/app/agents/_lib/session-storage/session_agent_job_metadata"
import { AGENT_CHANNELS, INTERNATION_PHONE_NUMBER_SCHEMA, VOICE_RUNTIME_AGENT_NAME } from "@/lib/constants"
import { prisma } from "@/lib/prisma"

const startOutboundTestCallSchema = z.object({
  phoneNumberId: z.string().trim().min(1),
  destinationNumber: INTERNATION_PHONE_NUMBER_SCHEMA,
})

export async function startOutboundTestCall(input: { phoneNumberId: string; destinationNumber: string, workspaceId?: string, batchCallId?: string, session_agent_job_metadata_dynamicVariables_from_batch_call?: Session_agent_JobMetadata["session_dynamic_variables"] }) {

  const parsed = startOutboundTestCallSchema.parse(input)
  const workspaceId = input.workspaceId ?? await getCurrentWorkspaceId()

  const phoneNumber = await prisma.phoneNumber.findFirst({
    where: {
      id: parsed.phoneNumberId,
      workspaceId,
    },
    select: {
      phoneNumber: true,
      config: {
        select: {
          outboundAgents: true,
        },
      },
      sipTrunkConnection: {
        select: {
          livekitOutboundTrunkId: true,
        },
      },
    },
  })

  if (!phoneNumber) {
    throw new Error("Phone number not found.")
  }

  const agentId = readAgentId(phoneNumber.config?.outboundAgents)
  if (!agentId) { throw new Error("Select an outbound call agent before placing a test call.") }

  const agent = await prisma.agent.findFirst({
    where: {
      id: agentId,
      workspaceId,
      channel: AGENT_CHANNELS.VOICE,
    },
    select: { id: true, config: true },
  })

  if (!agent) { throw new Error("The selected outbound call agent is unavailable.") }

  const outboundTrunkId = phoneNumber.sipTrunkConnection?.livekitOutboundTrunkId
  if (!outboundTrunkId) { throw new Error("LiveKit outbound trunk is not configured for this number.") }

  const host = process.env.LIVEKIT_URL
  const apiKey = process.env.LIVEKIT_API_KEY
  const secret = process.env.LIVEKIT_API_SECRET
  if (!host || !apiKey || !secret) { throw new Error("LiveKit credentials are not configured.") }

  const roomName = `outbound-${randomUUID()}`
  const participantIdentity = `outbound-${randomUUID()}`
  const livekit = new LiveKitAPI({ host, apiKey, secret })
  const session_jobMetadata: Session_agent_JobMetadata = {
    agentId: agent.id,
    session_dynamic_variables: input.batchCallId ? input.session_agent_job_metadata_dynamicVariables_from_batch_call : await Session_agent_JobMetadata_DynamicVariables(),
  }

  const dispatch = await livekit.agentDispatch.createDispatch(
    roomName,
    VOICE_RUNTIME_AGENT_NAME,
    {
      metadata: JSON.stringify(session_jobMetadata),
    }
  )

  try {
    await prisma.callRecord.upsert({
      where: { call_id: roomName },
      create: {
        workspaceId,
        batchCallId: input.batchCallId ?? null,
        call_id: roomName,
        agent_id: agent.id,
        channel: "voice",
        call_type: "outbound",
        from_number: phoneNumber.phoneNumber,
        to_number: parsed.destinationNumber,
        call_status: "registered",
      },
      update: {
        agent_id: agent.id,
        channel: "voice",
        call_type: "outbound",
        from_number: phoneNumber.phoneNumber,
        to_number: parsed.destinationNumber,
      },
    })

    const participant = await livekit.sip.createSipParticipant(
      outboundTrunkId,
      parsed.destinationNumber,
      roomName,
      {
        fromNumber: phoneNumber.phoneNumber,
        participantIdentity,
        participantName: "Test Call Recipient",
        waitUntilAnswered: false,
        ringingTimeout: ((agent.config as { ring_duration_ms?: number }).ring_duration_ms ?? 30_000) / 1000,
        maxCallDuration: ((agent.config as { max_call_duration_ms?: number })?.max_call_duration_ms ?? 3_600_000) / 1000,
      }
    )

    return { roomName, participantIdentity: participant.participantIdentity, sipCallId: participant.sipCallId, }
  } catch (error) {
    await livekit.agentDispatch.deleteDispatch(dispatch.id, roomName).catch(() => undefined)

    if (error instanceof SipCallError) { throw new Error(`Call failed: ${error.sipStatusCode} ${error.sipStatus}`) }
    throw error
  }
}

function readAgentId(value: unknown) {
  if (!Array.isArray(value)) return ""

  const agent = value[0]
  if (!agent || typeof agent !== "object" || !("agent_id" in agent)) return ""

  return typeof agent.agent_id === "string" ? agent.agent_id : ""
}
