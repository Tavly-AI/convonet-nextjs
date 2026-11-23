"use client"

import { ArrowRight, ChartNoAxesColumn, ChevronDown, LoaderCircle, MessageSquareText } from "lucide-react"
import { useEffect, useState } from "react"

import { TranscriptMessageButTool } from "@/app/dashboard/call-history/_components/call-history-sidebar"
import { WebsiteCustomCopyButton } from "@/components/custom/website-custom-copy-button"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle } from "@/components/ui/sheet"
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table"

import { simulations_agent_livekit_getRunSummary } from "../_lib/simulations-agent-livekit-actions"

type RunSummaryResult = Awaited<ReturnType<typeof simulations_agent_livekit_getRunSummary>>
type ReadyRun = Extract<RunSummaryResult, { status: "ready" }>
type RunSummary = ReadyRun["summary"]

type RunJob = ReadyRun["jobs"][number]
type ResultFilter = "All" | "Passed" | "Failed"

export function SimulationsAgentRunResults({ name, savedSimulationId, simulationId, caseCount }: { name: string; savedSimulationId: string; simulationId: string; caseCount: number }) {
    const [filter, setFilter] = useState<ResultFilter>("All")
    const [detail, setDetail] = useState<"summary" | RunJob>()
    const [result, setResult] = useState<RunSummaryResult>()
    const [attempt, setAttempt] = useState(0)

    useEffect(() => {
        let active = true
        let timer: ReturnType<typeof setTimeout>
        async function load() {
            try {
                const summary = await simulations_agent_livekit_getRunSummary(savedSimulationId, simulationId)
                if (!active) return
                setResult(summary)
                if (summary.status === "pending") timer = setTimeout(load, 5000)
            } catch {
                if (active) setResult({ status: "error", message: "Could not load the run summary." })
            }
        }
        void load()
        return () => {
            active = false
            clearTimeout(timer)
        }
    }, [savedSimulationId, simulationId, attempt])

    if (result?.status !== "ready") {
        return <RunStatus result={result} onRetry={() => {
            setResult(undefined)
            setAttempt(value => value + 1)
        }} />
    }

    const { summary, metrics, jobs } = result
    const total = Math.max(caseCount, jobs.length, (summary.passed ?? 0) + (summary.failed ?? 0))
    const counts = { All: total, Passed: summary.passed ?? 0, Failed: summary.failed ?? 0 }
    const rows = filter === "All" ? jobs : jobs.filter(job => job.verdict === filter)
    const selectedJob = detail === "summary" ? undefined : detail

    return (
        <section aria-label="Run results" className="min-w-0 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
                <h2 className="font-semibold wrap-anywhere">{name}</h2>
                <Button className="cursor-pointer" aria-haspopup="dialog" onClick={() => setDetail("summary")}>
                    <ChartNoAxesColumn aria-hidden />
                    View run evaluation{metrics.overallScore === undefined ? "" : ` · ${formatScore(metrics.overallScore)}`}
                    <ArrowRight aria-hidden />
                </Button>
            </div>
            <div className="grid grid-cols-3 gap-2" role="group" aria-label="Filter test results">
                {(["All", "Passed", "Failed"] as const).map(label => (
                    <button key={label} type="button" aria-pressed={filter === label} onClick={() => setFilter(label)}
                        className="rounded-lg border px-3 py-2 text-left transition-colors hover:bg-muted focus-visible:outline-ring aria-pressed:border-primary aria-pressed:bg-muted">
                        <span className="block text-xs text-muted-foreground">{label}</span>
                        <span className="text-lg font-semibold tabular-nums">{counts[label]}</span>
                    </button>
                ))}
            </div>
            <div className="overflow-hidden rounded-xl border">
                <Table>
                    <TableHeader className="bg-muted/50">
                        <TableRow>
                            <TableHead>Test case</TableHead>
                            <TableHead>Test call ID</TableHead>
                            <TableHead>Finished</TableHead>
                            <TableHead>Result</TableHead>
                            <TableHead className="text-center">Transcript</TableHead>
                        </TableRow>
                    </TableHeader>
                    <TableBody>
                        {rows.map(job => (
                            <TableRow key={job.id}>
                                <TableCell className="max-w-56 whitespace-normal font-medium wrap-anywhere">{job.label}</TableCell>
                                <TableCell><Button variant="link" className="px-0 font-mono text-xs" aria-label={`Open test call ${job.id}`} onClick={() => setDetail(job)}>{job.id}</Button></TableCell>
                                <TableCell className="text-muted-foreground">{formatTime(job.endedAt)}</TableCell>
                                <TableCell><JobVerdict job={job} /></TableCell>
                                <TableCell className="text-center">
                                    <Button size="sm" variant="outline" className="cursor-pointer" aria-haspopup="dialog"
                                        aria-label={`View transcript for ${job.label}, test call ${job.id}`} onClick={() => setDetail(job)}>
                                        <MessageSquareText aria-hidden />
                                        Transcript
                                    </Button>
                                </TableCell>
                            </TableRow>
                        ))}
                        {!rows.length && <TableRow><TableCell colSpan={5} className="py-6 text-center text-muted-foreground">
                            {filter === "All" ? "No test call details available." : "No test calls with this result."}
                        </TableCell></TableRow>}
                    </TableBody>
                </Table>
            </div>

            {detail && (
                <Sheet open onOpenChange={open => { if (!open) setDetail(undefined) }}>
                    <SheetContent className="gap-0 overflow-hidden p-0 data-[side=right]:w-full data-[side=right]:sm:max-w-2xl">
                        <SheetHeader className="shrink-0 gap-2 border-b bg-muted/20 px-4 py-5 pr-14 sm:px-6 sm:pr-14">
                            <SheetTitle className="text-xl font-semibold wrap-anywhere">{selectedJob?.label ?? name}</SheetTitle>
                            <SheetDescription render={<div className="flex min-w-0 items-center gap-2" />}>
                                <span className="shrink-0">{selectedJob ? "Test call ID" : "Run ID"}</span>
                                <span className="truncate font-mono text-xs">{selectedJob?.id ?? simulationId}</span>
                                <WebsiteCustomCopyButton value={selectedJob?.id ?? simulationId} label={selectedJob ? "Test call ID" : "Run ID"} />
                            </SheetDescription>
                            {selectedJob && <JobVerdict job={selectedJob} />}
                        </SheetHeader>
                        <div className="min-h-0 flex-1 overflow-y-auto">
                            {selectedJob ? (
                                <>
                                    {selectedJob.error && <p className="px-4 pt-4 wrap-anywhere text-destructive sm:px-6">{selectedJob.error}</p>}
                                    <RunTranscript chat={Object.hasOwn(summary.chatHistory ?? {}, selectedJob.id) ? summary.chatHistory?.[selectedJob.id] : undefined} />
                                </>
                            ) : <RunEvaluation summary={summary} metrics={metrics} />}
                        </div>
                    </SheetContent>
                </Sheet>
            )}
        </section>
    )
}

