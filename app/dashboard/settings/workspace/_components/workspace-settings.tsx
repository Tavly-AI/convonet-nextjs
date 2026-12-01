"use client"

import { useState, useTransition } from "react"
import { useRouter } from "next/navigation"
import { toast } from "sonner"
import { runDashboardWorkspaceSettingsAndSidebarAction } from "../actions"
import { WebsiteCustomDropdown } from "@/components/custom/website-custom-dropdown"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import {
  Sheet,
  SheetClose,
  SheetContent,
  SheetDescription,
  SheetFooter,
  SheetHeader,
  SheetTitle,
  SheetTrigger,
} from "@/components/ui/sheet"
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table"
import {
  Tabs,
  TabsContent,
  TabsList,
  TabsTrigger,
} from "@/components/ui/tabs"
import {
  EllipsisIcon,
  HexagonIcon,
  PlusIcon,
  UserCogIcon,
  UsersIcon,
} from "lucide-react"
import { WORKSPACE_ROLES, WorkspaceRole } from "@/lib/enums/roles"

type WorkspaceSettingsProps = {
  workspace: {
    id: string
    name: string
    createdById: number | null
    users: {
      id: number
      role: `${WorkspaceRole}`
      email: string | null
    }[]
  }
  currentUserId: number
}

const roleEntries = Object.entries(WORKSPACE_ROLES) as [
  WorkspaceRole,
  (typeof WORKSPACE_ROLES)[WorkspaceRole],
][]

