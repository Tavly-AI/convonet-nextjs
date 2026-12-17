import type { CallRecordDatabaseData } from "@/app/api/livekit/sessionReport/types"
import { getCurrentUserId } from "@/lib/auth"
import { prisma } from "@/lib/prisma"
import { ChatHistoryTableClient } from "./_components/chat-history-table-client"

export default async function Page({ searchParams }: { searchParams: Promise<{ page?: string | string[] }> }) {
    const { page: pageParam } = await searchParams
    const userId = await getCurrentUserId()
    const user = userId
        ? await prisma.user.findUnique({ where: { id: userId }, select: { workspaceId: true } })
        : null
    const { chatRecords, pagination } = await getChatHistory(user?.workspaceId, pageParam)

    return <ChatHistoryTableClient chatRecords={chatRecords as CallRecordDatabaseData[]} pagination={pagination} />
}

// resolve pagination with params
async function getChatHistory(workspaceId: string | null | undefined, pageParam: string | string[] | undefined) {
    if (!workspaceId) return { chatRecords: [], pagination: { page: 1, pageCount: 1 } }

    const where = {
        workspaceId,
        channel: "chat",
        // Either timestamp can supply the date shown in history.
        OR: [{ egress_started_at: { not: null } }, { start_timestamp: { not: null } }],
        // Hide records with no recorded duration and keep zero-duration records.
        duration_ms: { not: null },
    }
    const total = await prisma.callRecord.count({ where })
    const pageSize = 10
    const requestedPage = typeof pageParam === "string" && /^\d+$/.test(pageParam) ? Number(pageParam) : 1
    const pageCount = Math.max(1, Math.ceil(total / pageSize))
    const page = Number.isSafeInteger(requestedPage) ? Math.min(Math.max(1, requestedPage), pageCount) : 1

    const chatRecords = await prisma.callRecord.findMany({
        where,
        orderBy: [{ start_timestamp: "desc" }, { id: "desc" }],
        skip: (page - 1) * pageSize,
        take: pageSize,
    })

    return { chatRecords, pagination: { page, pageCount } }
}
