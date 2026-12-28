"use server"

import { getCurrentWorkspaceId } from "@/app/agents/_lib/helper-actions"
import { Prisma } from "@/generated/prisma/client"
import { prisma } from "@/lib/prisma"
import { z } from "zod"

const workspaceVoiceSchema = z.object({
    provider: z.enum(["cartesia", "elevenlabs"]),
    voice_id: z.string().trim().min(1),
    name: z.string().trim().min(1),
    preview_url: z.string().nullable(),
})

export type WorkspaceVoice = z.infer<typeof workspaceVoiceSchema>

// get custom voice in the workspace
export async function getWorkspaceVoices() {
    const workspaceId = await getCurrentWorkspaceId()
    const workspace = await prisma.workspace.findUnique({
        where: { id: workspaceId },
        select: { customVoices: true },
    })

    return parseWorkspaceVoices(workspace?.customVoices)
}

// add custom voice
export async function addVoiceToWorkspace(input: WorkspaceVoice & { public_owner_id?: string }) {
    const workspaceId = await getCurrentWorkspaceId()
    const voice = workspaceVoiceSchema.parse(input)

    // ======================================================
    // ================== ADD MY VOICES =====================
    // ======================================================

    if (voice.provider === "elevenlabs") {
        const publicOwnerId = input.public_owner_id?.trim()
        if (!publicOwnerId) { return { error: "Search for this voice again to add it to ElevenLabs." } as const }

        const result = await addVoiceToElevenLabs_MyVoices({ publicOwnerId, voiceId: voice.voice_id, name: voice.name, })
        if ("error" in result) return { error: result.error } as const
        voice.voice_id = result.voiceId
    }

    // ======================================================
    // ================== ADD MY VOICES END =================
    // ======================================================

    const currentVoices = await getWorkspaceVoices()
    const nextVoices = [
        ...currentVoices.filter(
            (item) => item.provider !== voice.provider || item.voice_id !== voice.voice_id
        ),
        voice,
    ]

    await prisma.workspace.update({
        where: { id: workspaceId },
        data: { customVoices: nextVoices as Prisma.InputJsonValue },
    })

    return voice
}

// delete custom voice
export async function deleteVoiceFromWorkspace(input: Pick<WorkspaceVoice, "provider" | "voice_id">) {
    const workspaceId = await getCurrentWorkspaceId()
    const currentVoices = await getWorkspaceVoices()
    const nextVoices = currentVoices.filter(
        (item) => item.provider !== input.provider || item.voice_id !== input.voice_id
    )

    await prisma.workspace.update({
        where: { id: workspaceId },
        data: { customVoices: nextVoices as Prisma.InputJsonValue },
    })

    return nextVoices
}

// parse voice from workspace json column
function parseWorkspaceVoices(value: Prisma.JsonValue | null | undefined): WorkspaceVoice[] {
    if (!Array.isArray(value)) return []

    return value.filter((item): item is WorkspaceVoice => {
        const result = workspaceVoiceSchema.safeParse(item)
        return result.success
    })
}

async function addVoiceToElevenLabs_MyVoices(input: { publicOwnerId: string, voiceId: string, name: string }) {
    await getCurrentWorkspaceId()

    const apiKey = process.env.ELEVENLABS_API_KEY
    const fallback = "Could not add this voice to ElevenLabs My Voices."
    if (!apiKey) return { error: fallback } as const

    const { publicOwnerId, voiceId, name } = input
    try {
        const response = await fetch(
            // https://elevenlabs.io/docs/api-reference/voices/voice-library/share
            `https://api.elevenlabs.io/v1/voices/add/${encodeURIComponent(publicOwnerId)}/${encodeURIComponent(voiceId)}`,
            {
                method: "POST",
                headers: { "Content-Type": "application/json", "xi-api-key": apiKey },
                body: JSON.stringify({ new_name: name }),
            }
        )
        const payload = await response.json()
        if (!response.ok) {
            const detail = payload?.detail
            const message = typeof detail === "string" ? detail : detail?.message
            return { error: typeof message === "string" ? message.trim() || fallback : fallback } as const
        }

        const voice = z.object({ voice_id: z.string().min(1) }).parse(payload)
        return { voiceId: voice.voice_id } as const
    } catch {
        return { error: fallback } as const
    }
}
