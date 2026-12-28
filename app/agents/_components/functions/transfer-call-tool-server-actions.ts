"use server"

import { getCurrentWorkspaceId } from "@/app/agents/_lib/helper-actions"
import { prisma } from "@/lib/prisma"

export async function general_tool_transfer_call_get_is_transfer_agents() {
  const workspaceId = await getCurrentWorkspaceId()

  return prisma.agent.findMany({
    where: { workspaceId, is_transfer_agent: true },
    select: { id: true, name: true },
    orderBy: [{ name: "asc" }, { id: "asc" }],
  })
}

export async function general_tool_agent_swap_get_agents() {
  const workspaceId = await getCurrentWorkspaceId()

  return prisma.agent.findMany({
    where: { workspaceId },
    select: { id: true, name: true },
    orderBy: [{ name: "asc" }, { id: "asc" }],
    take: 50,
  })
}
