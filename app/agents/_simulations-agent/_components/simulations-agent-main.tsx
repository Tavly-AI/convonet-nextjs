"use client"

import { useEffect, useState, type FormEvent, type ReactNode } from "react"
import { EllipsisVertical, Layers, FlaskConical, Play, Plus, Trash2 } from "lucide-react"
import { toast } from "sonner"

import { Button } from "@/components/ui/button"
import { Checkbox } from "@/components/ui/checkbox"
import { Card } from "@/components/ui/card"
import {
    Dialog, DialogClose, DialogContent, DialogDescription,
    DialogFooter, DialogHeader, DialogTitle,
} from "@/components/ui/dialog"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import {
    Table, TableBody, TableCell, TableHead,
    TableHeader, TableRow,
} from "@/components/ui/table"
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs"
import { Textarea } from "@/components/ui/textarea"

import {
    DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu"
import { LLMModelDropdown } from "@/app/agents/_components/main/agent-session-model"
import { getModel } from "@/app/agents/_lib/session-storage/agent-session"
import type { LlmModel } from "@/app/agents/_components/main/agent-session-model-server"

import {
    simulations_agent_db_deleteCase,
    simulations_agent_db_listSimulations,
    simulations_agent_db_createSimulation,
} from "../_lib/simulations-agent-db-actions"
import { simulationRequestSchema } from "../_lib/simulations-agent-global-types"

import { SimulationsAgentRunResults } from "./simulations-agent-run-sidebar"

type TestCase = {
    id: string
    simulationIds: string[]
    name: string
    userPrompt: string
    successCriteria: string
    variables: { name: string; value: string }[]
    model: LlmModel
}

function toTestCase(row: Awaited<ReturnType<typeof simulations_agent_db_createSimulation>>): TestCase {
    const model = simulationRequestSchema.shape.model.safeParse(row.model)
    const variables = simulationRequestSchema.shape.variables.safeParse(row.variables)
    return {
        ...row,
        model: model.success ? model.data : getModel(),
        variables: variables.success ? variables.data : [],
    }
}

function groupSimulationRuns(cases: TestCase[]) {
    const casesByRun = new Map<string, TestCase[]>()
    for (const testCase of cases) {
        for (const simulationId of new Set([...testCase.simulationIds].reverse())) {
            const members = casesByRun.get(simulationId)
            if (members) members.push(testCase)
            else casesByRun.set(simulationId, [testCase])
        }
    }
    return Array.from(casesByRun, ([simulationId, members]) => ({
        simulationId,
        cases: members,
        name: members.length === 1 ? members[0].name : `Batch · ${members.length} test cases`,
    }))
}

export function SimulationsAgentMain({ agentId }: { agentId?: string | null }) {
    return <AgentSimulations key={agentId} agentId={agentId} />
}

function AgentSimulations({ agentId }: { agentId?: string | null }) {
    const [selectedIds, setSelectedIds] = useState<string[]>([])
    const [cases, setCases] = useState<TestCase[]>([])
    const [editingCase, setEditingCase] = useState<TestCase>()
    const [dialogOpen, setDialogOpen] = useState(false)
    const [tab, setTab] = useState("cases")
    const [selectedRunId, setSelectedRunId] = useState<string>()
    const [deleteCase, setDeleteCase] = useState<TestCase>()
    const [pendingId, setPendingId] = useState<string>()
    const [loadState, setLoadState] = useState<"loading" | "ready" | "error">("loading")
    const [loadAttempt, setLoadAttempt] = useState(0)

    useEffect(() => {
        if (!agentId) return
        let active = true
        simulations_agent_db_listSimulations(agentId).then(rows => {
            if (!active) return
            setCases(rows.map(toTestCase))
            setLoadState("ready")
        }).catch(() => {
            if (active) setLoadState("error")
        })
        return () => { active = false }
    }, [agentId, loadAttempt])

    async function runCases(testCases: TestCase[], clearSelection = false) {
        const firstCase = testCases[0]
        if (!agentId || pendingId || !firstCase || testCases.length > 250) return
        const ids = testCases.map(item => item.id)
        setPendingId(firstCase.id)
        try {
            const response = await fetch("/api/agent/simulations-agent", {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({ agentId, savedSimulationIds: ids }),
            })
            const result = await response.json()
            const simulationId = result.simulationRunId
            if (!response.ok || typeof simulationId !== "string" || !simulationId) throw new Error(result.error && typeof simulationId === "string" ? `${result.error}. Run ID: ${simulationId}` : result.error ?? "Could not start the simulation.")

            setCases(current => current.map(item => ids.includes(item.id) ? { ...item, simulationIds: [...item.simulationIds, simulationId] } : item))
            if (clearSelection) setSelectedIds([])
            setSelectedRunId(simulationId)
            setTab("history")
            toast.success("Simulation started.")
        } catch (error) {
            toast.error(error instanceof Error ? error.message : "Could not start the simulation.")
        } finally {
            setPendingId(undefined)
        }
    }

    async function confirmDelete() {
        if (!agentId || !deleteCase || pendingId) return
        setPendingId(deleteCase.id)
        try {
            await simulations_agent_db_deleteCase(agentId, deleteCase.id)
            setCases(current => current.filter(item => item.id !== deleteCase.id))
            setSelectedIds(current => current.filter(id => id !== deleteCase.id))
            setDeleteCase(undefined)
            toast.success("Test case deleted.")
        } catch {
            toast.error("Could not delete the test case.")
        } finally {
            setPendingId(undefined)
        }
    }

    function openDialog(testCase?: TestCase) {
        setEditingCase(testCase)
        setDialogOpen(true)
    }

    function saveCase(testCase: TestCase) {
        setCases(current => current.some(item => item.id === testCase.id)
            ? current.map(item => item.id === testCase.id ? testCase : item)
            : [testCase, ...current]
        )
        setDialogOpen(false)
    }

    const runs = groupSimulationRuns(cases)
    const selectedRun = runs.find(run => run.simulationId === selectedRunId) ?? runs[0]

    return (
        <Card className="min-h-screen gap-0 overflow-hidden p-0">
            <header className="flex items-center gap-2 border-b px-5 py-4">
                <FlaskConical className="size-4 text-muted-foreground" />
                <h2 className="font-semibold">Simulation testing</h2>
            </header>

            <Tabs value={tab} onValueChange={setTab} className="gap-4 p-5">
                <div className="flex flex-wrap items-center justify-between gap-3">
                    <TabsList>
                        <TabsTrigger value="cases">Test cases</TabsTrigger>
                        <TabsTrigger value="history">Testing history</TabsTrigger>
                    </TabsList>

                    {tab === "cases" && <Button disabled={!agentId || loadState !== "ready" || !!pendingId} onClick={() => openDialog()}>
                        <Plus />
                        Test case
                    </Button>}
                </div>

                <TabsContent value="cases">
                    {!agentId ? (
                        <p className="rounded-xl border p-6 text-sm text-muted-foreground">Save the agent to create test cases.</p>
                    ) : loadState === "error" ? (
                        <div role="alert" className="flex items-center gap-3 rounded-xl border p-4 text-sm">
                            Could not load test cases.
                            <Button size="sm" variant="outline" onClick={() => {
                                setLoadState("loading")
                                setLoadAttempt(attempt => attempt + 1)
                            }}>Retry</Button>
                        </div>
                    ) : (
                        <>
                            {selectedIds.length > 0 && (
                                <div className="mb-3 flex items-center justify-end gap-3">
                                    {selectedIds.length > 250 && <p className="text-sm text-muted-foreground">Select up to 250 test cases per run.</p>}
                                    <Button
                                        variant="outline"
                                        disabled={!!pendingId || selectedIds.length > 250}
                                        onClick={() => runCases(cases.filter(item => selectedIds.includes(item.id)), true)}
                                    >
                                        <Play />
                                        Run Test ({selectedIds.length})
                                    </Button>
                                </div>
                            )}
                            <SimulationTable
                                cases={cases}
                                loading={loadState === "loading"}
                                pendingId={pendingId}
                                selectedIds={selectedIds}
                                onSelectionChange={setSelectedIds}
                                onRun={item => runCases([item])}
                                onEdit={openDialog}
                                onDelete={setDeleteCase}
                            />
                        </>
                    )}
                </TabsContent>

                <TabsContent value="history">
                    {selectedRun ? (
                        <div className="grid items-start gap-4 lg:grid-cols-[minmax(14rem,1fr)_minmax(0,3fr)]">
                            <nav aria-label="Simulation runs" className="max-h-80 space-y-1 overflow-y-auto rounded-xl border bg-muted/20 p-2 lg:max-h-[38rem]">
                                {runs.map(run => {
                                    const selected = run.simulationId === selectedRun.simulationId
                                    return (
                                        <Button
                                            key={run.simulationId}
                                            variant={selected ? "secondary" : "ghost"}
                                            aria-current={selected ? "true" : undefined}
                                            className="h-auto w-full justify-start gap-3 px-3 py-2.5 text-left"
                                            onClick={() => setSelectedRunId(run.simulationId)}
                                        >
                                            <Layers aria-hidden className="shrink-0 text-muted-foreground" />
                                            <span className="min-w-0 flex-1">
                                                <span className="block truncate">{run.name}</span>
                                                <span className="block truncate font-mono text-xs font-normal text-muted-foreground" title={run.simulationId}>{run.simulationId}</span>
                                            </span>
                                        </Button>
                                    )
                                })}
                            </nav>
                            <SimulationsAgentRunResults
                                key={selectedRun.simulationId}
                                name={selectedRun.name}
                                savedSimulationId={selectedRun.cases[0].id}
                                simulationId={selectedRun.simulationId}
                                caseCount={selectedRun.cases.length}
                            />
                        </div>
                    ) : (
                        <div className="flex items-center gap-3 rounded-xl border border-dashed p-6 text-muted-foreground">
                            <p role="status">{agentId && loadState === "loading" ? "Loading runs…" : agentId && loadState === "error" ? "Could not load runs." : "No runs yet. Run a test case to see its results here."}</p>
                            {agentId && loadState === "error" && <Button size="sm" variant="outline" onClick={() => {
                                setLoadState("loading")
                                setLoadAttempt(attempt => attempt + 1)
                            }}>Retry</Button>}
                        </div>
                    )}
                </TabsContent>
            </Tabs>

            {agentId && dialogOpen && (
                <SimulationDialog
                    open={dialogOpen}
                    onOpenChange={setDialogOpen}
                    editingCase={editingCase}
                    onSave={saveCase}
                    agentId={agentId}
                />
            )}

            <Dialog open={!!deleteCase} onOpenChange={open => {
                if (!open && !pendingId) setDeleteCase(undefined)
            }}>
                <DialogContent>
                    <DialogHeader>
                        <DialogTitle>Delete test case?</DialogTitle>
                        <DialogDescription>“{deleteCase?.name}” will be removed from this agent.</DialogDescription>
                    </DialogHeader>
                    <DialogFooter>
                        <DialogClose render={<Button variant="outline" disabled={!!pendingId} />}>Cancel</DialogClose>
                        <Button variant="destructive" disabled={!!pendingId} onClick={confirmDelete}>
                            {pendingId ? "Deleting…" : "Delete test case"}
                        </Button>
                    </DialogFooter>
                </DialogContent>
            </Dialog>
        </Card>
    )
}

type SimulationDialogProps = {
    agentId: string
    open: boolean
    onOpenChange: (open: boolean) => void
    editingCase?: TestCase
    onSave: (testCase: TestCase) => void
}

function SimulationDialog({ agentId, open, onOpenChange, editingCase, onSave }: SimulationDialogProps) {
    const [isSaving, setIsSaving] = useState(false)
    const [variables, setVariables] = useState<TestCase["variables"]>(editingCase?.variables ?? [])
    const [model, setModel] = useState<LlmModel>(() => editingCase?.model ?? getModel())

    async function handleSubmit(event: FormEvent<HTMLFormElement>) {
        event.preventDefault()
        if (isSaving) return
        const data = new FormData(event.currentTarget)

        const simulation = {
            name: String(data.get("name") ?? "").trim(),
            userPrompt: String(data.get("userPrompt") ?? "").trim(),
            successCriteria: String(data.get("successCriteria") ?? "").trim(),
            variables: variables.filter(item => item.name.trim()),
            model,
        }

        setIsSaving(true)
        try {
            const saved = await simulations_agent_db_createSimulation({ ...simulation, agentId }, null, editingCase?.id)
            onSave(toTestCase(saved))
            toast.success(editingCase ? "Test case updated." : "Test case created.")
        } catch {
            toast.error("Could not save the test case. Check the fields and try again.")
        } finally {
            setIsSaving(false)
        }
    }

    return (
        <Dialog open={open} onOpenChange={value => { if (!isSaving) onOpenChange(value) }}>
            <DialogContent className="flex max-h-[90vh] w-full flex-col gap-0 overflow-hidden p-0 sm:max-w-2xl">
                <DialogHeader className="shrink-0 border-b px-6 py-5">
                    <DialogTitle>{editingCase ? "Edit test case" : "Add a test case"}</DialogTitle>
                    <DialogDescription>Configure the caller scenario, variables, and model.</DialogDescription>
                </DialogHeader>

                <form key={editingCase?.id ?? "new"} onSubmit={handleSubmit} className="flex min-h-0 flex-col">
                    <div className="space-y-6 overflow-y-auto p-6">
                        <SimulationField label="Test case name" htmlFor="simulation-name">
                            <Input id="simulation-name" name="name" defaultValue={editingCase?.name} placeholder="Book an appointment" required />
                        </SimulationField>

                        <SimulationField label="Caller scenario" htmlFor="simulation-prompt">
                            <Textarea id="simulation-prompt" name="userPrompt" defaultValue={editingCase?.userPrompt}
                                placeholder="Describe how the simulated caller should behave..." className="min-h-28 resize-none" required />
                        </SimulationField>

                        <SimulationField label="Success criteria" htmlFor="simulation-criteria">
                            <Textarea id="simulation-criteria" name="successCriteria" defaultValue={editingCase?.successCriteria}
                                placeholder="What should the agent accomplish?" className="min-h-28 resize-none" required />
                        </SimulationField>

                        <SimulationVariables variables={variables} onChange={setVariables} />

                        <div className="flex items-center justify-between">
                            <Label>LLM Model</Label>
                            <LLMModelDropdown value={model} onValueChange={setModel} className="w-44" />
                        </div>
                    </div>

                    <DialogFooter className="shrink-0 border-t px-6 py-4">
                        <DialogClose render={<Button type="button" variant="outline" disabled={isSaving} />}>Cancel</DialogClose>
                        <Button type="submit" disabled={isSaving}>{isSaving ? "Saving…" : editingCase ? "Save changes" : "Create test case"}</Button>
                    </DialogFooter>
                </form>
            </DialogContent>
        </Dialog>
    )
}

function SimulationVariables({ variables, onChange }: {
    variables: TestCase["variables"]
    onChange: (variables: TestCase["variables"]) => void
}) {
    function update(index: number, field: "name" | "value", value: string) {
        onChange(variables.map((item, i) => i === index ? { ...item, [field]: value } : item))
    }

    function remove(index: number) {
        onChange(variables.filter((_, i) => i !== index))
    }

    return (
        <div className="space-y-3">
            <h3 className="text-sm font-medium">Dynamic Variables</h3>

            {variables.map((variable, index) => (
                <div key={index} className="flex items-center gap-2">
                    <Input placeholder="Variable name" value={variable.name} onChange={e => update(index, "name", e.target.value)} />
                    <Input placeholder="Value" value={variable.value} onChange={e => update(index, "value", e.target.value)} />
                    <Button type="button" variant="ghost" size="icon" onClick={() => remove(index)}>
                        <Trash2 className="size-4" />
                    </Button>
                </div>
            ))}

            <Button type="button" variant="outline" size="sm" onClick={() => onChange([...variables, { name: "", value: "" }])}>
                <Plus className="size-4" /> Add variable
            </Button>
        </div>
    )
}

function SimulationField({ label, htmlFor, children }: { label: string; htmlFor: string; children: ReactNode }) {
    return (
        <div className="grid gap-2 [&_input]:border-0 [&_textarea]:border-0 [&_input]:shadow-none [&_textarea]:shadow-none">
            <Label htmlFor={htmlFor}>{label}</Label>
            {children}
        </div>
    )
}

function SimulationTable({
    cases, loading, pendingId, selectedIds, onSelectionChange, onRun, onEdit, onDelete,
}: {
    cases: TestCase[]
    loading: boolean
    pendingId?: string
    selectedIds: string[]
    onSelectionChange: (ids: string[]) => void
    onRun: (testCase: TestCase) => void
    onDelete: (testCase: TestCase) => void
    onEdit: (testCase: TestCase) => void
}) {
    return (
        <div className="overflow-hidden rounded-xl border">
            <Table className="min-w-[44rem] table-fixed">
                <TableHeader className="bg-muted/60">
                    <TableRow className="hover:bg-transparent">
                        <TableHead className="w-12 pl-4">
                            <Checkbox
                                aria-label="Select all test cases"
                                checked={cases.length > 0 && selectedIds.length === cases.length}
                                indeterminate={selectedIds.length > 0 && selectedIds.length < cases.length}
                                disabled={loading || !!pendingId || cases.length === 0}
                                onCheckedChange={checked => onSelectionChange(checked ? cases.map(item => item.id) : [])}
                            />
                        </TableHead>
                        <TableHead className="h-12 w-1/4 pl-4">Test case</TableHead>
                        <TableHead>User prompt</TableHead>
                        <TableHead>Success criteria</TableHead>
                        <TableHead className="w-36 text-right pr-4">Actions</TableHead>
                    </TableRow>
                </TableHeader>

                <TableBody>
                    {cases.length === 0 ? (
                        <TableRow>
                            <TableCell
                                colSpan={5}
                                className="h-28 text-center text-muted-foreground"
                            >
                                {loading ? "Loading test cases…" : "No test cases yet."}
                            </TableCell>
                        </TableRow>
                    ) : (
                        cases.map(item => (
                            <TableRow key={item.id} data-state={selectedIds.includes(item.id) ? "selected" : undefined}>
                                <TableCell className="pl-4">
                                    <Checkbox
                                        aria-label={`Select ${item.name}`}
                                        checked={selectedIds.includes(item.id)}
                                        disabled={!!pendingId}
                                        onCheckedChange={checked => onSelectionChange(checked
                                            ? [...selectedIds, item.id]
                                            : selectedIds.filter(id => id !== item.id))}
                                    />
                                </TableCell>
                                <TableCell className="pl-4 font-medium">
                                    <span className="block truncate" title={item.name}>{item.name}</span>
                                </TableCell>
                                <TableCell>
                                    <span className="block truncate text-muted-foreground" title={item.userPrompt}>{item.userPrompt}</span>
                                </TableCell>
                                <TableCell>
                                    <span className="block truncate text-muted-foreground" title={item.successCriteria}>{item.successCriteria}</span>
                                </TableCell>
                                <TableCell className="pr-4">
                                    <div className="flex justify-end gap-1">
                                        <Button variant="outline" size="sm" disabled={!!pendingId} onClick={() => onRun(item)}>
                                            <Play />
                                            {pendingId === item.id ? "Working…" : "Run"}
                                        </Button>
                                        <DropdownMenu>
                                            <DropdownMenuTrigger render={<Button variant="ghost" size="icon-sm" aria-label={`Actions for ${item.name}`} disabled={!!pendingId} />}>
                                                <EllipsisVertical />
                                            </DropdownMenuTrigger>
                                            <DropdownMenuContent align="end">
                                                <DropdownMenuItem onClick={() => onEdit(item)}>Edit</DropdownMenuItem>
                                                <DropdownMenuItem variant="destructive" onClick={() => onDelete(item)}>
                                                    <Trash2 /> Delete
                                                </DropdownMenuItem>
                                            </DropdownMenuContent>
                                        </DropdownMenu>
                                    </div>
                                </TableCell>
                            </TableRow>
                        ))
                    )}
                </TableBody>
            </Table>
        </div>
    )
}
