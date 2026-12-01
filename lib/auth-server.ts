import "server-only"

import { prisma } from "@/lib/prisma"

export async function get_current_work_space_and_check_user_is_admin(userId: number, db: Pick<typeof prisma, "user"> = prisma,) {
  const user = await db.user.findUnique({
    where: { id: userId },
    select: {
      id: true,
      workspace: {
        select: {
          id: true,
          createdById: true,
          memberships: { where: { userId }, select: { role: true } },
        },
      },
    },
  })

  const workspace = user?.workspace
  if (!workspace) return null

  const role = workspace.memberships[0]?.role
  if (role ? role !== "ADMIN" : workspace.createdById !== userId) return null

  return { id: userId, workspaceId: workspace.id }
}
