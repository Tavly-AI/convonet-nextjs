"use client"

import { BracesIcon } from "lucide-react"
import { useState, useTransition } from "react"

import { Button } from "@/components/ui/button"
import {
    Popover,
    PopoverContent,
    PopoverTitle,
    PopoverTrigger,
} from "@/components/ui/popover"
import { KeyValueEditor, type KeyValue } from "../shared/key-value-editor"
import { Session_agent_JobMetadata_DynamicVariables } from "../../_lib/session-storage/session_agent_job_metadata"

export default function AgentSessionTertiaryDynamicVariables() {
    const [open, setOpen] = useState(false)
    const [draftVariables, setDraftVariables] = useState<KeyValue[] | null>(null)
    const [error, setError] = useState("")
    const [pending, startTransition] = useTransition()

    function changeOpen(nextOpen: boolean) {
        if (pending) return
        setOpen(nextOpen)
        if (!nextOpen) return

        setDraftVariables(null)
        setError("")
        startTransition(async () => {
            try {
                const variables = await Session_agent_JobMetadata_DynamicVariables();
                setDraftVariables(Object.entries(variables).map(([key, value]) => ({ key, value })))
            } catch {
                setError("Couldn’t load test variables. Reopen Test Inputs to try again.")
            }
        })
    }

    function saveVariables() {
        if (!draftVariables || pending) return

        const entries = draftVariables.map(({ key, value }) => [key.trim(), value] as const).filter(([key]) => key !== "")
        const variables = Object.fromEntries(entries)
        setError("")
        startTransition(async () => {
            try {
                await Session_agent_JobMetadata_DynamicVariables("set", variables);
                setOpen(false)
            } catch {
                setError("Couldn’t save test variables. Try again or shorten the values.")
            }
        })
    }

    return (
        <Popover open={open} onOpenChange={changeOpen}>
            <PopoverTrigger
                render={<Button type="button" variant="outline" size="icon" />}
                aria-label="Test inputs"
                title="Test inputs"
            >
                <BracesIcon />
            </PopoverTrigger>
            <PopoverContent
                align="end"
                sideOffset={8}
                className="max-h-[min(32rem,var(--available-height))] w-[min(26rem,calc(100vw-2rem))] gap-0 overflow-hidden p-0"
            >
                <PopoverTitle className="shrink-0 border-b px-4 py-3 text-base">Test Inputs</PopoverTitle>
                <div className="min-h-0 overflow-y-auto px-4 py-3">
                    <fieldset className="min-w-0" disabled={pending}>
                        <legend className="mb-3 text-sm font-medium">Dynamic Variables</legend>
                        {draftVariables && (
                            <KeyValueEditor
                                value={draftVariables}
                                onChange={setDraftVariables}
                                keyPlaceholder="Variable name"
                                valuePlaceholder="Test value"
                            />
                        )}
                        {pending && !draftVariables && <p role="status">Loading test variables…</p>}
                        {error && <p role="alert" className="mt-2 text-destructive">{error}</p>}
                    </fieldset>
                </div>
                <div className="flex shrink-0 justify-end gap-2 border-t px-4 py-3">
                    <Button type="button" variant="outline" disabled={pending} onClick={() => changeOpen(false)}>
                        Cancel
                    </Button>
                    <Button
                        type="button"
                        disabled={pending || !draftVariables}
                        onClick={saveVariables}
                    >
                        {pending && draftVariables ? "Saving…" : "Save"}
                    </Button>
                </div>
            </PopoverContent>
        </Popover>
    )
}
