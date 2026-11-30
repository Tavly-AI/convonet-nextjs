"use client"

import { useState, useTransition } from "react"
import { toast } from "sonner"
import { buttonVariants } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { webhook_db_saveWorkspaceWebhook } from "../_actions/webhooks_save-workspace-webhook"

export function Webhooks_Dashboard_WebhookSettings({ initialUrl }: { initialUrl: string }) {
  const [url, setUrl] = useState(initialUrl)
  const [savedUrl, setSavedUrl] = useState(initialUrl)
  const [pending, startTransition] = useTransition()

  return (
    <main className="flex min-w-0 flex-1 flex-col p-4 lg:p-6">
      <section aria-labelledby="webhooks-heading" className="flex min-h-[calc(100svh-var(--header-height)-3rem)] min-w-0 flex-col gap-5 rounded-xl bg-card p-4 ring-1 ring-foreground/10 md:p-5">
        <header className="space-y-1">
          <h1 id="webhooks-heading" className="text-lg font-medium">Webhooks</h1>
          <p className="text-sm text-muted-foreground">
            Manage the global webhook URL for this workspace.
          </p>
        </header>

        <form
          className="grid max-w-2xl gap-5"
          onSubmit={(event) => {
            event.preventDefault()
            startTransition(async () => {
              try {
                const result = await webhook_db_saveWorkspaceWebhook(url)
                if ("error" in result && result.error) {
                  toast.error(result.error)
                  return
                }

                if (result.globalWebhookUrl === undefined) return
                setUrl(result.globalWebhookUrl)
                setSavedUrl(result.globalWebhookUrl)
                toast.success(result.globalWebhookUrl ? "Webhook saved." : "Webhook removed.")
              } catch {
                toast.error("Could not save the webhook. Try again.")
              }
            })
          }}
        >
          <div className="grid gap-2">
            <Label htmlFor="workspace-webhook-url">Global webhook URL</Label>
            <Input
              id="workspace-webhook-url"
              type="url"
              value={url}
              placeholder="https://example.com/webhook"
              aria-describedby="workspace-webhook-hint"
              disabled={pending}
              onChange={(event) => setUrl(event.target.value)}
            />
            <p id="workspace-webhook-hint" className="text-sm text-muted-foreground">
              To remove the webhook, clear the URL and save.
            </p>
          </div>
          <div className="flex flex-wrap gap-2">
            <button type="submit" className={buttonVariants()} disabled={pending || url.trim() === savedUrl}>
              {pending ? "Saving…" : "Save"}
            </button>
          </div>
        </form>
      </section>
    </main>
  )
}