function formatTime(value?: string) {
    const time = Date.parse(value ?? "")
    return Number.isFinite(time) ? new Date(time).toLocaleString(undefined, { dateStyle: "medium", timeStyle: "short" }) : "—"
}

function JobVerdict({ job }: { job: RunJob }) {
    return <Badge variant={job.verdict === "Failed" ? "destructive" : "outline"}
        className={job.verdict === "Passed" ? "border-emerald-500/30 bg-emerald-500/10 text-emerald-700 dark:text-emerald-400" : undefined}>
        {job.verdict ?? (job.error ? "Error" : "Ungraded")}
    </Badge>
}

const percent = new Intl.NumberFormat("en", { style: "percent", maximumFractionDigits: 2 })

function formatScore(score?: number) {
    return score === undefined ? "Unavailable" : percent.format(score)
}

function feedbackText(text?: string) {
    return text?.replace(/<\/?ref\b[^>]*>/g, "")
}

function RunEvaluation({ summary, metrics }: Pick<ReadyRun, "summary" | "metrics">) {
    return (
        <section aria-label="Evaluation" className="space-y-6 p-4 sm:p-6">
            <div className="overflow-hidden rounded-xl border bg-card">
                <div className="flex flex-wrap items-center justify-between gap-3 bg-muted/40 px-4 py-5 sm:px-5">
                    <div>
                        <h2 className="text-sm font-medium text-muted-foreground">Overall score</h2>
                        <p className="mt-1 text-3xl font-semibold tabular-nums tracking-tight">{formatScore(metrics.overallScore)}</p>
                    </div>
                    <div className="flex flex-wrap gap-2">
                        <Badge variant="secondary">{summary.passed ?? 0} passed</Badge>
                        <Badge variant={summary.failed ? "destructive" : "outline"}>{summary.failed ?? 0} failed</Badge>
                    </div>
                </div>
                <dl className="grid grid-cols-2 divide-x border-t">
                    <div className="min-w-0 p-4 sm:px-5">
                        <dt className="text-xs text-muted-foreground">Conciseness</dt>
                        <dd className="mt-1 text-base font-semibold tabular-nums">{formatScore(metrics.conciseness)}</dd>
                    </div>
                    <div className="min-w-0 p-4 sm:px-5">
                        <dt className="text-xs text-muted-foreground">Conversation progression</dt>
                        <dd className="mt-1 text-base font-semibold tabular-nums">{formatScore(metrics.conversationProgression)}</dd>
                    </div>
                </dl>
            </div>
            {(summary.goingWell || summary.toImprove) && (
                <div className="grid gap-3 sm:grid-cols-2">
                    {[
                        ["What went well", summary.goingWell],
                        ["What to improve", summary.toImprove],
                    ].map(([label, feedback]) => feedback && (
                        <div key={label} className="min-w-0 space-y-2 rounded-xl border p-4">
                            <h3 className="font-medium">{label}</h3>
                            <p className="whitespace-pre-line wrap-anywhere leading-relaxed text-muted-foreground">{feedbackText(feedback)}</p>
                        </div>
                    ))}
                </div>
            )}
            {!!summary.issues?.length && (
                <section className="space-y-2">
                    <h3 className="flex items-center gap-2 font-medium">Issues <Badge variant="secondary">{summary.issues.length}</Badge></h3>
                    <div className="divide-y rounded-xl border">
                        {summary.issues.map((issue, index) => (
                            <details key={index} className="group">
                                <summary className="flex cursor-pointer list-none items-center justify-between gap-3 px-4 py-3 font-medium wrap-anywhere [&::-webkit-details-marker]:hidden">
                                    {issue.label || `Issue ${index + 1}`}
                                    <ChevronDown aria-hidden className="size-4 shrink-0 text-muted-foreground group-open:rotate-180" />
                                </summary>
                                <div className="space-y-2 px-4 pb-4 wrap-anywhere text-muted-foreground">
                                    {issue.description && <p>{feedbackText(issue.description)}</p>}
                                    {issue.suggestion && <p>{feedbackText(issue.suggestion)}</p>}
                                </div>
                            </details>
                        ))}
                    </div>
                </section>
            )}
        </section>
    )
}

