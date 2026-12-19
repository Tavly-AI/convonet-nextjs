import { z } from "zod"
import { startOutboundTestCall } from "@/app/dashboard/phone-numbers/_lib/outbound-call-actions"
import { INTERNATION_PHONE_NUMBER_SCHEMA } from "@/lib/constants"

export const maxDuration = 360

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
    const call = await startOutboundTestCall({ ...input.data, privateApiKey })
    if ("error" in call) { return Response.json({ error: call.error }, { status: "status" in call ? call.status : 422 }) }

    return Response.json(call, { status: 201 })
  } catch {
    return Response.json({ error: "Failed to create the outbound call." }, { status: 500 })
  }
}
