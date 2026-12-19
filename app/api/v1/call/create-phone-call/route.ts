import { z } from "zod"
import { startOutboundTestCall } from "@/app/dashboard/phone-numbers/_lib/outbound-call-actions"
import { INTERNATION_PHONE_NUMBER_SCHEMA } from "@/lib/constants"
import { prisma } from "@/lib/prisma"

export const maxDuration = 300

const schema = z.object({
  phoneNumberId: z.string().trim().min(1),
  destinationNumber: INTERNATION_PHONE_NUMBER_SCHEMA,
})

export async function POST(request: Request) {
  const privateApiKey = /^Bearer\s+([^\s,]+)$/i.exec(request.headers.get("authorization") ?? "")?.[1]
  if (!privateApiKey) { return Response.json({ error: "A private API key is required." }, { status: 401 }) }

  const input = schema.safeParse(await request.json().catch(() => null))
  if (!input.success) { return Response.json({ error: "Provide phoneNumberId and an international destinationNumber." }, { status: 400 }) }

  try {
    const workspaceId = await checkWorkspacePrivateApiKey(privateApiKey)
    const phoneNumberId = await checkPhoneNumberInWorkspace(workspaceId, input.data.phoneNumberId)
    const call = await startOutboundTestCall({ phoneNumberId, destinationNumber: input.data.destinationNumber, workspaceId })

    return "error" in call ? Response.json({ error: call.error }, { status: 422 }) : Response.json(call, { status: 201 })
  } catch (error) {
    if (error instanceof Response) return error
    return Response.json({ error: "Failed to create the outbound call." }, { status: 500 })
  }
}

async function checkWorkspacePrivateApiKey(privateApiKey: string) {
  const key = await prisma.apiKey.findUnique({
    where: { key: privateApiKey, type: "PRIVATE" },
    select: { workspaceId: true },
  })
  if (!key) throw Response.json({ error: "A private API key is required." }, { status: 401 })
  return key.workspaceId
}

async function checkPhoneNumberInWorkspace(workspaceId: string, phoneNumberId: string) {
  const phoneNumber = await prisma.phoneNumber.findFirst({
    where: {
      workspaceId,
      ...(phoneNumberId.startsWith("+") ? { phoneNumber: phoneNumberId } : { id: phoneNumberId }),
    },
    select: { id: true },
  })
  if (!phoneNumber) throw Response.json({ error: "No matching phone number exists in this workspace." }, { status: 404 })
  return phoneNumber.id
}
