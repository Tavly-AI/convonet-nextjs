"use client"

import type { CallRecordDatabaseData } from "@/app/api/livekit/sessionReport/types"
import { BookOpenIcon, HeadphonesIcon, PhoneIcon, WrenchIcon } from "lucide-react"
import { WebsiteCustomCopyButton } from "@/components/custom/website-custom-copy-button"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle } from "@/components/ui/sheet"
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs"
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover"
import { useState } from "react"
import { callHistoryGetCallStatus } from "./call-history-table-client"
import { format, fromUnixTime, isValid } from "date-fns"

export function CallHistorySidebar({ record, onOpenChange }: { record: CallRecordDatabaseData, onOpenChange: (open: boolean) => void }) {
    const egressStartedAtMs = Number(record.egress_started_at ?? 0)

    // derive some stuff for ui
    const startedAt = record.start_timestamp ? new Intl.DateTimeFormat("en-US", { month: "2-digit", day: "2-digit", year: "numeric", hour: "2-digit", minute: "2-digit", hour12: false }).format(new Date(Number(record.start_timestamp))) : "—"
    const callStatus = callHistoryGetCallStatus(record.call_status)

    // resolve scrubbed recordingUrl and transcript
    const recordingUrl = record.scrubbed_recording_url ?? record.recording_multi_channel_url ?? record.recording_url
    const transcript = record.scrubbed_post_session_transcript_with_tool_calls ?? record.transcript_with_tool_calls

    return (
        <Sheet open onOpenChange={onOpenChange}>
            <SheetContent className="w-full gap-0 overflow-y-auto p-0 sm:max-w-3xl min-w-2xl">
                <SheetHeader className="border-b p-6 pr-14">
                    <div className="flex flex-wrap items-center gap-3">
                        <SheetTitle className="flex items-center gap-2 text-2xl"><PhoneIcon className="size-5" />{startedAt} · {record.call_type?.replace("_", " ")}</SheetTitle>
                        <Badge variant={callStatus.variant}>{callStatus.label}</Badge>
                    </div>
                    <SheetDescription className="space-y-1">
                        <span className="flex items-center gap-1">
                            <span className="break-all">Agent: {record.agent_id ?? "—"}</span>
                            {record.agent_id && <WebsiteCustomCopyButton value={record.agent_id} label="Agent ID" />}
                        </span>
                        <span className="flex items-center gap-1">
                            <span className="break-all">Call ID: {record.call_id}</span>
                            <WebsiteCustomCopyButton value={record.call_id} label="Call ID" />
                        </span>
                    </SheetDescription>
                    <div className="flex flex-wrap items-center gap-x-6 gap-y-2 pt-2 mb-3 text-sm text-muted-foreground"><span>Duration: {Math.floor((record.duration_ms ?? 0) / 60000)}m {Math.floor(((record.duration_ms ?? 0) % 60000) / 1000)}s</span><span>Cost: $${record.call_cost?.combined_cost?.toFixed(2) ?? "—"}</span><span>LLM tokens: {record.llm_token_usage?.average ?? "—"}</span></div>
                    <PlayAudio key={`${record.call_id}-${recordingUrl}`} url={recordingUrl} />
                </SheetHeader>
                <section className="space-y-4 border-b p-6">
                    <h2 className="text-xl font-medium">Conversation analysis</h2>
                    <div className="grid gap-3 text-sm sm:grid-cols-1">
                        <div className="flex items-center justify-between"><span className="text-muted-foreground">Call successful</span><Badge variant={record.call_analysis?.call_successful ? "secondary" : "destructive"}>{record.call_analysis?.call_successful ? "Successful" : "Unsuccessful"}</Badge></div>
                        <div className="flex items-center justify-between"><span className="text-muted-foreground">Call status</span><span>{record.call_status}</span></div>
                        <div className="flex items-center justify-between"><span className="text-muted-foreground">User sentiment</span><span>{record.call_analysis?.user_sentiment}</span></div>
                        <div className="flex items-center justify-between"><span className="text-muted-foreground">E2E latency</span>{displayE2E_fullDetails(record.latency)}</div>
                        <div className="flex items-center justify-between"><span className="text-muted-foreground">End reason</span><span>{record.disconnection_reason?.replaceAll("_", " ")}</span></div>
                    </div>
                </section>
                <section className="space-y-3 border-b p-6"><h2 className="text-xl font-medium">Summary</h2><p className="max-w-4xl leading-7 text-muted-foreground">{record.call_analysis?.call_summary}</p></section>
                {record.call_analysis && Object.keys(record.call_analysis.custom_analysis_data).length > 0 && (
                    <section className="space-y-3 border-b p-6">
                        <h2 className="text-xl font-medium">Collected data</h2>
                        <dl className="grid gap-3 text-sm sm:grid-cols-2">
                            {Object.entries(record.call_analysis.custom_analysis_data).map(([name, value]) => (
                                <div key={name} className="space-y-1">
                                    <dt className="text-muted-foreground">{name.replaceAll("_", " ")}</dt>
                                    <dd>{value === null ? "—" : typeof value === "boolean" ? (value ? "Yes" : "No") : String(value)}</dd>
                                </div>
                            ))}
                        </dl>
                    </section>
                )}
                <Tabs defaultValue="transcript" className="gap-0">
                    <TabsList variant="line" className="h-14 w-full justify-start gap-5 border-b px-6"><TabsTrigger value="transcript">Transcription</TabsTrigger><TabsTrigger value="data">Data</TabsTrigger></TabsList>
                    <TabsContent value="transcript" className="space-y-4 p-6">
                        <TranscriptView timeline={transcript} latency={record.latency} url={recordingUrl} egressStartedAtMs={egressStartedAtMs} />
                    </TabsContent>
                    <TabsContent value="data" className="space-y-4 p-6"><div className="grid gap-4 sm:grid-cols-2"><div><p className="mb-1 text-muted-foreground">Dynamic variables</p><pre className="overflow-x-auto rounded-lg bg-muted p-3 text-xs">{JSON.stringify(record.retell_llm_dynamic_variables, null, 2)}</pre></div><div><p className="mb-1 text-muted-foreground">Collected variables</p><pre className="overflow-x-auto rounded-lg bg-muted p-3 text-xs">{JSON.stringify(record.collected_dynamic_variables, null, 2)}</pre></div></div></TabsContent>
                </Tabs>
            </SheetContent>
        </Sheet>
    )
}


