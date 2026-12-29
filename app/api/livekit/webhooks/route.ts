import { DisconnectReason, EgressStatus, ParticipantInfo_Kind } from "@livekit/protocol"
import { NextResponse } from "next/server"
import { type WebhookEvent, WebhookReceiver } from "livekit-server-sdk"

import type { CallRecordDatabaseData } from "@/app/api/livekit/sessionReport/types"
import { prisma } from "@/lib/prisma"

export const runtime = "nodejs"

export async function POST(request: Request) {
    const apiKey = process.env.LIVEKIT_API_KEY
    const apiSecret = process.env.LIVEKIT_API_SECRET

    if (!apiKey || !apiSecret) {
        return NextResponse.json({ error: "LiveKit is not configured" }, { status: 500 })
    }

    try {
        const event = await new WebhookReceiver(apiKey, apiSecret).receive(await request.text(), request.headers.get("authorization") ?? undefined)

        // ======================================================================
        // ==================== UPDATE DB EGRESS START AT =======================
        // ======================================================================

        if (await handle_CallRecord_update_db_egress_startedAt_action(event)) { return NextResponse.json({ received: true }) }

        // ======================================================================
        // ================== UPDATE DB STATUS AND REASONS ======================
        // ======================================================================

        const callStatus = deriveCallStatus(event)
        const disconnectReason = deriveDisconnectReason(event)

        if ((callStatus || disconnectReason) && event.room?.name) {
            const update = await prisma.callRecord.updateMany({
                where: {
                    call_id: event.room.name,
                    call_status: { in: ["registered", "ongoing"] },
                },
                data: {
                    ...(callStatus && { call_status: callStatus }),
                    ...(disconnectReason && { disconnection_reason: disconnectReason }),
                },
            })

            // marks callstatus as "ongoing" for inbound/outbound phone-calls
            // this is equivaltent to callstatus "registered" while create-web-token for webrtc
            if (update.count === 0 && event.participant) {
                const trunkPhoneNumber = event.participant.attributes["sip.trunkPhoneNumber"]
                const phoneNumber = trunkPhoneNumber ? await prisma.phoneNumber.findUnique({ where: { phoneNumber: trunkPhoneNumber }, select: { workspaceId: true } }) : null

                if (phoneNumber) {
                    await prisma.callRecord.upsert({
                        where: { call_id: event.room.name },
                        create: {
                            workspaceId: phoneNumber.workspaceId,
                            call_id: event.room.name,
                            call_status: callStatus ?? "ongoing",
                            disconnection_reason: disconnectReason,
                        },
                        update: {},
                    })
                }
            }
        }


        // ======================================================================
        // ==================== UPDATE DB CALL DURATIONS ========================
        // ======================================================================

        await livekit_webhook_get_participant_left_to_calculate_duration(event)
        return NextResponse.json({ received: true })
    } catch (error) {
        console.warn("LiveKit webhook failed", error instanceof Error ? error.message : error)
        return NextResponse.json({ error: "Invalid LiveKit webhook" }, { status: 401 })
    }
}

async function livekit_webhook_get_participant_left_to_calculate_duration(event: WebhookEvent) {
    const { participant, room } = event
    if (event.event !== "participant_left" || !room?.name || !participant) return

    if (!check_for_real_first_human_participant(participant)) return

    const joinedAtMs = participant.joinedAtMs || participant.joinedAt * BigInt(1000)
    const durationMs = event.createdAt * BigInt(1000) - joinedAtMs
    if (joinedAtMs <= BigInt(0) || durationMs < BigInt(0) || durationMs > BigInt(2_147_483_647)) return

    await prisma.callRecord.updateMany({
        where: { call_id: room.name },
        data: { duration_ms: Number(durationMs) },
    })
}

