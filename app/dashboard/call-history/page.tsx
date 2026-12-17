import type { CallRecordDatabaseData } from "@/app/api/livekit/sessionReport/types"
import { getCurrentUserId } from "@/lib/auth"
import { prisma } from "@/lib/prisma"
import { CallHistoryTableClient } from "./_components/call-history-table-client"

export default async function Page({ searchParams, }: { searchParams: Promise<{ batchCallId?: string | string[], page?: string | string[] }> }) {

    // resolve batch_calls
    const { batchCallId: batchCallIdParam, page: pageParam } = await searchParams
    const batchCallId = Array.isArray(batchCallIdParam) ? batchCallIdParam[0] : batchCallIdParam

    // resolve normal_calls
    const userId = await getCurrentUserId()
    const user = userId
        ? await prisma.user.findUnique({ where: { id: userId }, select: { workspaceId: true } })
        : null
    const { callRecords, pagination } = await getCallHistory(user?.workspaceId, pageParam, batchCallId)

    return <CallHistoryTableClient callRecords={callRecords as CallRecordDatabaseData[]} pagination={pagination} />
}

// resolve pagination with params
async function getCallHistory(workspaceId: string | null | undefined, pageParam: string | string[] | undefined, batchCallId?: string) {
    if (!workspaceId) return { callRecords: [], pagination: { page: 1, pageCount: 1 } }

    const where = {
        workspaceId,
        channel: "voice",
        // egress_started_at could be null OR start_timestamp could be null
        OR: [{ egress_started_at: { not: null } }, { start_timestamp: { not: null } }],
        // duration_ms also could be null for node=test
        duration_ms: { not: null },
        // we also resolve batchCallId in url_param
        ...(batchCallId ? { batchCallId } : {}),
    }
    const pageSize = 10
    const requestedPage = typeof pageParam === "string" && /^\d+$/.test(pageParam) ? Number(pageParam) : 1
    const total = await prisma.callRecord.count({ where })
    const pageCount = Math.max(1, Math.ceil(total / pageSize))
    const page = Number.isSafeInteger(requestedPage) ? Math.min(Math.max(1, requestedPage), pageCount) : 1
    const callRecords = await prisma.callRecord.findMany({
        where,
        orderBy: [{ start_timestamp: "desc" }, { id: "desc" }],
        skip: (page - 1) * pageSize,
        take: pageSize,
    })

    return { callRecords, pagination: { page, pageCount } }
}