export function PlayAudio({ url }: { url?: string | null }) {
    const [audioUrl, setAudioUrl] = useState<string>()

    async function play() {
        if (!url) return

        const res = await fetch(`/api/aws/presigned-s3?url=${encodeURIComponent(url)}`)

        const data = await res.json()
        setAudioUrl(data.url)
    }

    if (audioUrl) return <audio src={audioUrl} controls autoPlay />

    return (
        <Button variant="outline" className="mt-5 w-80" onClick={play} disabled={!url}>
            <HeadphonesIcon />
            Listen to recording
        </Button>
    )
}

function TranscriptView({ timeline, latency, url, egressStartedAtMs }: { latency: CallRecordDatabaseData["latency"], timeline: CallRecordDatabaseData["transcript_with_tool_calls"], url?: string | null, egressStartedAtMs: number }) {
    if (!timeline?.length) return <p className="text-sm text-muted-foreground">No transcript available.</p>

    return (
        <div className="space-y-4">
            {timeline.map((message, index) => message.type !== "message" ? (
                <TranscriptMessageButTool key={`${message.type}-${message.call_id}-${index}`} event={message} />
            ) : (
                <TranscriptMessageOnlySimple
                    key={index}
                    message={message}
                    per_message_ttfb_ttft_latency={resolve_ttfb_ttft_latency_per_message(latency, index, timeline)}
                    egressStartedAtMs={egressStartedAtMs}
                    onPlay={() => playThatAudio(url, message.start_timestamp, message.end_timestamp, egressStartedAtMs)}
                />
            ))}
        </div>
    )
}

