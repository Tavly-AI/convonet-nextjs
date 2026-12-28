"use client"

import * as React from "react"
import { CirclePlusIcon } from "lucide-react"
import { toast } from "sonner"

import { WebsiteCustomDropdown } from "@/components/custom/website-custom-dropdown"
import { WebsiteCustomToggleSwitch } from "@/components/custom/website-custom-toggle-switch"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Textarea } from "@/components/ui/textarea"
import { KeyValueEditor } from "@/app/agents/_components/shared/key-value-editor"
import type {
  ExecutionMessageFields,
  KeyValue,
  TransferCallTool,
  TransferHandoffOption,
  TransferHoldMusic,
  TransferMode,
} from "@/app/agents/_lib/functions/general-tools"
import { createAgent, createConversationalFlowAgent } from "@/app/agents/actions"
import { CreateAgentTypeModal } from "@/app/dashboard/agents/_components/create-chat-agent-modal"
import { Section } from "../speech-settings/speech-settings"
import { AGENT_CHANNELS, COMPANY_NAME } from "@/lib/constants"
import { general_tool_transfer_call_get_is_transfer_agents } from "./transfer-call-tool-server-actions"

export function TransferCallForm({
  value,
  onChange,
}: {
  value: TransferCallTool
  onChange: (value: TransferCallTool) => void
}) {


  return (
    <>
      <Section title="Transfer destination">
        <TransferDestinationFields value={value} onChange={onChange} />
      </Section>

      <Section title="Transfer behavior">
        <div className="space-y-4">
          <Field label="Transfer type">
            <WebsiteCustomDropdown
              value={value.transfer_option.type}
              onValueChange={(type) => { onChange({ ...value, transfer_option: createTransferOption(type as TransferMode), }) }}
              options={[
                { value: "cold_transfer", label: "Cold transfer" },
                { value: "warm_transfer", label: "Warm transfer" },
                { value: "agentic_warm_transfer", label: "Agentic warm transfer" },
              ]}
            />
          </Field>

          <div className="grid gap-4 sm:grid-cols-2">
            <TransferCallerFields value={value} onChange={onChange} />
          </div>

          {value.transfer_option.type === "cold_transfer" && (<ColdTransferFields value={value} onChange={onChange} />)}
          {value.transfer_option.type === "warm_transfer" && (<StandardWarmTransferFields value={value} onChange={onChange} />)}
          {value.transfer_option.type === "agentic_warm_transfer" && (<AgenticWarmTransferFields value={value} onChange={onChange} />)}
        </div>
      </Section>

      <Section title="During Transfer Call">
        <DuringTransferFields value={value} onChange={onChange} />
      </Section>

      <Section title="Custom SIP headers">
        <KeyValueEditor
          value={Array.isArray(value.custom_sip_headers) ? value.custom_sip_headers : Object.entries(value.custom_sip_headers ?? {}).map(([key, headerValue]) => ({ key, value: headerValue, }))}
          onChange={(headers) => onChange({ ...value, custom_sip_headers: Object.fromEntries(headers.map(({ key, value: headerValue }) => [key, headerValue]),), })}
          keyPlaceholder="X-Department"
          valuePlaceholder="billing"
        />
      </Section>

      <Section title="Conversation behavior">
        <ExecutionMessageForm value={value} onChange={onChange} />
      </Section>
    </>
  )
}

