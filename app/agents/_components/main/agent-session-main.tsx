"use client"

import { useEffect, useTransition } from "react"
import { useSearchParams } from "next/navigation"
import { toast } from "sonner"

import { loadAgentSession, loadConversationalFlow } from "@/app/agents/actions"
import {
    getGeneralPrompt,
    initializeAgentFromTemplate,
    initializeAgentSession,
    initializeChatAgentSession,
    writeGeneralPrompt,
    type AgentSessionConfig,
} from "@/app/agents/_lib/session-storage/agent-session"
import { SimulationsAgentMain } from "@/app/agents/_simulations-agent/_components/simulations-agent-main"
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs"
import { AgentSessionPrimaryTab } from "./agent-session-primary-tab"
import { AgentSessionTabSecondary } from "./agent-session-secondary-tab"
import { AgentSessionVersion } from "./agent-session-version"
import { AgentSessionName } from "./agent-session-name"
import Loading from "@/app/loading"
import AgentSessionTertiaryTab from "./agent-session-tertiary"
import { initializeConversationalFlowAgentFromTemplate, initializeConversaionalAgentScratchFlow } from "@/app/agents-conversational-flow/_lib/flow-sessionStorage"

export function AgentSessionMain() {

    const { agentId, isSessionLoading } = useSessionStorageInitAgentSession()

    // make sure the sessionStorage is corretly loaded
    if (isSessionLoading) return <Loading />

    return (
        <Tabs
            defaultValue="create"
            className="min-h-[calc(100svh-var(--header-height))] flex-1 gap-0 bg-black/10"
        >
            <div className="grid shrink-0 grid-cols-[1fr_auto_1fr] items-center border-b bg-background px-2 py-2">

                <AgentSessionName />

                <TabsList>
                    <TabsTrigger value="create" className="px-4">
                        Create
                    </TabsTrigger>
                    <TabsTrigger value="simulation" className="px-4">
                        Simulation
                    </TabsTrigger>
                </TabsList>

                <AgentSessionVersion
                    key={agentId ?? "new-agent"}
                />
            </div>

            <TabsContent
                value="create"
                className="grid max-h-[100vh] min-h-0 flex-1 gap-2 p-2 xl:grid-cols-[2fr_1fr_1fr]"
            >
                <AgentSessionPrimaryTab />
                <AgentSessionTabSecondary />
                <AgentSessionTertiaryTab />
            </TabsContent>
            <TabsContent value="simulation" className="min-h-0 flex-1 p-2" keepMounted>
                <SimulationsAgentMain key={agentId ?? "new-agent"} agentId={agentId} />
            </TabsContent>
        </Tabs>
    )
}



export function useSessionStorageInitAgentSession() {
    const searchParams = useSearchParams()

    const agentId = searchParams.get("agentId")
    const channel = searchParams.get("channel")
    const template = searchParams.get("template")
    const agentType = searchParams.get("agentType") as AgentSessionConfig["agentType"]

    const [isSessionLoading, startSessionLoad] = useTransition()

    useEffect(() => {
        let cancelled = false

        startSessionLoad(async () => {
            try {
                if (cancelled) return

                // create blank or modify existing agent
                const agent = agentId ? await loadAgentSession(agentId) : null

                // create chat agent
                if (channel === "chat" && agentId && agentType) {
                    initializeChatAgentSession(agent)
                    return
                }

                // create voice agent from template
                if (channel === "voice" && agentId && template && agentType && template !== "scratch") {
                    initializeAgentFromTemplate({ agentId, channel, template, agentType })
                    return
                }

                // create voice agent from scratch
                initializeAgentSession(agent)
            } catch (error) {
                if (cancelled) return
                initializeAgentSession()
                toast.error(error instanceof Error ? error.message : "Failed to load agent.")
            } finally {

                // hack: force agent-session.ts file to make a writeAgentSession() onLoad
                if (!cancelled) {
                    const prompt = getGeneralPrompt()
                    writeGeneralPrompt(prompt)
                }
            }
        })

        return () => {
            cancelled = true
        }
    }, [agentId])


    useEffect(() => {
        if (agentType !== "conversational_flow") return

        let cancelled = false

        startSessionLoad(async () => {
            try {
                if (cancelled) return

                // Create conversational flow from template.
                if (template && template !== "scratch") {
                    await initializeConversationalFlowAgentFromTemplate(template)
                    return
                }

                const conversationalFlowDBDetails = agentId ? await loadConversationalFlow(agentId) : undefined

                // Create conversational flow from scratch.
                initializeConversaionalAgentScratchFlow(conversationalFlowDBDetails)
            } catch (error) {
                if (cancelled) return
                toast.error(error instanceof Error ? error.message : "Failed to initialize conversational flow.")
            }
        })

        return () => {
            cancelled = true
        }
    }, [agentId])
    return { agentId, channel, template, agentType, isSessionLoading }
}