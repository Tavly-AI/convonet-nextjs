"use server"

import { get_current_work_space_and_check_user_is_admin } from "@/lib/auth-server"
import { getCurrentUserId } from "@/lib/auth"
import { WorkspaceRole } from "@/lib/enums/roles"
import { prisma } from "@/lib/prisma"
import { revalidatePath } from "next/cache"

const workspacePath = "/dashboard/settings/workspace"

const workspaceActions = {
  createWorkspace,
  updateWorkspaceName,
  addWorkspaceMember,
  removeWorkspaceMember,
  deleteWorkspace,
  switchWorkspace,
  getSidebarWorkspaces,
}

type WorkspaceActions = typeof workspaceActions
type WorkspaceActionRequest = {
  [Action in keyof WorkspaceActions]: [action: Action, ...args: Parameters<WorkspaceActions[Action]>]
}[keyof WorkspaceActions]

export async function runDashboardWorkspaceSettingsAndSidebarAction<Request extends WorkspaceActionRequest>(
  ...[action, ...args]: Request
): Promise<Awaited<ReturnType<WorkspaceActions[Request[0]]>>> {
  if (typeof action !== "string" || !Object.prototype.hasOwnProperty.call(workspaceActions, action)) {
    throw new Error("Unknown workspace action.")
  }

  const handler = workspaceActions[action] as (
    ...parameters: typeof args
  ) => ReturnType<WorkspaceActions[Request[0]]>
  return await handler(...args)
}

async function requireWorkspaceAdmin() {
  const userId = await getCurrentUserId()
  if (!userId) throw new Error("Unauthorized")

  const user = await get_current_work_space_and_check_user_is_admin(userId)
  if (!user) {
    throw new Error("Only workspace admins can perform this action.")
  }

  return user
}

async function updateWorkspaceName(name: string) {
  const user = await requireWorkspaceAdmin()
  const workspaceName = name.trim()

  if (!workspaceName) throw new Error("Workspace name is required.")

  await prisma.workspace.update({
    where: { id: user.workspaceId },
    data: { name: workspaceName },
  })
  revalidatePath(workspacePath)
}

async function addWorkspaceMember(email: string, role: WorkspaceRole) {
  const user = await requireWorkspaceAdmin()
  if (!Object.values(WorkspaceRole).includes(role)) return { error: "Select a valid role." }

  const member = await prisma.user.findUnique({
    where: { email: email.trim().toLowerCase() },
    select: {
      id: true,
      createdWorkspaces: { where: { id: user.workspaceId }, select: { id: true } },
    },
  })

  if (!member) return { error: "No account exists for this email." }
  if (member.createdWorkspaces.length) return { error: "The workspace creator already has access." }

  await prisma.user.update({
    where: { id: member.id },
    data: {
      availableWorkspaces: { connect: { id: user.workspaceId } },
      workspaceMemberships: {
        connectOrCreate: {
          where: { userId_workspaceId: { userId: member.id, workspaceId: user.workspaceId } },
          create: { workspaceId: user.workspaceId, role },
        },
      },
    },
  })
  revalidatePath(workspacePath)
  return { error: null }
}

async function removeWorkspaceMember(memberId: number) {
  const user = await requireWorkspaceAdmin()
  if (memberId === user.id) throw new Error("You cannot remove yourself.")
  const workspaceId = user.workspaceId

  await prisma.$transaction(async (tx) => {
    const workspace = await tx.workspace.findUniqueOrThrow({
      where: { id: workspaceId },
      select: { createdById: true },
    })
    if (workspace.createdById === memberId) throw new Error("You cannot remove the workspace creator.")

    await tx.user.updateMany({
      where: { id: memberId, workspaceId },
      data: { workspaceId: null },
    })
    await tx.workspaceMembershipRoleMap.deleteMany({ where: { userId: memberId, workspaceId } })
    await tx.workspace.update({
      where: { id: workspaceId },
      data: { usersWithAccess: { disconnect: { id: memberId } } },
    })
  })
  revalidatePath(workspacePath)
}

async function deleteWorkspace() {
  const user = await requireWorkspaceAdmin()

  await prisma.$transaction([
    prisma.user.updateMany({
      where: { workspaceId: user.workspaceId },
      data: { workspaceId: null },
    }),
    prisma.workspace.delete({ where: { id: user.workspaceId } }),
  ])
}

async function createWorkspace() {
  const userId = await getCurrentUserId()
  if (!userId) throw new Error("Unauthorized")

  await prisma.$transaction(async (tx) => {
    const user = await tx.user.findUniqueOrThrow({
      where: { id: userId },
      select: { workspaceId: true, workspace: { select: { createdById: true } } },
    })
    const workspace = await tx.workspace.create({
      data: {
        name: "My Workspace",
        createdById: userId,
        memberships: { create: { userId, role: WorkspaceRole.ADMIN } },
      },
      select: { id: true },
    })

    await tx.user.update({
      where: { id: userId, workspaceId: user.workspaceId },
      data: {
        workspace: { connect: { id: workspace.id } },
        ...(user.workspaceId && user.workspace?.createdById !== userId
          ? { availableWorkspaces: { connect: { id: user.workspaceId } } }
          : {}),
      },
    })
  })
}

async function switchWorkspace(workspaceId: string) {
  const userId = await getCurrentUserId()
  if (!userId || typeof workspaceId !== "string" || !workspaceId) {
    return { error: "Unable to switch workspaces." }
  }

  const user = await prisma.user.findUnique({
    where: { id: userId },
    select: { workspaceId: true, workspace: { select: { createdById: true } } },
  })
  if (!user) return { error: "Unable to switch workspaces." }
  if (user.workspaceId === workspaceId) return { error: null }

  const previousWorkspaceId = user.workspaceId
  try {
    await prisma.user.update({
      where: {
        id: userId,
        workspaceId: previousWorkspaceId,
        OR: [
          { createdWorkspaces: { some: { id: workspaceId } } },
          { availableWorkspaces: { some: { id: workspaceId } } },
        ],
      },
      data: {
        workspace: { connect: { id: workspaceId } },
        ...(previousWorkspaceId && user.workspace?.createdById !== userId
          ? { availableWorkspaces: { connect: { id: previousWorkspaceId } } }
          : {}),
      },
    })
  } catch {
    return { error: "Unable to switch workspaces. Refresh and try again." }
  }

  revalidatePath("/dashboard/agents", "layout")
  return { error: null }
}

const workspaceFields = { id: true, name: true } as const

async function getSidebarWorkspaces() {
  const userId = await getCurrentUserId()
  if (!userId) return null

  const user = await prisma.user.findUnique({
    where: { id: userId },
    select: {
      workspace: { select: workspaceFields },
      createdWorkspaces: { select: workspaceFields },
      availableWorkspaces: { select: workspaceFields },
    },
  })
  if (!user) return null

  const workspaces = new Map(
    [...user.createdWorkspaces, ...user.availableWorkspaces].map((workspace) => [workspace.id, workspace])
  )
  if (user.workspace) workspaces.delete(user.workspace.id)

  return {
    currentWorkspace: user.workspace,
    workspaces: [...(user.workspace ? [user.workspace] : []), ...workspaces.values()],
  }
}