function createTransferOption(type: TransferMode): TransferCallTool["transfer_option"] {
  if (type === "warm_transfer") {
    return {
      type,
      agent_detection_timeout_ms: 30000,
      enable_bridge_audio_cue: true,
      on_hold_music: "ringtone",
      opt_out_human_detection: false,
      private_handoff_option: null,
      public_handoff_option: null,
      show_transferee_as_caller: false,
      transfer_ring_duration_ms: 30000,
    }
  }

  if (type === "agentic_warm_transfer") {
    return {
      type,
      agentic_transfer_config: {
        action_on_timeout: "cancel_transfer",
        transfer_agent: {
          agent_id: "",
          agent_version: "",
        },
        transfer_timeout_ms: 30000,
      },
      enable_bridge_audio_cue: true,
      on_hold_music: "ringtone",
      public_handoff_option: null,
      show_transferee_as_caller: false,
      transfer_ring_duration_ms: 30000,
    }
  }

  return {
    type,
    cold_transfer_mode: "sip_invite",
    on_hold_music: "ringtone",
    show_transferee_as_caller: false,
    transfer_ring_duration_ms: 30000,
  }
}

type TransferFieldsProps = React.ComponentProps<typeof TransferCallForm>
type TransferOption = TransferCallTool["transfer_option"]

function ColdTransferFields({ value, onChange }: TransferFieldsProps) {
  const option = value.transfer_option
  if (option.type !== "cold_transfer") return null

  const setOption = (patch: Partial<Extract<TransferOption, { type: "cold_transfer" }>>) =>
    onChange({ ...value, transfer_option: { ...option, ...patch } })

  return (
    <div className="space-y-4 rounded-lg border bg-muted/20 p-4">
      <Field label="Cold transfer mode">
        <WebsiteCustomDropdown
          value={option.cold_transfer_mode ?? "sip_invite"}
          onValueChange={(method) => { if (method === "sip_invite" || method === "sip_refer") { setOption({ cold_transfer_mode: method }) } }}
          options={[
            { value: "sip_invite", label: "SIP INVITE" },
            { value: "sip_refer", label: "SIP REFER" },
          ]}
        />
      </Field>
    </div>
  )
}

function StandardWarmTransferFields({ value, onChange }: TransferFieldsProps) {
  const option = value.transfer_option
  if (option.type !== "warm_transfer") return null

  const setOption = (patch: Partial<typeof option>) =>
    onChange({ ...value, transfer_option: { ...option, ...patch } })

  return (
    <div className="space-y-4 rounded-lg border bg-muted/20 p-4">
      <div className="grid gap-4 sm:grid-cols-2">
        <NumberField
          label="Transfer timeout (ms)"
          value={option.agent_detection_timeout_ms ?? 30000}
          onChange={(agent_detection_timeout_ms) =>
            setOption({ agent_detection_timeout_ms })
          }
        />
      </div>

      <ToggleRow
        label="Navigate IVR"
        description="Let the agent navigate an automated phone menu."
        checked={Boolean(option.ivr_option)}
        onCheckedChange={(enabled) => {
          if (enabled) {
            setOption({ ivr_option: { type: "prompt", prompt: "" } })
          } else {
            const nextOption = { ...option }
            delete nextOption.ivr_option
            onChange({ ...value, transfer_option: nextOption })
          }
        }}
      />

      {option.ivr_option && (
        <Field label="IVR navigation prompt">
          <Textarea
            value={option.ivr_option.prompt ?? ""}
            onChange={(event) =>
              setOption({
                ivr_option: { type: "prompt", prompt: event.target.value },
              })
            }
            placeholder="Guide the agent through the IVR menu before human detection."
          />
        </Field>
      )}

      <ToggleRow
        label="Skip human detection"
        description="Bridge without waiting to detect a human agent."
        checked={option.opt_out_human_detection ?? false}
        onCheckedChange={(opt_out_human_detection) =>
          setOption({ opt_out_human_detection })
        }
      />

      <HandoffOptionField
        label="Private handoff"
        value={option.private_handoff_option ?? null}
        onChange={(private_handoff_option) => setOption({ private_handoff_option })}
      />

      <ToggleRow
        label="Bridge audio cue"
        description="Play an audio cue when bridging the call."
        checked={option.enable_bridge_audio_cue ?? true}
        onCheckedChange={(enable_bridge_audio_cue) =>
          setOption({ enable_bridge_audio_cue })
        }
      />

      <HandoffOptionField
        label="Public handoff"
        value={option.public_handoff_option ?? null}
        onChange={(public_handoff_option) => setOption({ public_handoff_option })}
      />
    </div>
  )
}