function deriveCallStatus(event: WebhookEvent): NonNullable<CallRecordDatabaseData["call_status"]> | null {

    if (event.event.startsWith("participant_") && event.participant && !check_for_real_first_human_participant(event.participant)) return null

    // https://docs.livekit.io/intro/basics/rooms-participants-tracks/webhooks-events/#webhook-events
    if (event.event === "room_started") return "ongoing"
    if (event.event === "participant_joined" && event.participant?.kind === ParticipantInfo_Kind.SIP) return "ongoing"
    if (event.event === "participant_connection_aborted") return "error"

    // note: make sure we make call_status as ended asap
    // helps in live-monitoring current-list-syncing
    if (event.event === "room_finished" || (event.event === "participant_left" && event.participant?.identity.startsWith("user-") && event.participant?.disconnectReason === DisconnectReason.CLIENT_INITIATED)) return "ended"

    if (event.event !== "participant_left" || event.participant?.kind !== ParticipantInfo_Kind.SIP) return null

    if ([DisconnectReason.USER_UNAVAILABLE, DisconnectReason.USER_REJECTED].includes(event.participant.disconnectReason)) { return "not_connected" }

    return event.participant.disconnectReason === DisconnectReason.SIP_TRUNK_FAILURE ? "error" : null
}

// https://github.com/livekit/node-sdks/blob/7af545433d9b923eb496da4274f65e122d44ef40/packages/livekit-rtc/src/participant.ts#L131
function deriveDisconnectReason(event: WebhookEvent): NonNullable<CallRecordDatabaseData["disconnection_reason"]> | null {
    if (event.event !== "participant_left" || !event.participant || !check_for_real_first_human_participant(event.participant)) return null

    switch (event.participant.disconnectReason) {
        // case DisconnectReason.CLIENT_INITIATED:
        //     return event.participant.kind === ParticipantInfo_Kind.AGENT ? "agent_hangup" : "user_hangup"
        case DisconnectReason.USER_UNAVAILABLE:
            return "dial_no_answer"
        case DisconnectReason.USER_REJECTED:
            return "dial_busy"
        case DisconnectReason.SIP_TRUNK_FAILURE:
            return "telephony_provider_unavailable"
        case DisconnectReason.JOIN_FAILURE:
            return "error_user_not_joined"
        case DisconnectReason.CONNECTION_TIMEOUT:
            return "registered_call_timeout"
        case DisconnectReason.MEDIA_FAILURE:
            return "error_no_audio_received"
        // case DisconnectReason.AGENT_ERROR:
        //     return "error_retell"
        // case DisconnectReason.PARTICIPANT_REMOVED:
        // case DisconnectReason.ROOM_DELETED:
        //     return "manual_stopped"
        // case DisconnectReason.ROOM_CLOSED:
        //     return event.participant.kind === ParticipantInfo_Kind.AGENT ? null : "user_hangup"
        case DisconnectReason.MIGRATION:
            return null
        default:
            return null
    }
}


async function handle_CallRecord_update_db_egress_startedAt_action(event: WebhookEvent,): Promise<boolean> {
    const { egressInfo } = event

    if (event.event !== "egress_updated" || egressInfo?.status !== EgressStatus.EGRESS_ACTIVE) { return false }

    const { egressId, roomName, updatedAt } = egressInfo
    const activeAtMs = updatedAt > BigInt(0) ? updatedAt / BigInt(1_000_000) : null

    if (roomName && activeAtMs !== null) {
        await prisma.callRecord.updateMany({
            where: { call_id: roomName, egress_started_at: null },
            data: { egress_started_at: activeAtMs },
        })
    }

    console.info("LiveKit egress active update", { egressId, roomName, activeAtMs: activeAtMs === null ? null : Number(activeAtMs), })

    return true
}

function check_for_real_first_human_participant(participant: NonNullable<WebhookEvent["participant"]>): boolean {
    const { identity, kind, attributes } = participant
    return kind === ParticipantInfo_Kind.SIP ? identity.startsWith("outbound-") || Boolean(attributes["sip.ruleID"]) : identity.startsWith("user-")
}