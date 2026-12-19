"use server"

import { randomUUID } from "crypto"
import { LiveKitAPI, ServerError, SipCallError } from "livekit-server-sdk"
import { AudioMixing, EncodedFileOutput, EncodedFileType, RoomCompositeEgressRequest, RoomEgress, S3Upload } from "@livekit/protocol"
import { z } from "zod"

import type { CallRecordDatabaseData, CallRecordDisconnectionReason } from "@/app/api/livekit/sessionReport/types"
import type { Prisma } from "@/generated/prisma/client"
import { getCurrentWorkspaceId } from "@/app/agents/_lib/helper-actions"
import { Session_agent_JobMetadata_DynamicVariables, type Session_agent_JobMetadata } from "@/app/agents/_lib/session-storage/session_agent_job_metadata"
import { parsePhoneNumberFromString } from "libphonenumber-js"
import { AGENT_CHANNELS, INTERNATION_PHONE_NUMBER_SCHEMA, LIVEKIT_URL_OPTIONS, VOICE_RUNTIME_AGENT_NAME } from "@/lib/constants"
import { prisma } from "@/lib/prisma"
import { check_allowed_outbound_countries_in_outbound_call_agent } from "./outbound-call-actions-helper"

const startOutboundTestCallSchema = z.object({
  phoneNumberId: z.string().trim().min(1),
  destinationNumber: INTERNATION_PHONE_NUMBER_SCHEMA,
})

