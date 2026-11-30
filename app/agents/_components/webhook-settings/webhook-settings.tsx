"use client"

import * as React from "react"
import { ExternalLinkIcon, SendIcon } from "lucide-react"
import { useSearchParams } from "next/navigation"

import type {
  WebhookEvent,
  WebhookSettings as WebhookSettingsConfig,
} from "@/app/agents/_lib/session-storage/agent-session"
import {
  DEFAULT_WEBHOOK_SETTINGS,
  getWebhookSettings,
  writeWebhookSettings,
} from "@/app/agents/_lib/session-storage/agent-session"
import { OptionGrid } from "@/app/agents/_components/shared/option-grid"
import { isChatAgentSession } from "@/app/agents/_components/main/agent-session-start-speaker"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Slider } from "@/components/ui/slider"
import { Field } from "../functions/general-tool-form"
import { Section } from "../speech-settings/speech-settings"
import { COMPANY_NAME } from "@/lib/constants"

const WEBHOOK_EVENTS: { value: WebhookEvent; label: string; description: string }[] = [
  {
    value: "call_started",
    label: "Call Started",
    description: "Receive an event when a call begins.",
  },
  {
    value: "call_ended",
    label: "Call Ended",
    description: "Receive an event when a call finishes.",
  },
  {
    value: "call_analyzed",
    label: "Call Analyzed",
    description: "Receive post-call analysis results.",
  },
  {
    value: "chat_started",
    label: "Chat Started",
    description: "Receive an event when a chat begins.",
  },
  {
    value: "chat_ended",
    label: "Chat Ended",
    description: "Receive an event when a chat finishes.",
  },
  {
    value: "chat_analyzed",
    label: "Chat Analyzed",
    description: "Receive post-chat analysis results.",
  },
  {
    value: "transcript_updated",
    label: "Transcript Updated",
    description: "Receive transcript updates during a call or chat.",
  },
  {
    value: "transfer_started",
    label: "Transfer Started",
    description: "Receive an event when call transfer starts.",
  },
  {
    value: "transfer_bridged",
    label: "Transfer Bridged",
    description: "Receive an event when transfer connects.",
  },
  {
    value: "transfer_cancelled",
    label: "Transfer Cancelled",
    description: "Receive an event when transfer is cancelled.",
  },
  {
    value: "transfer_ended",
    label: "Transfer Ended",
    description: "Receive an event when transfer ends.",
  },
]

export function WebhookSettings() {
  const searchParams = useSearchParams()
  const isChat = isChatAgentSession(searchParams)
  const webhookEvents = isChat ? WEBHOOK_EVENTS.filter(({ value }) => value === "transcript_updated" || value.startsWith("chat_")) : WEBHOOK_EVENTS

  const [settings, setSettings] = React.useState<WebhookSettingsConfig>(() => {
    const storedSettings = getWebhookSettings()

    return {
      ...DEFAULT_WEBHOOK_SETTINGS,
      ...storedSettings,
      webhook_events: Array.isArray(storedSettings.webhook_events)
        ? storedSettings.webhook_events as WebhookEvent[]
        : DEFAULT_WEBHOOK_SETTINGS.webhook_events,
    }
  })

  function updateSettings(patch: Partial<WebhookSettingsConfig>) {
    const nextSettings = { ...settings, ...patch }

    setSettings(nextSettings)
    writeWebhookSettings(patch)
  }

  function toggleEvent(event: WebhookEvent, checked: boolean) {
    updateSettings({
      webhook_events: checked
        ? [...settings.webhook_events, event]
        : settings.webhook_events.filter((currentEvent) => currentEvent !== event),
    })
  }

  return (
    <div className="space-y-8 border-t px-5 py-6 bg-gray-400/10 rounded-3xl">
      <Section
        title="Agent Level Webhook URL"
        description={`Webhook URL to receive events from ${COMPANY_NAME}.`}
      >
        <div className="grid gap-3">
          <Field label="">
            <div className="flex gap-2">
              <Input
                type="url"
                value={settings.webhook_url ?? ""}
                onChange={(event) => {
                  const value = event.target.value.trim()

                  updateSettings({ webhook_url: value || null })
                }}
                placeholder="https://webhook-url-here"
                className="bg-background"
              />
              <Button
                type="button"
                variant="outline"
                disabled
                title="Webhook test endpoint is not configured"
              >
                <SendIcon data-icon="inline-start" />
                Test
              </Button>
            </div>
          </Field>
          <a
            href="#"
            className="inline-flex w-fit items-center gap-1 text-xs text-muted-foreground underline-offset-4 hover:underline"
          >
            Learn more
            <ExternalLinkIcon className="size-3" />
          </a>
        </div>
      </Section>

      <Section
        title="Webhook Timeout"
        description="Set the maximum time to wait for a webhook response before timing out."
      >
        <DurationSlider
          value={settings.webhook_timeout_ms}
          min={1000}
          max={30000}
          step={1000}
          onChange={(webhook_timeout_ms) => updateSettings({ webhook_timeout_ms })}
        />
      </Section>


      <Section
        title="Webhook Events"
        description="Choose which events this webhook should receive."
      >
        <OptionGrid
          options={webhookEvents}
          values={settings.webhook_events}
          onToggle={toggleEvent}
        />
      </Section>
    </div>
  )
}

function DurationSlider({
  value,
  min,
  max,
  step,
  onChange,
}: {
  value: number
  min: number
  max: number
  step: number
  onChange: (value: number) => void
}) {
  return (
    <div className="space-y-3">
      <div className="flex items-start justify-between gap-3">
        <Label className="text-sm leading-normal">Timeout</Label>
        <Badge variant="secondary" className="shrink-0 font-mono">
          {formatSeconds(value)}
        </Badge>
      </div>
      <Slider
        value={value}
        min={min}
        max={max}
        step={step}
        onValueChange={(nextValue) => {
          const numberValue = Array.isArray(nextValue) ? nextValue[0] : nextValue
          onChange(numberValue)
        }}
      />
      <div className="flex justify-between text-xs text-muted-foreground">
        <span>{formatSeconds(min)}</span>
        <span>{formatSeconds(max)}</span>
      </div>
    </div>
  )
}

function formatSeconds(value: number) {
  return `${formatNumber(value / 1000)} s`
}

function formatNumber(value: number) {
  return Number.isInteger(value) ? String(value) : value.toFixed(1)
}
