import { getCurrentUserId } from "@/lib/auth"
import { prisma } from "@/lib/prisma"
import { redirect } from "next/navigation"
import { WorkspaceSettings } from "./_components/workspace-settings"

const memberFields = { id: true, email: true } as const

export default async function Page() {
  const userId = await getCurrentUserId()
  if (!userId) redirect("/auth/login")

  const user = await prisma.user.findUnique({
    where: { id: userId },
    include: {
      workspace: {
        include: {
          memberships: { select: { userId: true, role: true, user: { select: memberFields } } },
          users: { select: memberFields },
          usersWithAccess: { select: memberFields },
        },
      },
    },
  })

  if (!user) redirect("/auth/login")
  if (!user.workspace) redirect("/dashboard")

  const { id, name, createdById, memberships, users, usersWithAccess } = user.workspace
  const members = new Map(users.map((member) => [member.id, member]))
  for (const member of usersWithAccess) {
    members.set(member.id, member)
  }

  const roles = new Map(memberships.map(({ userId, role }) => [userId, role]))
  for (const membership of memberships) {
    members.set(membership.userId, membership.user)
  }

  return (
    <main className="flex min-w-0 flex-1 flex-col p-4 lg:p-6">
      <WorkspaceSettings
        workspace={{ id, name, createdById, users: [...members.values()].map((member) => ({ ...member, role: roles.get(member.id) ?? "MEMBER", })) }}
        currentUserId={user.id}
      />
    </main>
  )
}
