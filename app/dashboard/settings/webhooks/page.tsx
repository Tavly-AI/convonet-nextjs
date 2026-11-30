import { redirect } from "next/navigation"
import { getCurrentUserId } from "@/lib/auth"
import { WorkspaceRole } from "@/lib/enums/roles"
import { prisma } from "@/lib/prisma"
import { Webhooks_Dashboard_WebhookSettings } from "./_components/webhooks_dasboard_webhook-settings"

export default async function Page() {
    const userId = await getCurrentUserId()
    if (!userId) redirect("/auth/login")

    const user = await prisma.user.findUnique({
        where: { id: userId },
        select: { workspaceId: true, role: true },
    })

    if (!user?.workspaceId || user.role !== WorkspaceRole.ADMIN) {
        return <main className="p-4">Only workspace admins can manage webhooks.</main>
    }

    const workspace = await prisma.workspace.findUnique({
        where: { id: user.workspaceId },
        select: { globalWebhookUrl: true },
    })
    if (!workspace) redirect("/dashboard")

    return <Webhooks_Dashboard_WebhookSettings key={user.workspaceId} initialUrl={workspace.globalWebhookUrl ?? ""} />
}
