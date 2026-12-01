import { redirect } from "next/navigation"
import { getCurrentUserId } from "@/lib/auth"
import { prisma } from "@/lib/prisma"
import { ApiKeysSettings } from "./_components/api-keys-settings-table"
import { api_key_db_functions } from "./_lib/api-keys-db-functions"

export default async function Page() {
  const userId = await getCurrentUserId()
  if (!userId) redirect("/auth/login")

  const user = await prisma.user.findUnique({
    where: { id: userId },
    select: { workspaceId: true },
  })

  if (!user?.workspaceId) { return <main className="p-4">An active workspace is required.</main> }

  const keys = await api_key_db_functions({ action: "list" })

  return (
    <ApiKeysSettings
      initialKeys={keys.map(({ id, name, type, preview, createdAt }) => ({ id, name, type, preview, createdAt }))}
    />
  )
}