function RunTranscript({ chat }: { chat?: NonNullable<RunSummary["chatHistory"]>[string] }) {
    return (
        <section aria-label="Transcript" className="space-y-4 p-4 sm:p-6">
            <h3 className="font-medium">Transcript</h3>
            {!chat?.items?.length && <p className="rounded-xl border border-dashed p-5 text-muted-foreground">No transcript available.</p>}
            <div className="space-y-3">
                {chat?.items?.map(({ message, functionCall, functionCallOutput }, index) => {
                    if (functionCall) return (
                        <TranscriptMessageButTool key={index} event={{
                            type: "function_call",
                            name: functionCall.name || "Tool",
                            call_id: functionCall.callId ?? "",
                            arguments: functionCall.arguments ?? "",
                            start_timestamp: Date.parse(functionCall.createdAt ?? "") || 0,
                        }} />
                    )
                    if (functionCallOutput) return (
                        <TranscriptMessageButTool key={index} event={{
                            type: "function_call_output",
                            name: functionCallOutput.name || "Tool",
                            call_id: functionCallOutput.callId ?? "",
                            output: functionCallOutput.output ?? "",
                            is_error: functionCallOutput.isError ?? false,
                            start_timestamp: Date.parse(functionCallOutput.createdAt ?? "") || 0,
                        }} />
                    )
                    const messageText = message?.content?.map(item => item.text).filter(Boolean).join("\n")
                    if (!messageText) return null
                    const isCaller = message?.role === "USER"
                    return (
                        <div key={index} className={`w-fit max-w-[90%] rounded-lg p-3 text-sm ${isCaller ? "ml-auto bg-muted" : "border bg-card"}`}>
                            <p className="mb-1 text-xs font-medium text-muted-foreground">{isCaller ? "Caller" : message?.role === "ASSISTANT" ? "Agent" : message?.role ?? "Message"}</p>
                            <p className="whitespace-pre-wrap wrap-anywhere">{messageText}</p>
                        </div>
                    )
                })}
            </div>
        </section>
    )
}

function RunStatus({ result, onRetry }: { result?: RunSummaryResult; onRetry: () => void }) {
    if (result?.status === "ready") return null
    const waiting = !result || result.status === "pending"
    const message = !result ? "Loading run summary…" : result.status === "pending"
        ? "Waiting for the simulation to finish…"
        : result.status === "error" ? result.message : "LiveKit has no summary for this run."

    return (
        <div className="m-4 space-y-3 rounded-xl border bg-muted/30 p-5 sm:m-6">
            <p role="status" className="flex items-center gap-2 text-sm text-muted-foreground">
                {waiting && <LoaderCircle aria-hidden className="size-4 shrink-0 motion-safe:animate-spin" style={{ animation: "spin 1s linear infinite" }} />}
                {message}
            </p>
            {!waiting && <Button variant="outline" size="sm" onClick={onRetry}>Retry</Button>}
        </div>
    )
}
