import { redirect } from "next/navigation"
import { getCurrentUserId } from "@/lib/auth"
import { prisma } from "@/lib/prisma"
import { Webhooks_Dashboard_WebhookSettings } from "./_components/webhooks_dasboard_webhook-settings"

export default async function Page() {
    const userId = await getCurrentUserId()
    if (!userId) redirect("/auth/login")

    const user = await prisma.user.findUnique({
        where: { id: userId },
        select: { workspaceId: true },
    })

    if (!user?.workspaceId) { return <main className="p-4">An active workspace is required.</main> }

    const workspace = await prisma.workspace.findUnique({
        where: { id: user.workspaceId },
        select: { globalWebhookUrl: true },
    })
    if (!workspace) redirect("/dashboard")

    return <Webhooks_Dashboard_WebhookSettings key={user.workspaceId} initialUrl={workspace.globalWebhookUrl ?? ""} />
}
