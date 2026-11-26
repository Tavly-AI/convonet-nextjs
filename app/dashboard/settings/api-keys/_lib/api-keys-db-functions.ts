"use server"

import "server-only"

import { randomBytes } from "node:crypto"
import { z } from "zod"
import { Prisma } from "@/generated/prisma/client"
import { getCurrentUserId } from "@/lib/auth"
import { WorkspaceRole } from "@/lib/enums/roles"
import { prisma } from "@/lib/prisma"
import type { ApiKeyTypes } from "./api-keys-global-types"

type KeySettings = ApiKeyTypes["Private"] | ApiKeyTypes["Public"]

type ApiKeyOperation =
  | { action: "create"; settings: KeySettings }
  | { action: "list" }
  | { action: "read"; id: string }
  | { action: "update"; id: string; settings: KeySettings }
  | { action: "delete"; id: string }

const keyFields = {
  id: true,
  name: true,
  type: true,
  preview: true,
  permissions: true,
  domains: true,
  recaptcha: true,
  fraudProtection: true,
  createdAt: true,
} satisfies Prisma.ApiKeySelect

type KeyRecord = Prisma.ApiKeyGetPayload<{ select: typeof keyFields }>

async function api_key_db_functions(operation: Extract<ApiKeyOperation, { action: "create" }>): Promise<{ key: KeyRecord; secret: string }>
async function api_key_db_functions(operation: Extract<ApiKeyOperation, { action: "list" }>): Promise<KeyRecord[]>
async function api_key_db_functions(operation: Extract<ApiKeyOperation, { action: "read" }>): Promise<KeyRecord | null>
async function api_key_db_functions(operation: Extract<ApiKeyOperation, { action: "update" | "delete" }>): Promise<KeyRecord>
async function api_key_db_functions(operation: ApiKeyOperation) {
  const userId = await getCurrentUserId()
  if (!userId) throw new Error("Unauthorized")

  const user = await prisma.user.findUnique({
    where: { id: userId },
    select: { workspaceId: true, role: true },
  })

  if (!user?.workspaceId || user.role !== WorkspaceRole.ADMIN) {
    throw new Error("Only workspace admins can manage API keys.")
  }

  const { workspaceId } = user

  switch (operation.action) {
    case "create": {
      const secret = randomBytes(32).toString("base64url")
      const key = await prisma.apiKey.create({
        data: {
          ...getSettingsData(operation.settings),
          workspaceId,
          type: operation.settings.type,
          key: secret,
          preview: `•••• ${secret.slice(-4)}`,
        },
        select: keyFields,
      })
      return { key, secret }
    }

    case "list":
      return prisma.apiKey.findMany({
        where: { workspaceId },
        orderBy: { createdAt: "desc" },
        select: keyFields,
      })

    case "read":
      return prisma.apiKey.findUnique({
        where: { id: operation.id, workspaceId },
        select: keyFields,
      })

    case "update":
      return prisma.apiKey.update({
        where: { id: operation.id, workspaceId, type: operation.settings.type },
        data: getSettingsData(operation.settings),
        select: keyFields,
      })

    case "delete":
      return prisma.apiKey.delete({
        where: { id: operation.id, workspaceId },
        select: keyFields,
      })
  }
}

const keySettingsSchema = z.discriminatedUnion("type", [
  z.object({
    type: z.literal("PRIVATE"),
    name: z.string().trim().min(1).max(80),
    permissions: z.record(z.string(), z.enum(["No access", "Read", "Edit"])).nullable(),
  }),
  z.object({
    type: z.literal("PUBLIC"),
    name: z.string().trim().min(1).max(80),
    domains: z.array(z.hostname().max(253).includes(".")),
    recaptcha: z.boolean(),
    fraudProtection: z.boolean(),
  }),
])

function getSettingsData(input: KeySettings) {
  const { type, ...settings } = keySettingsSchema.parse(input)
  if ("permissions" in settings) {
    return { ...settings, permissions: settings.permissions ?? Prisma.DbNull }
  }

  return settings
}

export { api_key_db_functions }
