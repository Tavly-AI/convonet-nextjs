"use server"

import { revalidatePath } from "next/cache"
import { getCurrentUserId } from "@/lib/auth"
import { WorkspaceRole } from "@/lib/enums/roles"
import { prisma } from "@/lib/prisma"

export async function webhook_db_saveWorkspaceWebhook(value: string) {
  const userId = await getCurrentUserId()
  if (!userId) return { error: "Sign in to manage webhooks." }

  const user = await prisma.user.findUnique({
    where: { id: userId },
    select: { workspaceId: true, role: true },
  })
  if (!user?.workspaceId || user.role !== WorkspaceRole.ADMIN) {
    return { error: "Only workspace admins can manage webhooks." }
  }

  if (typeof value !== "string") return { error: "Enter a valid webhook URL." }

  const globalWebhookUrl = value.trim()
  if (globalWebhookUrl) {
    const url = URL.parse(globalWebhookUrl)
    if (!url || !/^https?:\/\//i.test(globalWebhookUrl) || url.username || url.password) { return { error: "Enter an HTTP or HTTPS URL without embedded credentials." } }
  }

  await prisma.workspace.update({
    where: { id: user.workspaceId },
    data: { globalWebhookUrl: globalWebhookUrl || null },
  })
  revalidatePath("/dashboard/settings/webhooks")

  return { globalWebhookUrl }
}
