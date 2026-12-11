import { getCurrentWorkspaceId } from "@/app/agents/_lib/helper-actions"
import { saveByobDetails } from "@/app/dashboard/phone-numbers/_lib/setup-byob-modal"
import { Button } from "@/components/ui/button"
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from "@/components/ui/collapsible"
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { prisma } from "@/lib/prisma"
import { ChevronDownIcon } from "lucide-react"
import { ByobSaveActions } from "./byob-save-actions"

type SetupByobModalProps = {
  phoneNumber?: string
}

type TransportType = "tcp" | "udp" | "tls"

export async function SetupByobModal({ phoneNumber }: SetupByobModalProps) {
  const workspaceId = await getCurrentWorkspaceId()

  const existingPhoneNumber = phoneNumber
    ? await prisma.phoneNumber.findFirst({
      where: {
        workspaceId,
        phoneNumber,
      },
      include: {
        config: true,
        sipTrunkConnection: true,
      },
    })
    : null

  async function submitByobDetails(formData: FormData) {
    "use server"

    await saveByobDetails({
      existingPhoneNumber: existingPhoneNumber?.phoneNumber,
      phoneNumber: readString(formData.get("phoneNumber")),
      terminationUri: readString(formData.get("terminationUri")),
      authUsername: readOptionalString(formData.get("authUsername")),
      authPassword: readOptionalString(formData.get("authPassword")),
      transport: normalizeTransport(readString(formData.get("transport"))),
    })
  }

  return (
    <Dialog>
      <DialogTrigger render={<Button variant="outline" className="rounded-t-none" />}>
        Setup BYOB
      </DialogTrigger>

      <DialogContent className="max-h-[calc(100dvh-2rem)] max-w-xl overflow-y-auto p-0">
        <DialogHeader className="border-b px-5 py-4 pr-12">
          <DialogTitle>{existingPhoneNumber ? "Edit SIP trunk" : "Connect a SIP trunk"}</DialogTitle>
          <DialogDescription>
            Connect a phone number from your SIP provider.
          </DialogDescription>
        </DialogHeader>

        <form action={submitByobDetails}>
          <div className="space-y-4 px-5 py-4">
            <div className="space-y-2">
              <div className="flex items-center justify-between gap-3">
                <Label htmlFor="byob-phone-number">Phone Number</Label>
              </div>
              <Input
                id="byob-phone-number"
                name="phoneNumber"
                defaultValue={existingPhoneNumber?.phoneNumber ?? phoneNumber}
                placeholder="Enter phone number"
              />
            </div>

            <div className="space-y-2">
              <Label htmlFor="byob-termination-uri">Outbound termination URI</Label>
              <Input
                id="byob-termination-uri"
                name="terminationUri"
                defaultValue={existingPhoneNumber?.sipTrunkConnection?.terminationUri ?? ""}
                placeholder="Enter your SIP provider’s termination URI"
                required
              />
            </div>

            <div className="grid gap-4 sm:grid-cols-2">
              <div className="space-y-2">
                <Label htmlFor="byob-username">SIP username (optional)</Label>
                <Input
                  id="byob-username"
                  name="authUsername"
                  defaultValue={existingPhoneNumber?.sipTrunkConnection?.authUsername ?? ""}
                />
              </div>

              <div className="space-y-2">
                <Label htmlFor="byob-password">SIP password (optional)</Label>
                <Input
                  id="byob-password"
                  name="authPassword"
                  type="password"
                  defaultValue={existingPhoneNumber?.sipTrunkConnection?.authPassword ?? ""}
                />
              </div>
            </div>

            <div className="space-y-2">
              <Label htmlFor="byob-transport">Outbound transport</Label>
              <Select
                name="transport"
                defaultValue={normalizeTransport(
                  existingPhoneNumber?.sipTrunkConnection?.transport
                )}
              >
                <SelectTrigger id="byob-transport" className="w-full sm:w-36">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="tcp">TCP</SelectItem>
                  <SelectItem value="udp">UDP</SelectItem>
                  <SelectItem value="tls">TLS</SelectItem>
                </SelectContent>
              </Select>
            </div>

            <Collapsible className="rounded-lg border">
              <CollapsibleTrigger
                render={<Button type="button" variant="ghost" className="group h-auto w-full justify-between px-3 py-2.5 text-left" />}
              >
                Our SIP URI for inbound calls
                <ChevronDownIcon className="size-4 text-muted-foreground group-data-panel-open:rotate-180" />
              </CollapsibleTrigger>
              <CollapsibleContent className="space-y-2 border-t px-3 py-3">
                <p className="text-sm text-muted-foreground">
                  Use this URI in your SIP provider’s origination settings.
                </p>
                <code className="block break-all rounded-md border bg-background px-3 py-2 text-xs">
                  sip:1go6ic5899d.sip.livekit.cloud
                </code>
                <p className="text-sm text-muted-foreground">
                  To choose a region, insert its code before <code>.sip.livekit.cloud</code>.
                  For India, use <code className="break-all">sip:1go6ic5899d.india.sip.livekit.cloud</code>.
                  For Europe, replace <code>india</code> with <code>eu</code>.
                </p>
              </CollapsibleContent>
            </Collapsible>
          </div>

          <DialogFooter className="items-end border-t px-5 py-4">
            <ByobSaveActions />
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  )
}

function readString(value: FormDataEntryValue | null) {
  return typeof value === "string" ? value.trim() : ""
}

function readOptionalString(value: FormDataEntryValue | null) {
  const parsed = readString(value)
  return parsed || null
}

function normalizeTransport(value?: string | null): TransportType {
  return value === "udp" || value === "tls" ? value : "tcp"
}
