import "server-only"

import { GetObjectCommand, PutObjectCommand, S3Client } from "@aws-sdk/client-s3"
import { getSignedUrl } from "@aws-sdk/s3-request-presigner"
import { z } from "zod"
import { prisma } from "@/lib/prisma"
import type { AgentSessionAgent } from "@/app/agents/_lib/session-storage/agent-session"
import type { CallRecordDatabaseData } from "./types"

type KnowledgeBaseRetrievedContentsEntry = {
    response_id: 1
    retrieval_mode: "tool_call"
    kb_ids: string[]
    language: AgentSessionAgent["config"]["language"]
    kb_config: NonNullable<AgentSessionAgent["llmConfig"]["kb_config"]> | Record<string, never>
    contexts: string[]
    context_sources: {
        knowledge_base_id: string
        knowledge_base_name: string
        source_id: string
        source_type: string
        source_title: string
    }[]
}

const searchOutputSchema = z.object({
    results: z.array(z.object({
        text: z.string(),
        source: z.string(),
    })),
})

export async function derive_knowledge_base_retrieved_contents_url({ workspaceId, callId, transcript, config, llmConfig, }: { workspaceId: string, callId: string, transcript: CallRecordDatabaseData["transcript_with_tool_calls"], config: AgentSessionAgent["config"], llmConfig: AgentSessionAgent["llmConfig"], }): Promise<string | null> {

    if (config.data_storage_setting !== "everything" || !transcript?.length) { return null }

    const kbIds = llmConfig.knowledge_base_ids ?? []
    const searches = transcript.flatMap(item => {
        if (item.type !== "function_call_output" || item.name !== "search_knowledge_base" || item.is_error) { return [] }

        try {
            const parsed = searchOutputSchema.safeParse(JSON.parse(item.output))
            return parsed.success ? [parsed.data.results] : []
        } catch {
            return []
        }
    })

    if (!searches.length) return null

    const bucket = process.env.KNOWLEDGE_BASE_RETRIEVED_CONTENTS_S3_BUCKET
    const region = process.env.AWS_REGION
    if (!bucket || !region) return null

    try {
        const sourceUrls = [...new Set(searches.flatMap(results => results.map(result => result.source)))]
        const sources = await prisma.knowledgeBaseSource.findMany({
            where: {
                fileUrl: { in: sourceUrls },
                knowledgeBaseId: { in: kbIds },
                knowledgeBase: { workspaceId },
            },
            select: {
                id: true,
                type: true,
                filename: true,
                fileUrl: true,
                knowledgeBase: { select: { id: true, name: true } },
            },
        })
        const sourcesByUrl = new Map(sources.map(source => [source.fileUrl, source]))

        const entries = searches.map<KnowledgeBaseRetrievedContentsEntry>(results => {

            const matched = results.flatMap(result => {
                const source = sourcesByUrl.get(result.source)
                return source ? [{ text: result.text, source }] : []
            })

            return {
                response_id: 1,
                retrieval_mode: "tool_call",
                kb_ids: kbIds,
                language: config.language,
                kb_config: llmConfig.kb_config ?? {},
                contexts: matched.map(({ text }) => text),
                context_sources: matched.map(({ source }) => ({
                    knowledge_base_id: source.knowledgeBase.id,
                    knowledge_base_name: source.knowledgeBase.name,
                    source_id: source.id,
                    source_type: source.type,
                    source_title: source.filename,
                })),
            }
        })

        const key = `${encodeURIComponent(workspaceId)}-${encodeURIComponent(callId)}-knowledge_base_retrieved_contents.json`

        const s3 = new S3Client({ region })

        await s3.send(new PutObjectCommand({ Bucket: bucket, Key: key, Body: JSON.stringify(entries, null, 2), ContentType: "application/json", }))

        return await getSignedUrl(s3, new GetObjectCommand({ Bucket: bucket, Key: key }), { expiresIn: 3600 })

    } catch (error) {
        console.warn("Failed to export knowledge-base retrievals", { callId, error })
        return null
    }
}