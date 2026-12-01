"use client"

import { CheckIcon, ChevronsUpDownIcon, PlusIcon } from "lucide-react"
import { usePathname } from "next/navigation"
import { useEffect, useState, useTransition } from "react"
import { runDashboardWorkspaceSettingsAndSidebarAction } from "@/app/dashboard/settings/workspace/actions"
import { Button } from "@/components/ui/button"
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover"

type WorkspaceData = Awaited<ReturnType<typeof runDashboardWorkspaceSettingsAndSidebarAction<["getSidebarWorkspaces"]>>>

function WorkspaceBadge({ name }: { name?: string }) {
    return (
        <span
            aria-hidden="true"
            className="grid size-8 shrink-0 place-items-center rounded-full bg-linear-to-br from-fuchsia-600 via-violet-700 to-blue-700 text-sm font-semibold text-white ring-1 ring-white/20 ring-inset"
        >
            {name?.trim().charAt(0).toUpperCase() || "W"}
        </span>
    )
}

export function AppSidebarClientSwitchWorkspace() {
    const [open, setOpen] = useState(false)
    const [error, setError] = useState("")
    const [isCreating, setIsCreating] = useState(false)
    const [isPending, startTransition] = useTransition()

    const pathname = usePathname()
    const [data, setData] = useState<WorkspaceData>()

    // get workspaces
    useEffect(function loadWorkspaces() {
        let active = true
        void runDashboardWorkspaceSettingsAndSidebarAction("getSidebarWorkspaces").then((result) => {
            if (active) setData(result)
        }).catch(() => {
            if (active) setError("Unable to load workspaces.")
        })
        return () => { active = false }
    }, [pathname, open])

    const currentWorkspace = data?.currentWorkspace
    const workspaces = data?.workspaces ?? []
    if (data === null) return null

    function handlePopoverOpenChange(nextOpen: boolean) {
        setOpen(nextOpen)
        if (nextOpen) setError("")
    }

    // change workspace
    function handleWorkspaceSelect(workspaceId: string) {
        if (workspaceId === currentWorkspace?.id) {
            setOpen(false)
            return
        }

        setError("")
        startTransition(async function switchSelectedWorkspace() {
            try {
                const result = await runDashboardWorkspaceSettingsAndSidebarAction("switchWorkspace", workspaceId)
                if (result.error) {
                    setError(result.error)
                    return
                }

                setOpen(false)
                window.location.reload()
            } catch {
                setError("Unable to switch workspaces. Refresh and try again.")
            }
        })
    }

    function handleWorkspaceCreate() {
        setError("")
        setIsCreating(true)
        startTransition(async () => {
            try {
                await runDashboardWorkspaceSettingsAndSidebarAction("createWorkspace")
                window.location.assign("/dashboard/agents")
            } catch {
                setError("Unable to create a workspace. Try again.")
                setIsCreating(false)
            }
        })
    }

    return (
        <Popover open={open} onOpenChange={handlePopoverOpenChange}>
            <PopoverTrigger render={<Button variant="outline" className="h-auto w-full justify-start gap-3.5 rounded-xl bg-sidebar-accent/40 px-3.5 py-3 aria-expanded:bg-sidebar-accent" />}>
                <WorkspaceBadge name={currentWorkspace?.name} />
                <span className="min-w-0 flex-1 text-left leading-tight">
                    <span className="block text-[11px] font-normal text-muted-foreground">Workspace</span>
                    <span className="mt-0.5 block truncate font-semibold">{currentWorkspace?.name ?? "Select workspace"}</span>
                </span>
                <ChevronsUpDownIcon className="text-muted-foreground" aria-hidden />
            </PopoverTrigger>
            <PopoverContent align="start" sideOffset={8} className="w-[min(19rem,calc(100vw-2rem))] gap-2 rounded-xl p-3 shadow-lg">
                <ul className="max-h-64 space-y-1.5 overflow-y-auto" aria-label="Available workspaces">
                    {workspaces.map((workspace) => {
                        const selected = workspace.id === currentWorkspace?.id
                        return (
                            <li key={workspace.id}>
                                <Button
                                    variant={selected ? "secondary" : "ghost"}
                                    className="h-auto w-full justify-start gap-3.5 rounded-md px-3 py-3"
                                    aria-current={selected || undefined}
                                    disabled={isPending || isCreating}
                                    onClick={() => handleWorkspaceSelect(workspace.id)}
                                >
                                    <WorkspaceBadge name={workspace.name} />
                                    <span className="min-w-0 flex-1 truncate text-left">{workspace.name}</span>
                                    {selected && <CheckIcon aria-hidden className="text-primary" />}
                                </Button>
                            </li>
                        )
                    })}
                </ul>
                {!error && workspaces.length === 0 && (
                    <p role="status" className="px-2 text-muted-foreground">
                        {data ? "No workspaces available." : "Loading workspaces…"}
                    </p>
                )}
                {(isPending || isCreating) && <p role="status" className="px-2 text-muted-foreground">{isCreating ? "Creating workspace…" : "Switching workspace…"}</p>}
                {error && <p role="alert" className="px-2 text-destructive">{error}</p>}
                <div className="border-t pt-2">
                    <Button variant="ghost" className="h-auto w-full justify-start gap-2 px-3 py-1.5" disabled={isPending || isCreating} onClick={handleWorkspaceCreate}>
                        <PlusIcon aria-hidden />
                        Add another workspace
                    </Button>
                </div>
            </PopoverContent>
        </Popover>
    )
}