// MISC CODE

async function playThatAudio(url: string | null | undefined, start: number, end: number, egressStartedAtMs: number) {
    if (!url || !Number.isFinite(start) || !Number.isFinite(end) || start < 0 || end < 0) return
    if (!Number.isFinite(egressStartedAtMs) || egressStartedAtMs <= 0) return

    const startSeconds = Math.max(0, (start - egressStartedAtMs) / 1000)
    const endSeconds = (end - egressStartedAtMs) / 1000
    if (endSeconds <= startSeconds) return

    const res = await fetch(`/api/aws/presigned-s3?url=${encodeURIComponent(url)}`)
    if (!res.ok) return

    const { url: signedUrl } = await res.json()
    const audio = new Audio(signedUrl)

    audio.onloadedmetadata = () => {
        if (startSeconds >= audio.duration) return
        audio.currentTime = startSeconds
        void audio.play().catch(console.error)
    }
    audio.ontimeupdate = () => { if (audio.currentTime >= endSeconds) audio.pause() }
}

// transscript-messages with tool-call
// connected with calculateKBCost() in app/dashboard/billing/_actions/billing-initialize-post-service-pipeline.ts
export function TranscriptMessageButTool({ event }: { event: Exclude<NonNullable<CallRecordDatabaseData["transcript_with_tool_calls"]>[number], { type: "message" }> }) {
    const isResult = event.type === "function_call_output"
    const isKnowledgeBase = event.name === "search_knowledge_base"
    const raw = isResult ? event.output : event.arguments
    let formatted = raw
    let resultReportsError = false
    try {
        const parsed: unknown = JSON.parse(raw)
        formatted = JSON.stringify(parsed, null, 2)
        resultReportsError = !!parsed && typeof parsed === "object" && "status" in parsed && parsed.status === "error"
    } catch {
        // Tool output can be plain text rather than JSON.
    }
    const isError = isResult && (event.is_error || resultReportsError)
    const Icon = isKnowledgeBase ? BookOpenIcon : WrenchIcon

    return (
        <details className="group rounded-lg border border-dashed bg-muted/30">
            <summary className="cursor-pointer p-4 text-sm marker:text-muted-foreground">
                <span className="ml-1 inline-flex max-w-full flex-wrap items-center gap-2 align-middle">
                    <Icon className="size-4 shrink-0 text-muted-foreground" />
                    <span className="font-medium">{isKnowledgeBase ? "Knowledge base search" : event.name}</span>
                    <Badge variant={isError ? "destructive" : "outline"}>{isResult ? (isError ? "Error" : "Result") : "Called"}</Badge>
                </span>
            </summary>
            <div className="space-y-3 border-t p-4 text-sm">
                <div className="break-all text-xs text-muted-foreground">{event.name} · {event.call_id}</div>
                <div className="font-medium">{isResult ? "Output" : "Arguments"}</div>
                <pre className="max-h-80 overflow-auto whitespace-pre-wrap break-words rounded-md bg-muted p-3 text-xs">{formatted || "(empty)"}</pre>
            </div>
        </details>
    )
}

// transscript-messages without tool-call
function TranscriptMessageOnlySimple({ message, per_message_ttfb_ttft_latency, egressStartedAtMs, onPlay }: { per_message_ttfb_ttft_latency: string, message: NonNullable<CallRecordDatabaseData["transcript_object"]>[number], egressStartedAtMs: number, onPlay: () => void }) {
    const per_message_start_timestamp = resolve_per_message_start_timestamp(egressStartedAtMs, message.start_timestamp)

    return (
        <div
            onClick={onPlay}
            className="cursor-pointer rounded-lg bg-muted p-4 leading-6"
        >
            <div className="mb-1 flex items-center justify-between gap-2 text-xs font-medium text-muted-foreground">
                <span>{message.role}</span>
                {per_message_start_timestamp && <span className="tabular-nums">{per_message_start_timestamp}</span>}
            </div>
            <div className="whitespace-pre-wrap break-words">
                {message.content}
            </div>
            {per_message_ttfb_ttft_latency && <div className="mt-2 text-xs tabular-nums text-muted-foreground">{per_message_ttfb_ttft_latency}</div>}
        </div>
    )
}