function AgenticWarmTransferFields({ value, onChange }: TransferFieldsProps) {
  const [transferAgents, setTransferAgents] = React.useState<Awaited<ReturnType<typeof general_tool_transfer_call_get_is_transfer_agents>> | "loading" | "error">("loading")
  const transferAgentId = React.useId()
  const [transferAgentsRevision, setTransferAgentsRevision] = React.useState(0)

  React.useEffect(() => {
    let active = true
    general_tool_transfer_call_get_is_transfer_agents().then((agents) => { if (active) setTransferAgents(agents) }, () => { if (active) setTransferAgents("error") },)
    return () => { active = false }
  }, [transferAgentsRevision])

  const option = value.transfer_option
  if (option.type !== "agentic_warm_transfer") return null

  const config = option.agentic_transfer_config
  const agent = config.transfer_agent

  const agentOptions = Array.isArray(transferAgents) ? transferAgents.map(({ id, name }) => ({ value: id, label: name })) : []
  const agentStatus = transferAgents === "loading" ? "Loading transfer agents…" : transferAgents === "error" ? "Could not load transfer agents" : agentOptions.length === 0 ? "No transfer agents in this workspace" : undefined

  const setOption = (patch: Partial<typeof option>) =>
    onChange({ ...value, transfer_option: { ...option, ...patch } })

  const setConfig = (patch: Partial<typeof config>) =>
    setOption({ agentic_transfer_config: { ...config, ...patch } })

  return (
    <div className="space-y-4 rounded-lg border bg-muted/20 p-4">
      <div className="grid gap-4 sm:grid-cols-2">
        <NumberField
          label="Transfer timeout (ms)"
          value={config.transfer_timeout_ms ?? 30000}
          onChange={(transfer_timeout_ms) => setConfig({ transfer_timeout_ms })}
        />
      </div>

      <div className="grid gap-4 sm:grid-cols-2">
        <div className="space-y-2">
          <Label htmlFor={transferAgentId}>Transfer agent</Label>
          <div className="flex items-center gap-2">
            <div className="min-w-0 flex-1">
              <WebsiteCustomDropdown
                id={transferAgentId}
                label="Transfer agents"
                value={agent?.agent_id ?? ""}
                options={agentOptions}
                disabled={agentOptions.length === 0}
                placeholder={agent?.agent_id || agentStatus || "Select a transfer agent"}
                onValueChange={(agentId) => {
                  if (agentId === agent?.agent_id || !agentOptions.some(({ value }) => value === agentId)) return
                  setConfig({ transfer_agent: { agent_id: agentId, agent_version: "" } })
                }}
              />
            </div>
            <CreateTransferAgent onCreated={() => setTransferAgentsRevision((revision) => revision + 1)} />
          </div>
          {agent?.agent_id && agentStatus && (
            <p className="text-sm text-muted-foreground">{agentStatus}</p>
          )}
        </div>

        <Field label="Transfer agent version">
          <Input
            value={String(agent?.agent_version ?? "")}
            onChange={(event) =>
              setConfig({
                transfer_agent: {
                  agent_id: agent?.agent_id ?? "",
                  agent_version: event.target.value,
                },
              })
            }
            placeholder="1"
          />
        </Field>

        <Field label="Action on timeout">
          <WebsiteCustomDropdown
            value={config.action_on_timeout ?? "cancel_transfer"}
            onValueChange={(action) => {
              if (action === "cancel_transfer" || action === "bridge_transfer") {
                setConfig({ action_on_timeout: action })
              }
            }}
            options={[
              { value: "cancel_transfer", label: "Cancel transfer" },
              { value: "bridge_transfer", label: "Bridge transfer" },
            ]}
          />
        </Field>
      </div>

      <ToggleRow
        label="Bridge audio cue"
        description="Play an audio cue when bridging the call."
        checked={option.enable_bridge_audio_cue ?? true}
        onCheckedChange={(enable_bridge_audio_cue) =>
          setOption({ enable_bridge_audio_cue })
        }
      />

      <HandoffOptionField
        label="Public handoff"
        value={option.public_handoff_option ?? null}
        onChange={(public_handoff_option) => setOption({ public_handoff_option })}
      />
    </div>
  )
}

