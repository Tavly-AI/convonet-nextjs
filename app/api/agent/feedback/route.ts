import { NextResponse } from "next/server"
import { z } from "zod"

import { getCurrentUserId } from "@/lib/auth"
import { prisma } from "@/lib/prisma"

const feedbackSchema = z.object({
    agentId: z.string().trim().min(1),
    rating: z.int32().nonnegative(),
    comment: z.string().trim().max(5000).default(""),
})

export async function POST(request: Request) {
    const userId = await getCurrentUserId()
    if (!userId) { return NextResponse.json({ error: "Unauthorized" }, { status: 401 }) }

    const input = feedbackSchema.safeParse(await request.json().catch(() => null))
    if (!input.success) { return NextResponse.json({ error: "Invalid feedback" }, { status: 400 }) }

    try {
        const user = await prisma.user.findUnique({
            where: { id: userId },
            select: { workspaceId: true },
        })
        if (!user?.workspaceId) { return NextResponse.json({ error: "Workspace not found" }, { status: 403 }) }

        const agent = await prisma.agent.findFirst({
            where: { id: input.data.agentId, workspaceId: user.workspaceId },
            select: { id: true },
        })
        if (!agent) { return NextResponse.json({ error: "Agent not found" }, { status: 404 }) }

        const feedback = await prisma.feedback.create({
            data: input.data,
            select: { id: true },
        })
        return NextResponse.json(feedback, { status: 201 })
    } catch (error) {
        console.error("Failed to save feedback", error)
        return NextResponse.json({ error: "Failed to save feedback" }, { status: 500 })
    }
}
