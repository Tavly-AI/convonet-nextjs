"use client"

import {
  Avatar,
  AvatarFallback,
  AvatarImage,
} from "@/components/ui/avatar"
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuGroup,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu"
import {
  SidebarMenu,
  SidebarMenuButton,
  SidebarMenuItem,
  useSidebar,
} from "@/components/ui/sidebar"
import { logout } from "@/lib/auth-logout"
import { Jwt_get_params_and_credentials } from "@/lib/auth-client"
import type { JwtLoginPayload } from "@/app/api/auth/google/route"
import { EllipsisVerticalIcon, Settings2Icon, CreditCardIcon, LogOutIcon } from "lucide-react"
import Link from "next/link"
import { useEffect, useState, useTransition } from "react"

export function NavUser() {
  const { isMobile } = useSidebar()
  const [isLoggingOut, startLogoutTransition] = useTransition()
  const { name, email, initials, google_hosted_picture_url } = jwt_get_current_user_details_on_client()

  function handleLogout() {
    startLogoutTransition(async () => {
      await logout()
    })
  }

  return (
    <SidebarMenu>
      <SidebarMenuItem>
        <DropdownMenu>
          <DropdownMenuTrigger
            render={
              <SidebarMenuButton size="lg" className="aria-expanded:bg-muted" />
            }
          >
            <Avatar className="size-8 rounded-full">
              {google_hosted_picture_url && (<AvatarImage src={google_hosted_picture_url} alt="" referrerPolicy="no-referrer" />)}
              <AvatarFallback className="rounded-full">{initials}</AvatarFallback>
            </Avatar>
            <div className="grid flex-1 text-left text-sm leading-tight">
              <span className="truncate font-medium">{name}</span>
              <span className="truncate text-xs text-foreground/70">
                {email}
              </span>
            </div>
            <EllipsisVerticalIcon className="ml-auto size-4" />
          </DropdownMenuTrigger>
          <DropdownMenuContent
            className="min-w-56"
            side={isMobile ? "bottom" : "right"}
            align="end"
            sideOffset={4}
          >
            <DropdownMenuGroup>
              <DropdownMenuLabel className="p-0 font-normal">
                <div className="flex items-center gap-2 px-1 py-1.5 text-left text-sm">
                  <Avatar className="size-8 rounded-full">
                    {google_hosted_picture_url && (<AvatarImage src={google_hosted_picture_url} alt="" referrerPolicy="no-referrer" />)}
                    <AvatarFallback className="rounded-full">{initials}</AvatarFallback>
                  </Avatar>
                  <div className="grid flex-1 text-left text-sm leading-tight">
                    <span className="truncate font-medium">{name}</span>
                    <span className="truncate text-xs text-muted-foreground">
                      {email}
                    </span>
                  </div>
                </div>
              </DropdownMenuLabel>
            </DropdownMenuGroup>
            <DropdownMenuSeparator />
            <DropdownMenuGroup>
              <DropdownMenuItem render={<Link href="/dashboard/settings/workspace" />}>
                <Settings2Icon />
                Workspace settings
              </DropdownMenuItem>
              <DropdownMenuItem render={<Link href="/dashboard/billing" />}>
                <CreditCardIcon />
                Billing
              </DropdownMenuItem>
            </DropdownMenuGroup>
            <DropdownMenuSeparator />
            <DropdownMenuItem onClick={handleLogout} disabled={isLoggingOut}>
              <LogOutIcon />
              {isLoggingOut ? "Logging out..." : "Log out"}
            </DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>
      </SidebarMenuItem>
    </SidebarMenu>
  )
}


function jwt_get_current_user_details_on_client() {
  const [user, setUser] = useState<JwtLoginPayload | null>(null)

  useEffect(() => {
    let active = true

    async function loadUser() {
      try {
        const credentials = await Jwt_get_params_and_credentials()
        if (active) setUser(credentials)
      } catch {
        if (active) setUser(null)
      }
    }

    void loadUser()

    return () => {
      active = false
    }
  }, [])

  return {
    userId: user?.userId,
    name: user?.name || "Account",
    email: user?.email,
    google_hosted_picture_url: user?.google_hosted_picture_url,
    initials: user?.name?.slice(0, 2).toUpperCase() || "?",
  }
}