function HandoffOptionField({
  label,
  value,
  onChange,
}: {
  label: string
  value: TransferHandoffOption | null
  onChange: (value: TransferHandoffOption | null) => void
}) {
  const mode = value?.type ?? "none"

  return (
    <div className="space-y-3 rounded-lg border bg-background p-4">
      <Field label={label}>
        <WebsiteCustomDropdown
          value={mode}
          onValueChange={(nextMode) => {
            if (nextMode === "none") onChange(null)
            if (nextMode === "prompt") onChange({ type: "prompt", prompt: "" })
            if (nextMode === "static_message") onChange({ type: "static_message", message: "" })
          }}
          options={[
            { value: "none", label: "None" },
            { value: "prompt", label: "Prompt" },
            { value: "static_message", label: "Static message" },
          ]}
        />
      </Field>
      {value?.type === "prompt" && (
        <Textarea
          value={value.prompt}
          onChange={(event) => onChange({ ...value, prompt: event.target.value })}
          placeholder="Prompt for the handoff message."
        />
      )}
      {value?.type === "static_message" && (
        <Textarea
          value={value.message}
          onChange={(event) => onChange({ ...value, message: event.target.value })}
          placeholder="Message to say during handoff."
        />
      )}
    </div>
  )
}

function ExecutionMessageForm<T extends ExecutionMessageFields>({
  value,
  onChange,
}: {
  value: T
  onChange: (value: T) => void
}) {
  return (
    <div className="space-y-4">
      <ToggleRow
        label="Talk while running"
        description="Say something when this tool is called."
        checked={value.speak_during_execution ?? false}
        onCheckedChange={(speak_during_execution) =>
          onChange({ ...value, speak_during_execution })
        }
      />
      {value.speak_during_execution && (
        <div className="grid gap-4 rounded-lg border bg-muted/20 p-4 sm:grid-cols-[10rem_1fr]">
          <Field label="Message type">
            <WebsiteCustomDropdown
              value={value.execution_message_type ?? "prompt"}
              onValueChange={(execution_message_type) =>
                onChange({
                  ...value,
                  execution_message_type: execution_message_type as ExecutionMessageFields["execution_message_type"],
                })
              }
              options={[
                { value: "prompt", label: "Prompt" },
                { value: "static_text", label: "Static sentence" },
              ]}
            />
          </Field>
          <Field label="Message">
            <Textarea
              value={value.execution_message_description ?? ""}
              onChange={(event) =>
                onChange({
                  ...value,
                  execution_message_description: event.target.value,
                })
              }
              placeholder="Let me connect you now."
            />
          </Field>
        </div>
      )}
    </div>
  )
}

function Field({
  label,
  children,
}: {
  label: string
  children: React.ReactNode
}) {
  return (
    <div className="space-y-2">
      <Label>{label}</Label>
      {children}
    </div>
  )
}

function NumberField({
  label,
  value,
  min = 0,
  max,
  onChange,
}: {
  label: string
  value: number
  min?: number
  max?: number
  onChange: (value: number) => void
}) {
  return (
    <Field label={label}>
      <Input
        type="number"
        min={min}
        max={max}
        value={value}
        onChange={(event) => onChange(Number(event.target.value))}
      />
    </Field>
  )
}