export async function startOutboundTestCall(input: { phoneNumberId: string; destinationNumber: string, workspaceId?: string, privateApiKey?: string, batchCallId?: string, session_agent_job_metadata_dynamicVariables_from_batch_call?: Session_agent_JobMetadata["session_dynamic_variables"] }) {

  const parsed = startOutboundTestCallSchema.parse(input)

  const workspaceKey = input.privateApiKey === undefined ? null : await prisma.apiKey.findUnique({
    where: { key: input.privateApiKey, type: "PRIVATE" },
    select: { workspaceId: true },
  })
  if (input.privateApiKey !== undefined && !workspaceKey) return { error: "A private API key is required.", status: 401 } as const

  const workspaceId = workspaceKey?.workspaceId ?? input.workspaceId ?? await getCurrentWorkspaceId()

  const phoneNumber = await prisma.phoneNumber.findFirst({
    where: {
      workspaceId,
      ...(workspaceKey && parsed.phoneNumberId.startsWith("+")
        ? { phoneNumber: parsed.phoneNumberId }
        : { id: parsed.phoneNumberId }),
    },
    select: {
      phoneNumber: true,
      config: {
        select: {
          outboundAgents: true,
          allowedOutboundCountryList: true,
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
    if (workspaceKey) return { error: "No phone number with that ID exists in this workspace.", status: 404 } as const
    throw new Error("Phone number not found.")
  }


  // ====================================================================================
  // ======================== HANDLE ALLOWED COUNTRIES ==================================
  // ====================================================================================

  const check_allowed_outbound_countries = check_allowed_outbound_countries_in_outbound_call_agent(phoneNumber.config?.allowedOutboundCountryList, parsed.destinationNumber, input.batchCallId)
  if ("error" in check_allowed_outbound_countries) return { error: check_allowed_outbound_countries.error }

  // ====================================================================================
  // ========================== SETUP LIVEKIT CLIENT ====================================
  // ====================================================================================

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

  const host = await liveKit_dynamic_url_resolve_global(parsePhoneNumberFromString(parsed.destinationNumber)?.country)
  const apiKey = process.env.LIVEKIT_API_KEY
  const secret = process.env.LIVEKIT_API_SECRET
  if (!host || !apiKey || !secret) { throw new Error("LiveKit credentials are not configured.") }

  const roomName = `outbound-${randomUUID()}`


  // ====================================================================================
  // ========================== HANDLE BILLING CHECK ====================================
  // ====================================================================================

  await handle_outbound_call_and_webrtc_billing_errors_and_update_disconnect_reason_in_CallRecord({
    workspaceId,
    batchCallId: input.batchCallId ?? null,
    call_id: roomName,
    agent_id: agent.id,
    channel: "voice",
    call_type: "outbound",
    from_number: phoneNumber.phoneNumber,
    to_number: parsed.destinationNumber,
  })

  const participantIdentity = `outbound-${randomUUID()}`
  const livekit = new LiveKitAPI({ host, apiKey, secret })
  const session_jobMetadata: Session_agent_JobMetadata = {
    agentId: agent.id,
    session_dynamic_variables: input.batchCallId ? input.session_agent_job_metadata_dynamicVariables_from_batch_call : workspaceKey ? {} : await Session_agent_JobMetadata_DynamicVariables(),
  }


  // ====================================================================================
  // ============================ HANDLE AUTO EGRESS ====================================
  // ====================================================================================

  await start_livekit_agent_auto_egress(livekit, roomName)

  // ====================================================================================
  // ========================= HANDLE AGENT DISPATCH=====================================
  // ====================================================================================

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
        waitUntilAnswered: true,
        ringingTimeout: ((agent.config as { ring_duration_ms?: number }).ring_duration_ms ?? 30_000) / 1000,
        maxCallDuration: ((agent.config as { max_call_duration_ms?: number })?.max_call_duration_ms ?? 3_600_000) / 1000,
      }
    )

    return { roomName, participantIdentity: participant.participantIdentity, sipCallId: participant.sipCallId, }
  } catch (error) {
    await livekit.agentDispatch.deleteDispatch(dispatch.id, roomName).catch(() => undefined)

    return handle_outbound_call_errors_and_update_disconnect_reason_in_CallRecord(error, roomName, input.batchCallId)
  }
}

// MISC CODE

function readAgentId(value: unknown) {
  if (!Array.isArray(value)) return ""

  const agent = value[0]
  if (!agent || typeof agent !== "object" || !("agent_id" in agent)) return ""

  return typeof agent.agent_id === "string" ? agent.agent_id : ""
}


// ====================================================================================
// ==================== HANDLE DISCONNET REASONS  =====================================
// ====================================================================================

// 408/480: no answer or timeout. 486: busy. 603: declined.
// https://docs.livekit.io/telephony/making-calls/outbound-calls/#handling-call-outcomes

// 403: forbidden. 503: service unavailable.
// https://docs.livekit.io/reference/telephony/troubleshooting/

// 484: incomplete or incorrectly formatted destination.
// https://docs.livekit.io/telephony/start/providers/didww/#troubleshooting

// 482: routing loop. 483: hop limit exceeded.
// https://datatracker.ietf.org/doc/html/rfc3261#section-16.3

// 604: destination does not exist. See the SIP standard for this code.
// https://www.rfc-editor.org/rfc/rfc3261.html#section-21.6.3
async function handle_outbound_call_errors_and_update_disconnect_reason_in_CallRecord(error: unknown, roomName: string, batchCallId?: string) {

  // no dial made - server gave error
  if (!(error instanceof SipCallError)) {
    if (error instanceof ServerError && error.status === 408) {
      await prisma.callRecord.update({
        where: { call_id: roomName },
        data: { call_status: "error", disconnection_reason: "dial_failed" },
      })

      if (!batchCallId) { return { error: "The SIP request timed out before the call connected. Ringing could not be confirmed." } }
    }

    throw error
  }

  const code = error.sipStatusCode

  if (code !== undefined && Number.isInteger(code)) {
    let reason: CallRecordDisconnectionReason = "dial_failed"

    if (code === 408 || code === 480) { reason = "dial_no_answer" }
    else if (code === 484 || code === 604) { reason = "invalid_destination" }
    else if (code === 486) { reason = "dial_busy" }
    else if (code === 603) { reason = "user_declined" }
    else if (code === 403) { reason = "telephony_provider_permission_denied" }
    else if (code === 503) { reason = "telephony_provider_unavailable" }
    else if (code === 482 || code === 483) { reason = "sip_routing_error" }

    await prisma.callRecord.update({
      where: { call_id: roomName },
      data: {
        call_status: (code === 403 || code === 503 || reason === "sip_routing_error" ? "error" : "not_connected") satisfies NonNullable<CallRecordDatabaseData["call_status"]>,
        disconnection_reason: reason,
      },
    })
  }

  throw new Error(`Call failed: ${code} ${error.sipStatus}`)
}

export async function handle_outbound_call_and_webrtc_billing_errors_and_update_disconnect_reason_in_CallRecord(callRecord: Prisma.CallRecordUncheckedCreateInput,): Promise<void> {
  const billing = await prisma.billing.findUnique({
    where: { workspaceId: callRecord.workspaceId },
    select: { balance: true },
  })

  if (billing && billing.balance.gt(0)) return

  const blockedAt = BigInt(Date.now())
  await prisma.callRecord.create({
    data: {
      ...callRecord,
      call_status: "error",
      disconnection_reason: "no_valid_payment",
      start_timestamp: blockedAt,
      end_timestamp: blockedAt,
      duration_ms: 0,
    } satisfies Prisma.CallRecordUncheckedCreateInput & Pick<CallRecordDatabaseData, "call_status" | "disconnection_reason">,
  })

  throw new Error("Insufficient workspace credits. Add credits to place an outbound call.")
}

// ====================================================================================
// ======================== HANDLE AUTO EGRESS ========================================
// ====================================================================================

export async function start_livekit_agent_auto_egress(livekit: LiveKitAPI, roomName: string): Promise<boolean> {
  if (!(livekit instanceof LiveKitAPI)) throw new Error("A server-side LiveKit client is required.")

  const accessKey = process.env.AWS_ACCESS_KEY_ID
  const secret = process.env.AWS_SECRET_ACCESS_KEY
  const region = process.env.AWS_REGION
  const bucket = process.env.EGRESS_RECORDINGS_S3_BUCKET
  const prefix = process.env.EGRESS_RECORDINGS_S3_BUCKET_PREFIX?.replace(/^\/+|\/+$/g, "")
  if (!accessKey || !secret || !region || !bucket || !prefix) {
    console.warn("LiveKit auto egress requires S3 recording configuration.")
    return false
  }

  const egress = new RoomEgress({
    room: new RoomCompositeEgressRequest({
      roomName,
      audioOnly: true,
      audioMixing: AudioMixing.DUAL_CHANNEL_AGENT,
      fileOutputs: [
        new EncodedFileOutput({
          filepath: `${prefix}/${roomName}.ogg`,
          fileType: EncodedFileType.OGG,
          output: { case: "s3", value: new S3Upload({ accessKey, secret, region, bucket }) },
        }),
      ],
    }),
  })

  await livekit.room.createRoom({ name: roomName, egress })
  return true
}

export async function start_livekit_agent_auto_egress_inbound_calls(): Promise<RoomEgress | undefined> {
  const accessKey = process.env.AWS_ACCESS_KEY_ID
  const secret = process.env.AWS_SECRET_ACCESS_KEY
  const region = process.env.AWS_REGION
  const bucket = process.env.EGRESS_RECORDINGS_S3_BUCKET
  const prefix = process.env.EGRESS_RECORDINGS_S3_BUCKET_PREFIX?.replace(/^\/+|\/+$/g, "")
  if (!accessKey || !secret || !region || !bucket || !prefix) {
    console.warn("LiveKit auto egress requires S3 recording configuration.")
    return undefined
  }

  return new RoomEgress({
    room: new RoomCompositeEgressRequest({
      audioOnly: true,
      audioMixing: AudioMixing.DUAL_CHANNEL_AGENT,
      fileOutputs: [
        new EncodedFileOutput({
          filepath: `${prefix}/{room_name}.ogg`,
          fileType: EncodedFileType.OGG,
          output: { case: "s3", value: new S3Upload({ accessKey, secret, region, bucket }) },
        }),
      ],
    }),
  })
}

// ====================================================================================
// ====================== RESOLVE DYNAMIC LIVEKIT URL =================================
// ====================================================================================

const EU_COUNTRY_CODES = ["AT", "BE", "BG", "HR", "CY", "CZ", "DK", "EE", "FI", "FR", "DE", "GR", "HU", "IE", "IT", "LV", "LT", "LU", "MT", "NL", "PL", "PT", "RO", "SK", "SI", "ES", "SE",]
const INDIA_REGION_COUNTRY_CODES = ["IN", "BD", "BT", "CN", "MM", "NP", "PK", "LK", "MV"]

const LIVEKIT_URL_BY_COUNTRY = new Map([
  ...INDIA_REGION_COUNTRY_CODES.map(country => [country, LIVEKIT_URL_OPTIONS.IN] as const),
  ...EU_COUNTRY_CODES.map(country => [country, LIVEKIT_URL_OPTIONS.EU] as const),
])

export async function liveKit_dynamic_url_resolve_global(country?: string | null) {
  return LIVEKIT_URL_BY_COUNTRY.get(country ?? "") ?? LIVEKIT_URL_OPTIONS.DEFAULT
}