export function WorkspaceSettings({
  workspace,
  currentUserId,
}: WorkspaceSettingsProps) {
  const router = useRouter()
  const [isPending, startTransition] = useTransition()
  const [name, setName] = useState(workspace.name)
  const [email, setEmail] = useState("")
  const [inviteRole, setInviteRole] = useState(WorkspaceRole.MEMBER)
  const [inviteOpen, setInviteOpen] = useState(false)
  const [deleteOpen, setDeleteOpen] = useState(false)

  function runAction(action: () => Promise<void>, successMessage: string) {
    startTransition(async () => {
      try {
        await action()
        toast.success(successMessage)
      } catch (error) {
        toast.error(error instanceof Error ? error.message : "Something went wrong.")
      }
    })
  }

  return (
    <Tabs
      defaultValue="general"
      className="min-h-[calc(100svh-var(--header-height)-3rem)] min-w-0 gap-5 rounded-xl bg-card p-4 ring-1 ring-foreground/10 md:p-5"
    >
      <header className="min-w-0">
        <h1 className="text-lg font-medium">Workspace settings</h1>
        <p className="mt-1 truncate text-sm text-muted-foreground">{workspace.name}</p>
      </header>

      <TabsList aria-label="Workspace settings" className="max-w-full">
        <TabsTrigger value="general" className="px-2.5">
          <HexagonIcon />
          General
        </TabsTrigger>
        <TabsTrigger value="users" className="px-2.5">
          <UsersIcon />
          Users
        </TabsTrigger>
        <TabsTrigger value="roles" className="px-2.5">
          <UserCogIcon />
          Roles
        </TabsTrigger>
      </TabsList>

      <div className="min-w-0 flex-1 border-t pt-5">
        <TabsContent value="general" className="flex flex-col gap-6">
          <div className="flex items-center justify-between gap-3">
            <h2 className="font-medium">General</h2>
            <Sheet open={deleteOpen} onOpenChange={setDeleteOpen}>
              <DropdownMenu>
                <DropdownMenuTrigger render={<Button variant="outline" size="icon" />}>
                  <EllipsisIcon />
                  <span className="sr-only">Workspace actions</span>
                </DropdownMenuTrigger>
                <DropdownMenuContent align="end">
                  <SheetTrigger render={<DropdownMenuItem variant="destructive" />}>
                    Delete workspace
                  </SheetTrigger>
                </DropdownMenuContent>
              </DropdownMenu>
              <SheetContent>
                <SheetHeader>
                  <SheetTitle>Delete workspace</SheetTitle>
                  <SheetDescription>
                    This removes the workspace and disconnects every member.
                  </SheetDescription>
                </SheetHeader>
                <SheetFooter>
                  <SheetClose render={<Button variant="outline" />}>Cancel</SheetClose>
                  <Button
                    variant="destructive"
                    disabled={isPending}
                    onClick={() =>
                      startTransition(async () => {
                        try {
                          await runDashboardWorkspaceSettingsAndSidebarAction("deleteWorkspace")
                          router.replace("/dashboard")
                        } catch (error) {
                          toast.error(
                            error instanceof Error ? error.message : "Could not delete workspace."
                          )
                        }
                      })
                    }
                  >
                    Delete workspace
                  </Button>
                </SheetFooter>
              </SheetContent>
            </Sheet>
          </div>

          <form
            className="grid max-w-xl gap-5 rounded-xl border p-4 sm:p-5"
            onSubmit={(event) => {
              event.preventDefault()
              runAction(() => runDashboardWorkspaceSettingsAndSidebarAction("updateWorkspaceName", name), "Workspace updated.")
            }}
          >
            <div className="grid gap-2">
              <Label htmlFor="workspace-name">Workspace Name</Label>
              <Input
                id="workspace-name"
                value={name}
                onChange={(event) => setName(event.target.value)}
                aria-describedby="workspace-id"
                required
              />
            </div>
            <div className="grid gap-1">
              <Label>Workspace ID</Label>
              <code id="workspace-id" className="w-fit max-w-full rounded-md bg-muted px-2 py-1 text-xs break-all text-muted-foreground">
                {workspace.id}
              </code>
            </div>
            <Button type="submit" className="w-fit" disabled={isPending || name === workspace.name}>
              Save
            </Button>
          </form>
        </TabsContent>

        <TabsContent value="users" className="flex flex-col gap-4">
          <div className="flex items-center justify-between gap-3">
            <h2 className="font-medium">Users</h2>
            <Sheet open={inviteOpen} onOpenChange={setInviteOpen}>
              <SheetTrigger render={<Button type="button" variant="outline" />}>
                <PlusIcon />
                Invite member
              </SheetTrigger>
              <SheetContent>
                <SheetHeader>
                  <SheetTitle>Invite member</SheetTitle>
                  <SheetDescription>
                    Add an existing account to this workspace.
                  </SheetDescription>
                </SheetHeader>
                <form
                  className="grid gap-4 px-4"
                  onSubmit={(event) => {
                    event.preventDefault()
                    startTransition(async () => {
                      try {
                        const { error } = await runDashboardWorkspaceSettingsAndSidebarAction("addWorkspaceMember", email, inviteRole)
                        if (error) {
                          toast.error(error)
                          return
                        }
                        setEmail("")
                        setInviteRole(WorkspaceRole.MEMBER)
                        setInviteOpen(false)
                        toast.success("Member added.")
                      } catch (error) {
                        // note: add send mail function later
                        toast.error(error instanceof Error ? error.message : "Could not add member.")
                      }
                    })
                  }}
                >
                  <div className="grid gap-2">
                    <Label htmlFor="member-email">Email</Label>
                    <Input
                      id="member-email"
                      type="email"
                      value={email}
                      onChange={(event) => setEmail(event.target.value)}
                      placeholder="name@company.com"
                      required
                    />
                  </div>
                  <div className="grid gap-2">
                    <Label htmlFor="member-role">Role</Label>
                    <WebsiteCustomDropdown
                      id="member-role"
                      label="Roles"
                      value={inviteRole}
                      onValueChange={(value) => setInviteRole(value as WorkspaceRole)}
                      options={roleEntries.map(([value, role]) => ({ value, label: role.label }))}
                      disabled={isPending}
                    />
                  </div>
                  <Button type="submit" disabled={isPending}>Add member</Button>
                </form>
              </SheetContent>
            </Sheet>
          </div>

          <div className="min-w-0 overflow-hidden rounded-xl border">
            <Table>
              <TableHeader className="bg-muted/60">
                <TableRow>
                  <TableHead className="h-12 pl-4">Email</TableHead>
                  <TableHead>Role</TableHead>
                  <TableHead className="w-12"><span className="sr-only">Actions</span></TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {workspace.users.map((member) => {
                  const isCurrentUser = member.id === currentUserId

                  return (
                    <TableRow key={member.id}>
                      <TableCell className="h-14 pl-4 font-medium">
                        <div className="flex items-center gap-2">
                          <span>{member.email ?? "No email"}</span>
                          {isCurrentUser && <Badge variant="secondary">You</Badge>}
                        </div>
                      </TableCell>
                      <TableCell><Badge variant="secondary">{WORKSPACE_ROLES[member.role]?.label ?? "Member"}</Badge></TableCell>
                      <TableCell className="w-12 text-right">
                        {!isCurrentUser && member.id !== workspace.createdById && (
                          <DropdownMenu>
                            <DropdownMenuTrigger render={<Button variant="ghost" size="icon-sm" />}>
                              <EllipsisIcon />
                              <span className="sr-only">Member actions</span>
                            </DropdownMenuTrigger>
                            <DropdownMenuContent align="end">
                              <DropdownMenuItem
                                variant="destructive"
                                disabled={isPending}
                                onClick={() => runAction(
                                  () => runDashboardWorkspaceSettingsAndSidebarAction("removeWorkspaceMember", member.id),
                                  "Member removed."
                                )}
                              >
                                Remove member
                              </DropdownMenuItem>
                            </DropdownMenuContent>
                          </DropdownMenu>
                        )}
                      </TableCell>
                    </TableRow>
                  )
                })}
              </TableBody>
            </Table>
          </div>
        </TabsContent>

        <TabsContent value="roles" className="flex flex-col gap-4">
          <div className="flex items-center justify-between gap-3">
            <h2 className="font-medium">Roles</h2>
            <Button type="button" variant="outline" disabled><PlusIcon />Add role</Button>
          </div>
          <div className="min-w-0 overflow-hidden rounded-xl border">
            <Table>
              <TableHeader className="bg-muted/60">
                <TableRow>
                  <TableHead className="h-12 pl-4">Role</TableHead>
                  <TableHead>Description</TableHead>
                  <TableHead className="pr-4">Type</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {roleEntries.map(([value, role]) => (
                  <TableRow key={value}>
                    <TableCell className="h-14 pl-4 font-medium">{role.label}</TableCell>
                    <TableCell className="min-w-40 whitespace-normal text-muted-foreground sm:min-w-64">
                      {role.description}
                    </TableCell>
                    <TableCell className="pr-4 text-muted-foreground">{role.type}</TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </div>
        </TabsContent>
      </div>
    </Tabs>
  )
}