function ToggleRow({
  label,
  description,
  checked,
  onCheckedChange,
}: {
  label: string
  description?: string
  checked: boolean
  onCheckedChange: (checked: boolean) => void
}) {
  const id = React.useId()
  const descriptionId = description ? `${id}-description` : undefined

  return (
    <div className="flex items-start gap-3 rounded-lg border p-3">
      <WebsiteCustomToggleSwitch
        id={id}
        label={label}
        aria-describedby={descriptionId}
        checked={checked}
        onChange={(event) => onCheckedChange(event.currentTarget.checked)}
      />
      <label htmlFor={id} className="grid flex-1 cursor-pointer gap-1 text-sm">
        <span className="font-medium">{label}</span>
        {description && (
          <span id={descriptionId} className="text-muted-foreground">{description}</span>
        )}
      </label>
    </div>
  )
}

function TransferDestinationFields({ value, onChange }: TransferFieldsProps) {
  const destination = value.transfer_destination
  const rawInputId = React.useId()

  const setDestination = (
    transfer_destination: TransferCallTool["transfer_destination"],
  ) => onChange({ ...value, transfer_destination })

  return (
    <div className="grid gap-4 sm:grid-cols-2">
      <Field label="Destination type">
        <WebsiteCustomDropdown
          value={destination.type}
          onValueChange={(type) =>
            setDestination(
              type === "inferred"
                ? { type: "inferred", prompt: "" }
                : { type: "predefined", number: "", extension: "" },
            )
          }
          options={[
            { value: "predefined", label: "Static destination" },
            { value: "inferred", label: "Inferred by prompt" },
          ]}
        />
      </Field>

      {destination.type === "predefined" ? (
        <>
          <Field label="Phone number or SIP URI">
            <Input
              value={destination.number}
              onChange={(event) =>
                setDestination({
                  ...destination,
                  number: event.target.value,
                })
              }
              placeholder="+14155551234 or {{transfer_number}}"
            />
          </Field>

          <Field label="Extension digits">
            <Input
              value={destination.extension ?? ""}
              onChange={(event) =>
                setDestination({
                  ...destination,
                  extension: event.target.value,
                })
              }
              placeholder="123# or {{extension}}"
            />
          </Field>
        </>
      ) : (
        <div className="sm:col-span-2">
          <Field label="Inference prompt">
            <Textarea
              value={destination.prompt}
              onChange={(event) =>
                setDestination({
                  ...destination,
                  prompt: event.target.value,
                })
              }
              placeholder="Infer the best transfer number from the caller's reason and available dynamic variables."
            />
          </Field>
        </div>
      )}

      <div className="space-y-2">
        <Label htmlFor={rawInputId}>Keep raw input</Label>
        <WebsiteCustomDropdown
          id={rawInputId}
          value={value.ignore_e164_validation ? "yes" : "no"}
          options={[
            { value: "no", label: "No" },
            { value: "yes", label: "Yes" },
          ]}
          onValueChange={(selection) => onChange({ ...value, ignore_e164_validation: selection === "yes" })}
        />
      </div>
    </div>
  )
}

function TransferCallerFields({ value, onChange }: TransferFieldsProps) {
  const option = value.transfer_option

  const setOption = (patch: {
    show_transferee_as_caller?: boolean
  }) => onChange({ ...value, transfer_option: { ...option, ...patch } })

  return (
    <div className="grid gap-4 sm:grid-cols-2">
      <Field label="Displayed caller ID">
        <WebsiteCustomDropdown
          value={option.show_transferee_as_caller ? "user" : "agent"}
          onValueChange={(caller) =>
            setOption({ show_transferee_as_caller: caller === "user" })
          }
          options={[
            { value: "agent", label: `${COMPANY_NAME} agent's number` },
            { value: "user", label: "User's number" },
          ]}
        />
      </Field>
    </div>
  )
}