export function displayE2E_fullDetails(latency: CallRecordDatabaseData["latency"]) {

    function median(values?: number[]) {
        if (!values?.length) return undefined
        const sorted = [...values].sort((a, b) => a - b)
        const middle = Math.floor(sorted.length / 2)
        return sorted.length % 2 ? sorted[middle] : (sorted[middle - 1] + sorted[middle]) / 2
    }

    const sections = [
        ["e2e", "End to end latency"],
        ["asr", "Transcription latency"],
        ["llm", "LLM latency"],
        ["tts", "TTS latency"],
        ["s2s", "Speech to speech latency"],
        ["knowledge_base", "Knowledge base latency"],
        ["llm_websocket_network_rtt", "LLM WebSocket network RTT"],
    ] as const
    const availableSections = sections.filter(([key]) => (latency?.[key]?.num ?? 0) > 0)

    if (!latency || !availableSections.length) return <Button variant="outline" size="sm" disabled>Check latency details</Button>

    return (
        <Popover>
            <PopoverTrigger render={<Button variant="outline" size="sm" />}>
                Check latency details
            </PopoverTrigger>
            <PopoverContent side="top" align="end" aria-label="Latency details" className="block max-h-[var(--available-height)] w-56 overflow-y-auto p-3">
                <div className="divide-y">
                    {availableSections.map(([key, label]) => (
                        <div key={key} className="py-3 first:pt-0 last:pb-0">
                            <p className="mb-1 font-medium">{label}</p>
                            <dl className="space-y-1 text-muted-foreground">
                                {([
                                    ["P90", latency[key].p90],
                                    ["Median", median(latency[key].values)],
                                    ["Min", latency[key].min],
                                ] as const).map(([stat, value]) => (
                                    <div key={stat} className="flex justify-between gap-4">
                                        <dt>- {stat}</dt>
                                        <dd className="tabular-nums">{value ?? "—"} ms</dd>
                                    </div>
                                ))}
                            </dl>
                        </div>
                    ))}
                </div>
            </PopoverContent>
        </Popover>
    )
}

function resolve_ttfb_ttft_latency_per_message(latency: CallRecordDatabaseData["latency"], messageIndex: number, timeline: NonNullable<CallRecordDatabaseData["transcript_with_tool_calls"]>) {
    const message = timeline[messageIndex]
    if (!latency || message?.type !== "message" || message.role !== "assistant") return ""

    const assistantMessages = timeline.filter(item => item.type === "message" && item.role === "assistant")
    const assistantIndex = assistantMessages.indexOf(message)

    return ([
        ["TTFT", latency?.llm?.values],
        ["TTFB", latency?.tts?.values],
        ["Latency", latency?.e2e?.values],
    ] as const).flatMap(([label, values]) => {
        const value = values?.length === assistantMessages.length ? values[assistantIndex] : undefined
        return value == null ? [] : [`${label}: ${(value / 1000).toFixed(2)}s`]
    }).join(" · ")
}

function resolve_per_message_start_timestamp(egressStartedAtMs: number, startTimestamp: number) {
    const start = fromUnixTime(startTimestamp / 1000)
    if (startTimestamp <= 0 || !isValid(start)) return ""
    if (!Number.isFinite(egressStartedAtMs) || egressStartedAtMs <= 0) return format(start, "HH:mm:ss")

    const elapsed = Math.max(0, Math.round((startTimestamp - egressStartedAtMs) / 10))
    return `${String(Math.floor(elapsed / 6000)).padStart(2, "0")}:${(elapsed % 6000 / 100).toFixed(2).padStart(5, "0")}`
}