function DuringTransferFields({ value, onChange }: TransferFieldsProps) {
  const option = value.transfer_option

  const setOption = (patch: Pick<TransferOption,
    "on_hold_music" | "custom_on_hold_music_asset_id" | "transfer_ring_duration_ms"
  >) => onChange({ ...value, transfer_option: { ...option, ...patch } })

  return (
    <div className="grid gap-4 sm:grid-cols-2">
      <Field label="On-hold Music">
        <WebsiteCustomDropdown
          value={option.on_hold_music ?? "ringtone"}
          onValueChange={(music) =>
            setOption({ on_hold_music: music as TransferHoldMusic })
          }
          options={[
            { value: "ringtone", label: "Ringtone" },
            { value: "relaxing_sound", label: "Relaxing sound" },
            { value: "uplifting_beats", label: "Uplifting beats" },
            { value: "none", label: "None" },
            { value: "custom", label: "Custom asset" },
          ]}
        />
      </Field>

      {option.on_hold_music === "custom" && (
        <Field label="Hold music file path">
          <Input
            value={option.custom_on_hold_music_asset_id ?? ""}
            onChange={(event) =>
              setOption({ custom_on_hold_music_asset_id: event.target.value })
            }
            placeholder="assets/transfer-call-hold-audios/custom.wav"
          />
        </Field>
      )}

      <NumberField
        label="Transfer Ring Duration (ms)"
        value={option.transfer_ring_duration_ms ?? 30000}
        onChange={(transfer_ring_duration_ms) =>
          setOption({ transfer_ring_duration_ms })
        }
      />
    </div>
  )
}

async function createTransferAgent(agentType: "single_prompt" | "conversational_flow") {

  const editorTab = window.open("about:blank", "_blank")
  if (!editorTab) {
    toast.error("Allow pop-ups to open the transfer agent editor.")
    return false
  }

  editorTab.opener = null

  try {
    let editorUrl: string | undefined

    if (agentType === "conversational_flow") {
      const flow = await createConversationalFlowAgent({ name: "Untitled Agent", channel: AGENT_CHANNELS.VOICE, config: {}, llmConfig: {}, is_transfer_agent: true, })
      const params = new URLSearchParams({ agentId: flow.agentId, conversationalFlowId: flow.conversationalFlowId, channel: AGENT_CHANNELS.VOICE, agentType, })
      editorUrl = `/agents-conversational-flow?${params.toString()}`
    }

    if (agentType === "single_prompt") {
      const agent = await createAgent({ name: "Untitled Agent", channel: AGENT_CHANNELS.VOICE, config: {}, llmConfig: {}, is_transfer_agent: true, })
      const params = new URLSearchParams({ agentId: agent.id, channel: AGENT_CHANNELS.VOICE, agentType, })
      editorUrl = `/agents?${params.toString()}`
    }

    if (!editorUrl) throw new Error("Unsupported transfer agent type.")

    if (editorTab.closed) {
      toast.success("Transfer agent created.", { action: { label: "Open editor", onClick: () => window.open(editorUrl, "_blank", "noopener,noreferrer"), }, })
      return true
    }

    editorTab.location.replace(editorUrl)
    return true
  } catch (error) {
    editorTab.close()
    toast.error(error instanceof Error ? error.message : "Failed to create transfer agent.")
    return false
  }
}

function CreateTransferAgent({ onCreated }: { onCreated: () => void }) {
  const [createAgentOpen, setCreateAgentOpen] = React.useState(false)

  return (
    <>
      <Button
        type="button"
        variant="outline"
        size="icon"
        aria-label="Create transfer agent"
        title="Create transfer agent"
        onClick={() => setCreateAgentOpen(true)}
      >
        <CirclePlusIcon aria-hidden="true" />
      </Button>

      <CreateAgentTypeModal
        open={createAgentOpen}
        onOpenChange={setCreateAgentOpen}
        title="Create transfer agent"
        description="Choose an agent type to open a blank voice agent in a new tab."
        onCreate={async (agentType) => {
          if (await createTransferAgent(agentType)) {
            setCreateAgentOpen(false)
            onCreated()
          }
        }}
      />
    </>
  )
}
