"use client"

import * as React from "react"
import { useSearchParams } from "next/navigation"
import {
  ArrowRightLeftIcon,
  BracesIcon,
  CalendarCheckIcon,
  CalendarDaysIcon,
  Code2Icon,
  FileInputIcon,
  HashIcon,
  MessageSquareTextIcon,
  MoreHorizontalIcon,
  PhoneOffIcon,
  Repeat2Icon,
  Trash2Icon,
} from "lucide-react"

import { Button } from "@/components/ui/button"
import { WebsiteCustomDropdown } from "@/components/custom/website-custom-dropdown"
import { WebsiteCustomToggleSwitch } from "@/components/custom/website-custom-toggle-switch"
import { Input } from "@/components/ui/input"
import { KeyValueEditor } from "@/app/agents/_components/shared/key-value-editor"
import { Label } from "@/components/ui/label"
import { Textarea } from "@/components/ui/textarea"
import { Section } from "../speech-settings/speech-settings"
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog"
import type {
  AgentSwapTool,
  BookAppointmentCalTool,
  CheckAvailabilityCalTool,
  CodeTool,
  CustomFunctionTool,
  EndCallTool,
  ExtractDynamicVariable,
  ExtractDynamicVariableTool,
  FunctionParameter,
  GeneralTool,
  PressDigitTool,
  SendSMSTool,
  TransferCallTool,
  TransferHandoffOption,
  TransferHoldMusic,
} from "@/app/agents/_lib/functions/general-tools"
import {
  getGeneralTools,
  writeGeneralTools,
} from "@/app/agents/_lib/session-storage/agent-session"
import { GeneralToolForm } from "./general-tool-form"
import { general_tool_agent_swap_get_agents } from "./transfer-call-tool-server-actions"
import { isChatAgentSession } from "../main/agent-session-start-speaker"
import { AGENT_CHANNELS } from "@/lib/constants"

function EndCallForm({
  value,
  onChange,
}: {
  value: EndCallTool
  onChange: (value: EndCallTool) => void
}) {
  const id = React.useId()
  const update = (patch: Partial<EndCallTool>) => onChange({ ...value, ...patch })

  return (
    <div className="space-y-6">
      <div className="grid gap-4 sm:grid-cols-2">
        <div className="space-y-2">
          <Label htmlFor={`${id}-name`}>Name</Label>
          <Input id={`${id}-name`} value={value.name}
            onChange={(event) => update({ name: event.target.value })}
            placeholder="function_name"
          />
        </div>
        <div className="space-y-2 sm:col-span-2">
          <Label htmlFor={`${id}-description`}>Description</Label>
          <Textarea id={`${id}-description`} value={value.description}
            onChange={(event) => update({ description: event.target.value })}
            placeholder="Explain exactly when the agent should use this function."
          />
        </div>
      </div>

      <Section title="Conversation behavior">
        <div className="space-y-4">
          <div className="flex items-start gap-3 rounded-lg border p-3">
            <WebsiteCustomToggleSwitch
              id={id}
              label="Talk while running"
              aria-describedby={`${id}-help`}
              checked={value.speak_during_execution ?? false}
              onChange={(event) => update({ speak_during_execution: event.currentTarget.checked })}
            />
            <label htmlFor={id} className="grid flex-1 cursor-pointer gap-1 text-sm">
              <span className="font-medium">Talk while running</span>
              <span id={`${id}-help`} className="text-muted-foreground">Say something before ending the call.</span>
            </label>
          </div>
          {value.speak_during_execution && (
            <div className="grid gap-4 rounded-lg border bg-muted/20 p-4 sm:grid-cols-[10rem_1fr]">
              <div className="space-y-2">
                <Label htmlFor={`${id}-message-type`}>Message type</Label>
                <WebsiteCustomDropdown
                  id={`${id}-message-type`}
                  value={value.execution_message_type ?? "prompt"}
                  onValueChange={(type) => {
                    if (type === "prompt" || type === "static_text") update({ execution_message_type: type })
                  }}
                  options={[
                    { value: "prompt", label: "Prompt" },
                    { value: "static_text", label: "Static sentence" },
                  ]}
                />
              </div>
              <div className="space-y-2">
                <Label htmlFor={`${id}-message`}>Message</Label>
                <Textarea
                  id={`${id}-message`}
                  value={value.execution_message_description ?? ""}
                  onChange={(event) => update({ execution_message_description: event.target.value })}
                  placeholder="Thank you for calling. Goodbye!"
                />
              </div>
            </div>
          )}
        </div>
      </Section>
    </div>
  )
}

function AgentSwapForm({
  value,
  onChange,
}: {
  value: AgentSwapTool
  onChange: (value: AgentSwapTool) => void
}) {
  const id = React.useId()
  const update = (patch: Partial<AgentSwapTool>) => onChange({ ...value, ...patch })
  const [agents, setAgents] = React.useState<Awaited<ReturnType<typeof general_tool_agent_swap_get_agents>> | "loading" | "error">("loading")

  React.useEffect(() => {
    let active = true
    void general_tool_agent_swap_get_agents().then((result) => { if (active) setAgents(result) }, () => { if (active) setAgents("error") },)
    return () => { active = false }
  }, [])

  const destinations = Array.isArray(agents) ? agents.map(({ id, name }) => ({ value: id, label: name })) : []
  const destinationStatus = agents === "loading" ? "Loading agents…" : agents === "error" ? "Could not load agents" : destinations.length === 0 ? "No agents in this workspace" : undefined

  const agentOptions = [
    { value: "only_destination_agent", label: "Destination agent only" },
    { value: "both_agents", label: "Both agents" },
  ]

  return (
    <div className="space-y-6">
      <div className="grid gap-4 sm:grid-cols-2">
        <div className="space-y-2">
          <Label htmlFor={`${id}-name`}>Name</Label>
          <Input id={`${id}-name`} value={value.name}
            onChange={(event) => update({ name: event.target.value })}
            placeholder="function_name"
          />
        </div>
        <div className="space-y-2 sm:col-span-2">
          <Label htmlFor={`${id}-description`}>Description</Label>
          <Textarea id={`${id}-description`} value={value.description}
            onChange={(event) => update({ description: event.target.value })}
            placeholder="Explain exactly when the agent should use this function."
          />
        </div>
      </div>

      <Section title="Destination agent">
        <div className="space-y-2">
          <Label htmlFor={`${id}-agent`}>Agent</Label>
          <WebsiteCustomDropdown
            id={`${id}-agent`}
            label="Workspace agents"
            value={value.agent_id}
            options={destinations}
            disabled={destinations.length === 0}
            placeholder={value.agent_id || destinationStatus || "Select an agent"}
            onValueChange={(agentId) => {
              if (destinations.some(({ value }) => value === agentId)) {
                update({ agent_id: agentId })
              }
            }}
          />
          {value.agent_id && destinationStatus && (
            <p className="text-sm text-muted-foreground">{destinationStatus}</p>
          )}
        </div>
      </Section>

      <Section title="Agent swap behavior">
        <div className="grid gap-4 sm:grid-cols-2">
          <div className="space-y-2">
            <Label htmlFor={`${id}-analysis`}>Post-call analysis</Label>
            <WebsiteCustomDropdown
              id={`${id}-analysis`}
              value={value.post_call_analysis_setting}
              options={agentOptions}
              onValueChange={(setting) => {
                if (setting === "only_destination_agent" || setting === "both_agents") {
                  update({ post_call_analysis_setting: setting })
                }
              }}
            />
          </div>
          <div className="space-y-2">
            <Label htmlFor={`${id}-webhook`}>Webhook ownership</Label>
            <WebsiteCustomDropdown
              id={`${id}-webhook`}
              value={value.webhook_setting ?? "only_source_agent"}
              options={[{ value: "only_source_agent", label: "Source agent only" }, ...agentOptions]}
              onValueChange={(setting) => {
                if (setting === "only_source_agent" || setting === "only_destination_agent" || setting === "both_agents") {
                  update({ webhook_setting: setting })
                }
              }}
            />
          </div>
        </div>
        {([
          { key: "keep_current_voice", label: "Keep current voice", description: "Keep the current voice and ambient audio after the swap." },
          { key: "keep_current_language", label: "Keep current language", description: "Keep the current language after the swap." },
          { key: "use_swap_agent_max_duration", label: "Use destination max duration", description: "Restart the duration timer using the destination agent's maximum duration." },
        ] as const).map(({ key, label, description }) => (
          <div key={key} className="flex items-start gap-3 rounded-lg border p-3">
            <WebsiteCustomToggleSwitch
              id={`${id}-${key}`}
              label={label}
              aria-describedby={`${id}-${key}-help`}
              checked={value[key] ?? false}
              onChange={(event) => update({ [key]: event.currentTarget.checked })}
            />
            <label htmlFor={`${id}-${key}`} className="grid flex-1 cursor-pointer gap-1 text-sm">
              <span className="font-medium">{label}</span>
              <span id={`${id}-${key}-help`} className="text-muted-foreground">{description}</span>
            </label>
          </div>
        ))}
      </Section>

      <Section title="Conversation behavior">
        <div className="space-y-4">
          <div className="flex items-start gap-3 rounded-lg border p-3">
            <WebsiteCustomToggleSwitch
              id={id}
              label="Talk while running"
              aria-describedby={`${id}-help`}
              checked={value.speak_during_execution ?? false}
              onChange={(event) => update({ speak_during_execution: event.currentTarget.checked })}
            />
            <label htmlFor={id} className="grid flex-1 cursor-pointer gap-1 text-sm">
              <span className="font-medium">Talk while running</span>
              <span id={`${id}-help`} className="text-muted-foreground">Say something before switching agents.</span>
            </label>
          </div>
          {value.speak_during_execution && (
            <div className="grid gap-4 rounded-lg border bg-muted/20 p-4 sm:grid-cols-[10rem_1fr]">
              <div className="space-y-2">
                <Label htmlFor={`${id}-message-type`}>Message type</Label>
                <WebsiteCustomDropdown
                  id={`${id}-message-type`}
                  value={value.execution_message_type ?? "prompt"}
                  onValueChange={(type) => {
                    if (type === "prompt" || type === "static_text") update({ execution_message_type: type })
                  }}
                  options={[
                    { value: "prompt", label: "Prompt" },
                    { value: "static_text", label: "Static sentence" },
                  ]}
                />
              </div>
              <div className="space-y-2">
                <Label htmlFor={`${id}-message`}>Message</Label>
                <Textarea
                  id={`${id}-message`}
                  value={value.execution_message_description ?? ""}
                  onChange={(event) => update({ execution_message_description: event.target.value })}
                  placeholder="Let me connect you with a specialist."
                />
              </div>
            </div>
          )}
        </div>
      </Section>
    </div>
  )
}

function CodeToolForm({
  value,
  onChange,
}: {
  value: CodeTool
  onChange: (value: CodeTool) => void
}) {
  const id = React.useId()
  const update = (patch: Partial<CodeTool>) => onChange({ ...value, ...patch })

  return (
    <div className="space-y-6">
      <div className="grid gap-4 sm:grid-cols-2">
        <div className="space-y-2">
          <Label htmlFor={`${id}-name`}>Name</Label>
          <Input id={`${id}-name`} value={value.name}
            onChange={(event) => update({ name: event.target.value })}
            placeholder="function_name"
          />
        </div>
        <div className="space-y-2 sm:col-span-2">
          <Label htmlFor={`${id}-description`}>Description</Label>
          <Textarea id={`${id}-description`} value={value.description}
            onChange={(event) => update({ description: event.target.value })}
            placeholder="Explain exactly when the agent should use this function."
          />
        </div>
      </div>

      <Section title="JavaScript">
        <div className="space-y-2">
          <Label htmlFor={`${id}-code`}>Code</Label>
          <Textarea
            id={`${id}-code`}
            className="min-h-80 font-mono text-xs"
            value={value.code}
            onChange={(event) => update({ code: event.target.value })}
            placeholder="return { total: Number(dv.order_total) };"
            spellCheck={false}
          />
        </div>
      </Section>

      <Section title="Store response fields as variables">
        <KeyValueEditor
          value={Object.entries(value.response_variables ?? {}).map(([key, path]) => ({ key, value: path }))}
          onChange={(entries) => update({
            response_variables: Object.fromEntries(entries.map(({ key, value }) => [key, value])),
          })}
          keyPlaceholder="dynamic_variable_name"
          valuePlaceholder="result.path"
        />
      </Section>

      <Section title="Conversation behavior">
        <div className="space-y-4">
          <div className="space-y-2">
            <Label htmlFor={`${id}-timeout`}>Timeout (ms)</Label>
            <Input
              id={`${id}-timeout`}
              type="number"
              value={value.timeout_ms ?? 30000}
              min={5000}
              max={60000}
              onChange={(event) => update({ timeout_ms: Number(event.target.value) })}
            />
          </div>
          {([
            { key: "enable_typing_sound", label: "Typing sound", description: "Play a typing sound while the code is running.", defaultChecked: false },
            { key: "speak_during_execution", label: "Talk while running", description: "Say something while the code is running.", defaultChecked: false },
            { key: "speak_after_execution", label: "Talk after action completed", description: "Continue speaking immediately after the code returns.", defaultChecked: true },
          ] as const).map(({ key, label, description, defaultChecked }) => (
            <React.Fragment key={key}>
              <div className="flex items-start gap-3 rounded-lg border p-3">
                <WebsiteCustomToggleSwitch
                  id={`${id}-${key}`}
                  label={label}
                  aria-describedby={`${id}-${key}-help`}
                  checked={value[key] ?? defaultChecked}
                  onChange={(event) => update({ [key]: event.currentTarget.checked })}
                />
                <label htmlFor={`${id}-${key}`} className="grid flex-1 cursor-pointer gap-1 text-sm">
                  <span className="font-medium">{label}</span>
                  <span id={`${id}-${key}-help`} className="text-muted-foreground">{description}</span>
                </label>
              </div>
              {key === "speak_during_execution" && value.speak_during_execution && (
                <div className="grid gap-4 rounded-lg border bg-muted/20 p-4 sm:grid-cols-[10rem_1fr]">
                  <div className="space-y-2">
                    <Label htmlFor={`${id}-message-type`}>Message type</Label>
                    <WebsiteCustomDropdown
                      id={`${id}-message-type`}
                      value={value.execution_message_type ?? "prompt"}
                      onValueChange={(type) => {
                        if (type === "prompt" || type === "static_text") update({ execution_message_type: type })
                      }}
                      options={[
                        { value: "prompt", label: "Prompt" },
                        { value: "static_text", label: "Static sentence" },
                      ]}
                    />
                  </div>
                  <div className="space-y-2">
                    <Label htmlFor={`${id}-message`}>Message</Label>
                    <Textarea
                      id={`${id}-message`}
                      value={value.execution_message_description ?? ""}
                      onChange={(event) => update({ execution_message_description: event.target.value })}
                      placeholder="Let me calculate that for you."
                    />
                  </div>
                </div>
              )}
            </React.Fragment>
          ))}
        </div>
      </Section>
    </div>
  )
}

const TOOL_OPTIONS = [
  {
    type: "end_call" as const,
    label: "End Call",
    description: "End the conversation when its conditions are met.",
    icon: PhoneOffIcon,
    channels: [AGENT_CHANNELS.VOICE],
  },
  {
    type: "transfer_call" as const,
    label: "Call Transfer",
    description: "Route the caller to a person or external number.",
    icon: ArrowRightLeftIcon,
    channels: [AGENT_CHANNELS.VOICE],
  },
  {
    type: "agent_swap" as const,
    label: "Agent Transfer",
    description: "Switch the conversation to another AI agent.",
    icon: Repeat2Icon,
    channels: [AGENT_CHANNELS.VOICE],
  },
  {
    type: "check_availability_cal" as const,
    label: "Check Availability",
    description: "Check Cal.com availability for an event type.",
    icon: CalendarDaysIcon,
    channels: [AGENT_CHANNELS.VOICE, AGENT_CHANNELS.CHAT],
  },
  {
    type: "book_appointment_cal" as const,
    label: "Book Appointment",
    description: "Book a Cal.com appointment for an event type.",
    icon: CalendarCheckIcon,
    channels: [AGENT_CHANNELS.VOICE, AGENT_CHANNELS.CHAT],
  },
  {
    type: "press_digit" as const,
    label: "Press Digit",
    description: "Send DTMF digits while navigating an IVR.",
    icon: HashIcon,
    channels: [AGENT_CHANNELS.VOICE],
  },
  {
    type: "code" as const,
    label: "Code",
    description: "Run JavaScript in Retell's sandbox during the conversation.",
    icon: Code2Icon,
    channels: [AGENT_CHANNELS.VOICE, AGENT_CHANNELS.CHAT],
  },
  {
    type: "extract_dynamic_variable" as const,
    label: "Extract Dynamic Variable",
    description: "Extract values from the conversation into dynamic variables.",
    icon: FileInputIcon,
    channels: ["", ""],
  },
  {
    type: "send_sms" as const,
    label: "Send SMS",
    description: "Send an SMS message during the phone call.",
    icon: MessageSquareTextIcon,
    channels: [""],
  },
  {
    type: "custom" as const,
    label: "Custom Function",
    description: "Call your own API during the conversation.",
    icon: BracesIcon,
    channels: [AGENT_CHANNELS.VOICE, AGENT_CHANNELS.CHAT],
  },
]

export type AvailableToolType = (typeof TOOL_OPTIONS)[number]["type"]

export function GeneralToolsEditor() {
  const isChatAgent = isChatAgentSession(useSearchParams())

  const [tools, setTools] = React.useState(getGeneralTools)
  const [draft, setDraft] = React.useState<GeneralTool | null>(null)
  const [editingIndex, setEditingIndex] = React.useState<number | null>(null)
  const [deleteIndex, setDeleteIndex] = React.useState<number | null>(null)
  const [error, setError] = React.useState("")

  function updateTools(nextTools: GeneralTool[]) {
    writeGeneralTools(nextTools)
    setTools(nextTools)
  }

  function openNew(type: AvailableToolType) {
    setEditingIndex(null)
    setError("")
    setDraft(createFunctionTool(type))
  }

  function selectTool(type: string) {
    const option = TOOL_OPTIONS.find((item) => item.type === type)
    if (option) openNew(option.type)
  }

  function openEdit(index: number) {
    setEditingIndex(index)
    setError("")
    setDraft(coerceToolForEdit(structuredClone(tools[index])))
  }

  function saveTool() {
    if (!draft) return

    const validationError = validateTool(draft, tools, editingIndex)
    if (validationError) {
      setError(validationError)
      return
    }

    const nextDraft = normalizeTool(draft)

    const nextTools =
      editingIndex === null
        ? [...tools, nextDraft]
        : tools.map((tool, index) => (index === editingIndex ? nextDraft : tool))

    updateTools(nextTools)
    setDraft(null)
  }

  // note: used in 
  // app/agents/_lib/session-storage/agent-session.ts
  // onDrop()
  React.useEffect(() => {
    const update = () => setTools(getGeneralTools())
    window.addEventListener("general-tools:change", update)
    return () => window.removeEventListener("general-tools:change", update)
  }, [])

  return (
    <div className="space-y-3 border-t px-1 py-4">
      <div className="flex items-center justify-between gap-3">
        <p className="text-sm text-muted-foreground">
          Tools the agent can use during any conversation.
        </p>
        <div className="w-56">
          <WebsiteCustomDropdown
            value=""
            onValueChange={selectTool}
            placeholder="Add a function"
            label="Functions"
            options={TOOL_OPTIONS.filter(
              ({ type, channels }) => (channels as readonly string[]).includes(isChatAgent ? AGENT_CHANNELS.CHAT : AGENT_CHANNELS.VOICE)
            ).map(({ type, label, description, icon }) => ({
              value: type,
              label,
              description,
              icon,
            }))}
          />
        </div>
      </div>

      {tools.length === 0 ? (
        <div className="rounded-lg border border-dashed px-4 py-8 text-center text-sm text-muted-foreground">
          No functions added yet.
        </div>
      ) : (
        <div className="space-y-2">
          {tools.map((tool, index) => {
            const option = TOOL_OPTIONS.find((item) => item.type === tool.type)!
            const Icon = option.icon

            return (
              <button
                key={`${tool.type}-${tool.name}`}
                type="button"
                className="flex w-full items-center gap-3 rounded-lg border bg-background p-3 text-left transition-colors hover:bg-muted/50"
                onClick={() => openEdit(index)}
              >
                <span className="flex size-8 shrink-0 items-center justify-center rounded-lg bg-muted">
                  <Icon className="size-4 text-muted-foreground" />
                </span>
                <span className="min-w-0 flex-1">
                  <span className="block truncate font-medium">{tool.name}</span>
                  <span className="block truncate text-xs text-muted-foreground">
                    {option.label} · {tool.description}
                  </span>
                </span>
                <MoreHorizontalIcon className="size-4 shrink-0 text-muted-foreground" />
              </button>
            )
          })}
        </div>
      )}

      <Dialog open={draft !== null} onOpenChange={(open) => !open && setDraft(null)}>
        <DialogContent className="flex max-h-[92svh] max-w-3xl flex-col overflow-hidden p-0">
          <DialogHeader className="shrink-0 border-b px-6 py-5">
            <DialogTitle>
              {editingIndex === null ? "Add" : "Edit"} {draft && toolLabel(draft.type)}
            </DialogTitle>
            <DialogDescription>
              Configure when and how this function should run.
            </DialogDescription>
          </DialogHeader>

          {draft && (
            <div className="min-h-0 flex-1 overflow-y-auto px-6 py-5">
              {draft.type === "end_call" ? (
                <EndCallForm value={draft} onChange={setDraft} />
              ) : draft.type === "agent_swap" ? (
                <AgentSwapForm value={draft} onChange={setDraft} />
              ) : draft.type === "code" ? (
                <CodeToolForm value={draft} onChange={setDraft} />
              ) : (
                <GeneralToolForm value={draft} onChange={setDraft} />
              )}
              {error && <p className="mt-4 text-sm text-destructive">{error}</p>}
            </div>
          )}

          <DialogFooter className="shrink-0 border-t px-6 py-4">
            {editingIndex !== null && (
              <Button
                type="button"
                variant="destructive"
                className="sm:mr-auto"
                onClick={() => setDeleteIndex(editingIndex)}
              >
                <Trash2Icon data-icon="inline-start" />
                Delete
              </Button>
            )}
            <DialogClose render={<Button type="button" variant="outline" />}>
              Cancel
            </DialogClose>
            <Button type="button" onClick={saveTool}>
              Save function
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog open={deleteIndex !== null} onOpenChange={(open) => !open && setDeleteIndex(null)}>
        <DialogContent className="max-w-md p-6">
          <DialogHeader>
            <DialogTitle>Delete function?</DialogTitle>
            <DialogDescription>
              This removes the function from the current agent configuration.
            </DialogDescription>
          </DialogHeader>
          <DialogFooter className="mt-6">
            <DialogClose render={<Button type="button" variant="outline" />}>
              Cancel
            </DialogClose>
            <Button
              type="button"
              variant="destructive"
              onClick={() => {
                if (deleteIndex !== null) {
                  updateTools(tools.filter((_, index) => index !== deleteIndex))
                }
                setDeleteIndex(null)
                setDraft(null)
              }}
            >
              Delete
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  )
}

export function createFunctionTool(type: AvailableToolType): GeneralTool {
  if (type === "end_call") {
    return {
      type,
      name: "end_call",
      description: "End the call when the conversation is complete.",
      speak_during_execution: false,
      execution_message_type: "prompt",
      execution_message_description: "",
    } satisfies EndCallTool
  }

  if (type === "transfer_call") {
    return {
      type,
      name: "transfer_call",
      description: "Transfer the caller to a human agent.",
      transfer_destination: {
        type: "predefined",
        number: "",
        extension: "",
      },
      transfer_option: {
        type: "cold_transfer",
        show_transferee_as_caller: false,
        cold_transfer_mode: "sip_invite",
        transfer_ring_duration_ms: 30000,
      },
      custom_sip_headers: {},
      ignore_e164_validation: false,
      speak_during_execution: false,
      execution_message_type: "prompt",
      execution_message_description: "",
    } satisfies TransferCallTool
  }

  if (type === "agent_swap") {
    return {
      type,
      name: "transfer_to_agent",
      description: "Switch the conversation to a specialist agent when appropriate.",
      agent_id: "",
      post_call_analysis_setting: "only_destination_agent",
      webhook_setting: "only_source_agent",
      keep_current_voice: false,
      keep_current_language: false,
      use_swap_agent_max_duration: false,
      speak_during_execution: false,
      execution_message_type: "prompt",
      execution_message_description: "",
    } satisfies AgentSwapTool
  }

  if (type === "check_availability_cal") {
    return {
      type,
      name: "check_availability",
      description: "Check available appointment times.",
      cal_api_key: "",
      event_type_id: "",
      timezone: "",
    } satisfies CheckAvailabilityCalTool
  }

  if (type === "book_appointment_cal") {
    return {
      type,
      name: "book_appointment",
      description: "Book the appointment after the user confirms a time.",
      cal_api_key: "",
      event_type_id: "",
      timezone: "",
    } satisfies BookAppointmentCalTool
  }

  if (type === "press_digit") {
    return {
      type,
      name: "press_digit",
      description: "Press a digit to navigate an IVR menu.",
      delay_ms: 1000,
    } satisfies PressDigitTool
  }

  if (type === "code") {
    return {
      type,
      name: "code_tool",
      description: "Run lightweight JavaScript using dynamic variables and metadata.",
      code: `const customerName = dv.customer_name ?? "there";

return {
  ok: true,
  message: "Hello " + customerName
};`,
      timeout_ms: 30000,
      response_variables: {},
      enable_typing_sound: false,
      speak_during_execution: false,
      execution_message_type: "prompt",
      execution_message_description: "",
      speak_after_execution: true,
    } satisfies CodeTool
  }

  if (type === "extract_dynamic_variable") {
    return {
      type,
      name: "extract_user_details",
      description: "Extract user details when the caller provides them.",
      variables: [
        {
          type: "string",
          name: "customer_name",
          description: "The caller's full name.",
          examples: [],
          required: false,
        },
      ],
    } satisfies ExtractDynamicVariableTool
  }

  if (type === "send_sms") {
    return {
      type,
      name: "send_sms",
      description: "Send a helpful SMS to the caller during the conversation.",
      sms_content: {
        type: "predefined",
        content: "Hi {{customer_name}}, here is the information we discussed.",
      },
      speak_during_execution: true,
      execution_message_type: "prompt",
      execution_message_description: "Tell the caller you are sending the SMS now.",
    } satisfies SendSMSTool
  }

  return {
    type,
    name: "custom_function",
    description: "",
    method: "POST",
    url: "",
    timeout_ms: 120000,
    headers: {},
    query_params: {},
    parameters: { type: "object", properties: {} },
    parameters_json: JSON.stringify({ type: "object", properties: {} }, null, 2),
    parameter_type: "form",
    parameter_fields: [],
    args_at_root: false,
    response_variables: {},
    enable_typing_sound: false,
    speak_during_execution: false,
    execution_message_type: "prompt",
    execution_message_description: "",
    speak_after_execution: true,
    max_retry: 0,
  } satisfies CustomFunctionTool
}

function validateTool(tool: GeneralTool, tools: GeneralTool[], editingIndex: number | null) {
  if (!/^[A-Za-z0-9_-]{1,64}$/.test(tool.name)) {
    return "Name can contain only letters, numbers, underscores, and dashes, with a maximum length of 64."
  }
  if (!tool.description.trim()) return "Description is required."
  if (tools.some((item, index) => index !== editingIndex && item.name === tool.name)) {
    return "Function names must be unique."
  }
  if (tool.type === "check_availability_cal" || tool.type === "book_appointment_cal") {
    if (!tool.cal_api_key.trim()) return "Cal.com API key is required."
    if (String(tool.event_type_id).trim() === "") return "Cal.com event type ID is required."
  }
  if (tool.type === "press_digit" && (tool.delay_ms < 0 || tool.delay_ms > 5000)) {
    return "Press digit delay must be between 0 and 5000 ms."
  }
  if (tool.type === "transfer_call") {
    if (tool.transfer_destination.type === "predefined" && !tool.transfer_destination.number.trim()) {
      return "Transfer destination is required."
    }
    if (tool.transfer_destination.type === "inferred" && !tool.transfer_destination.prompt.trim()) {
      return "Transfer destination prompt is required."
    }
    if (
      tool.transfer_option.type === "agentic_warm_transfer" &&
      !tool.transfer_option.agentic_transfer_config.transfer_agent?.agent_id.trim()
    ) {
      return "Transfer agent ID is required for agentic warm transfer."
    }
    if (
      tool.transfer_option.type === "agentic_warm_transfer" &&
      String(tool.transfer_option.agentic_transfer_config.transfer_agent?.agent_version ?? "").trim() === ""
    ) {
      return "Transfer agent version is required for agentic warm transfer."
    }
    if (
      tool.transfer_option.on_hold_music === "custom" &&
      !tool.transfer_option.custom_on_hold_music_asset_id?.trim()
    ) {
      return "A hold music file path is required when custom hold music is selected."
    }
  }
  if (tool.type === "agent_swap" && !tool.agent_id.trim()) {
    return "Destination agent ID is required."
  }
  if (tool.type === "custom" && !tool.url.trim()) return "API endpoint is required."
  if (tool.type === "custom" && tool.timeout_ms !== undefined && (tool.timeout_ms < 1000 || tool.timeout_ms > 600000)) {
    return "Custom function timeout must be between 1000 and 600000 ms."
  }
  if (tool.type === "custom" && tool.max_retry !== undefined && (tool.max_retry < 0 || tool.max_retry > 5)) {
    return "Maximum retries must be between 0 and 5."
  }
  if (tool.type === "custom" && (tool.parameter_type ?? "form") === "json") {
    try {
      const schema = JSON.parse(tool.parameters_json ?? "")
      if (!schema || Array.isArray(schema) || schema.type !== "object") {
        return 'Parameter schema must be a JSON object with type "object".'
      }
    } catch {
      return "Parameter schema must contain valid JSON."
    }
  }
  if (tool.type === "code" && !tool.code.trim()) return "Code is required."
  if (tool.type === "code" && tool.code.length > 20000) {
    return "Code must be 20,000 characters or fewer."
  }
  if (tool.type === "code" && tool.timeout_ms !== undefined && (tool.timeout_ms < 5000 || tool.timeout_ms > 60000)) {
    return "Code tool timeout must be between 5000 and 60000 ms."
  }
  if (tool.type === "extract_dynamic_variable") {
    if (tool.variables.length === 0) return "Add at least one variable to extract."
    for (const variable of tool.variables) {
      if (!/^[A-Za-z0-9_-]{1,64}$/.test(variable.name)) {
        return "Variable names can contain only letters, numbers, underscores, and dashes, with a maximum length of 64."
      }
      if (!variable.description.trim()) return "Every variable needs a description."
      if (variable.type === "enum" && (variable.choices ?? []).length === 0) {
        return "Enum variables need at least one choice."
      }
    }
  }
  if (tool.type === "send_sms") {
    if (tool.sms_content.type === "predefined" && !tool.sms_content.content.trim()) {
      return "SMS content is required."
    }
    if (tool.sms_content.type === "inferred" && !tool.sms_content.prompt.trim()) {
      return "SMS content prompt is required."
    }
  }
  return ""
}

function normalizeTool(tool: GeneralTool): GeneralTool {
  if (
    tool.type === "end_call" ||
    tool.type === "transfer_call" ||
    tool.type === "agent_swap"
  ) {
    const normalizedExecutionTool = {
      ...tool,
      speak_during_execution: tool.speak_during_execution ?? false,
      execution_message_type: tool.execution_message_type ?? "prompt",
      execution_message_description: tool.execution_message_description ?? "",
    }

    if (normalizedExecutionTool.type === "agent_swap") return normalizeAgentSwapTool(normalizedExecutionTool)
    if (normalizedExecutionTool.type !== "transfer_call") return normalizedExecutionTool

    return normalizeTransferCallTool(normalizedExecutionTool)
  }

  if (tool.type === "check_availability_cal" || tool.type === "book_appointment_cal") {
    const eventTypeId = String(tool.event_type_id).trim()

    return {
      ...tool,
      event_type_id: /^\d+$/.test(eventTypeId) ? Number(eventTypeId) : eventTypeId,
      timezone: tool.timezone.trim(),
    }
  }

  if (tool.type === "code") return normalizeCodeTool(tool)
  if (tool.type === "extract_dynamic_variable") {
    return normalizeExtractDynamicVariableTool(tool)
  }
  if (tool.type === "send_sms") return normalizeSendSMSTool(tool)
  if (tool.type !== "custom") return tool

  return normalizeCustomTool(tool)
}

function normalizeAgentSwapTool(tool: AgentSwapTool): AgentSwapTool {
  return {
    ...tool,
    name: tool.name.trim(),
    description: tool.description.trim(),
    agent_id: tool.agent_id.trim(),
    post_call_analysis_setting: tool.post_call_analysis_setting ?? "only_destination_agent",
    webhook_setting: tool.webhook_setting ?? "only_source_agent",
    keep_current_voice: tool.keep_current_voice ?? false,
    keep_current_language: tool.keep_current_language ?? false,
    use_swap_agent_max_duration: tool.use_swap_agent_max_duration ?? false,
  }
}

function normalizeSendSMSTool(tool: SendSMSTool): SendSMSTool {
  return {
    ...tool,
    sms_content: normalizeSmsContent(tool.sms_content),
    speak_during_execution: tool.speak_during_execution ?? true,
    execution_message_type: tool.execution_message_type ?? "prompt",
    execution_message_description: tool.execution_message_description ?? "",
  }
}

function normalizeSmsContent(content: SendSMSTool["sms_content"]): SendSMSTool["sms_content"] {
  if (content.type === "inferred") {
    return {
      type: "inferred",
      prompt: content.prompt.trim(),
    }
  }

  if (content.type === "template") {
    return {
      type: "template",
      template: "info_collection",
    }
  }

  return {
    type: "predefined",
    content: content.content.trim(),
  }
}

function normalizeExtractDynamicVariableTool(
  tool: ExtractDynamicVariableTool
): ExtractDynamicVariableTool {
  return {
    ...tool,
    variables: tool.variables.map(normalizeExtractDynamicVariable),
  }
}

function normalizeExtractDynamicVariable(variable: ExtractDynamicVariable): ExtractDynamicVariable {
  return {
    type: variable.type,
    name: variable.name.trim(),
    description: variable.description.trim(),
    ...(variable.required !== undefined && { required: variable.required }),
    ...(variable.examples && variable.examples.length > 0 && {
      examples: variable.examples.map((example) => example.trim()).filter(Boolean),
    }),
    ...(variable.type === "enum" && {
      choices: (variable.choices ?? []).map((choice) => choice.trim()).filter(Boolean),
    }),
    ...(variable.conditional_prompt?.trim() && {
      conditional_prompt: variable.conditional_prompt.trim(),
    }),
  }
}

function normalizeCodeTool(tool: CodeTool): CodeTool {
  return {
    ...tool,
    timeout_ms: tool.timeout_ms ?? 30000,
    response_variables: coerceKeyValueRecord(tool.response_variables),
    enable_typing_sound: tool.enable_typing_sound ?? false,
    speak_during_execution: tool.speak_during_execution ?? false,
    execution_message_type: tool.execution_message_type ?? "prompt",
    execution_message_description: tool.execution_message_description ?? "",
    speak_after_execution: tool.speak_after_execution ?? true,
  }
}

function normalizeCustomTool(tool: CustomFunctionTool): CustomFunctionTool {
  if ((tool.parameter_type ?? "form") === "json") {
    const parameters = JSON.parse(tool.parameters_json ?? "{}")

    return stripCustomToolEditorFields({
      ...tool,
      parameters,
      parameter_type: "json",
    })
  }

  const parameterFields = tool.parameter_fields ?? []
  const required = parameterFields
    .filter((parameter) => parameter.required && parameter.name)
    .map((parameter) => parameter.name)
  const properties = Object.fromEntries(
    parameterFields
      .filter((parameter) => parameter.name)
      .map((parameter) => [
        parameter.name,
        {
          type: parameter.type,
          ...(parameter.description && { description: parameter.description }),
        },
      ])
  )

  return stripCustomToolEditorFields({
    ...tool,
    parameter_type: "form",
    parameters: {
      type: "object",
      properties,
      ...(required.length > 0 && { required }),
    },
  })
}

function stripCustomToolEditorFields(tool: CustomFunctionTool): CustomFunctionTool {
  const retellTool = { ...tool }
  delete retellTool.parameters_json
  delete retellTool.parameter_fields

  return {
    ...retellTool,
    method: retellTool.method ?? "POST",
    timeout_ms: retellTool.timeout_ms ?? 120000,
    headers: coerceKeyValueRecord(retellTool.headers),
    query_params: coerceKeyValueRecord(retellTool.query_params),
    response_variables: coerceKeyValueRecord(retellTool.response_variables),
    args_at_root: retellTool.args_at_root ?? false,
    enable_typing_sound: retellTool.enable_typing_sound ?? false,
    speak_during_execution: retellTool.speak_during_execution ?? false,
    execution_message_type: retellTool.execution_message_type ?? "prompt",
    execution_message_description: retellTool.execution_message_description ?? "",
    speak_after_execution: retellTool.speak_after_execution ?? true,
    max_retry: retellTool.max_retry ?? 0,
  }
}

// ===================================================================
// ======================= EDIT COERCION LOGIC =======================
// ===================================================================

function coerceToolForEdit(tool: GeneralTool): GeneralTool {
  if (tool.type === "code") return coerceCodeTool(tool)
  if (tool.type === "extract_dynamic_variable") {
    return coerceExtractDynamicVariableTool(tool)
  }
  if (tool.type === "send_sms") return coerceSendSMSTool(tool)
  if (tool.type === "custom") return coerceCustomTool(tool)
  if (tool.type === "agent_swap") return coerceAgentSwapTool(tool)
  if (tool.type !== "transfer_call") return tool

  return coerceTransferCallTool(tool)
}

function coerceAgentSwapTool(tool: AgentSwapTool): AgentSwapTool {
  return {
    ...tool,
    description: tool.description ?? "",
    agent_id: tool.agent_id ?? "",
    post_call_analysis_setting: tool.post_call_analysis_setting ?? "only_destination_agent",
    webhook_setting: tool.webhook_setting ?? "only_source_agent",
    keep_current_voice: tool.keep_current_voice ?? false,
    keep_current_language: tool.keep_current_language ?? false,
    use_swap_agent_max_duration: tool.use_swap_agent_max_duration ?? false,
    speak_during_execution: tool.speak_during_execution ?? false,
    execution_message_type: tool.execution_message_type ?? "prompt",
    execution_message_description: tool.execution_message_description ?? "",
  }
}

function coerceSendSMSTool(tool: SendSMSTool): SendSMSTool {
  const content = tool.sms_content as Record<string, unknown> | undefined
  const smsContent =
    content?.type === "inferred"
      ? { type: "inferred" as const, prompt: String(content.prompt ?? "") }
      : content?.type === "template"
        ? { type: "template" as const, template: "info_collection" as const }
        : { type: "predefined" as const, content: String(content?.content ?? "") }

  return {
    ...tool,
    sms_content: smsContent,
    speak_during_execution: tool.speak_during_execution ?? true,
    execution_message_type: tool.execution_message_type ?? "prompt",
    execution_message_description: tool.execution_message_description ?? "",
  }
}

function coerceExtractDynamicVariableTool(
  tool: ExtractDynamicVariableTool
): ExtractDynamicVariableTool {
  return {
    ...tool,
    variables: tool.variables.map((variable) => ({
      ...variable,
      examples: variable.examples ?? [],
      choices: variable.choices ?? [],
      required: variable.required ?? false,
      conditional_prompt: variable.conditional_prompt ?? "",
    })),
  }
}

function coerceCodeTool(tool: CodeTool): CodeTool {
  return {
    ...tool,
    timeout_ms: tool.timeout_ms ?? 30000,
    response_variables: coerceKeyValueRecord(tool.response_variables),
    enable_typing_sound: tool.enable_typing_sound ?? false,
    speak_during_execution: tool.speak_during_execution ?? false,
    execution_message_type: tool.execution_message_type ?? "prompt",
    execution_message_description: tool.execution_message_description ?? "",
    speak_after_execution: tool.speak_after_execution ?? true,
  }
}

function coerceCustomTool(tool: CustomFunctionTool): CustomFunctionTool {
  const legacySpeak = tool.speak_during_execution as unknown as Record<string, unknown> | boolean | undefined
  const speakDuringExecution =
    typeof legacySpeak === "object" && legacySpeak !== null
      ? Boolean(legacySpeak.enabled)
      : Boolean(legacySpeak)

  const executionMessageType =
    typeof legacySpeak === "object" && legacySpeak?.type === "static"
      ? "static_text"
      : tool.execution_message_type ?? "prompt"

  const executionMessageDescription =
    typeof legacySpeak === "object"
      ? String(legacySpeak.text ?? "")
      : tool.execution_message_description ?? ""

  const parameters = tool.parameters ?? { type: "object", properties: {} }
  const legacyParameterMode = (tool as CustomFunctionTool & { parameter_mode?: "form" | "json" }).parameter_mode

  return {
    ...tool,
    method: tool.method ?? "POST",
    timeout_ms: tool.timeout_ms ?? 120000,
    headers: coerceKeyValueRecord(tool.headers),
    query_params: coerceKeyValueRecord(tool.query_params),
    response_variables: coerceKeyValueRecord(tool.response_variables),
    parameters,
    parameters_json: tool.parameters_json ?? JSON.stringify(parameters, null, 2),
    parameter_type: tool.parameter_type ?? legacyParameterMode ?? (tool.parameters_json ? "json" : "form"),
    parameter_fields: tool.parameter_fields ?? parameterFieldsFromSchema(parameters),
    args_at_root: tool.args_at_root ?? Boolean((tool as CustomFunctionTool & { args_only?: boolean }).args_only),
    enable_typing_sound: tool.enable_typing_sound ?? false,
    speak_during_execution: speakDuringExecution,
    execution_message_type: executionMessageType,
    execution_message_description: executionMessageDescription,
    speak_after_execution: tool.speak_after_execution ?? true,
    max_retry: tool.max_retry ?? 0,
  }
}

function parameterFieldsFromSchema(parameters: CustomFunctionTool["parameters"]): CustomFunctionTool["parameter_fields"] {
  if (!parameters || !parameters.properties || typeof parameters.properties !== "object") return []

  const required = new Set(parameters.required ?? [])

  return Object.entries(parameters.properties as Record<string, Record<string, unknown>>).map(([name, schema]) => ({
    name,
    type: isFunctionParameterType(schema.type) ? schema.type : "string",
    description: typeof schema.description === "string" ? schema.description : "",
    required: required.has(name),
  }))
}

function isFunctionParameterType(value: unknown): value is FunctionParameter["type"] {
  return (
    value === "string" ||
    value === "number" ||
    value === "boolean" ||
    value === "object" ||
    value === "array"
  )
}

function coerceTransferCallTool(tool: TransferCallTool): TransferCallTool {
  const legacyDestination = tool.transfer_destination as Record<string, unknown>
  const legacyOption = tool.transfer_option as Record<string, unknown>

  const transferDestination =
    legacyDestination.type === "inferred" || legacyDestination.type === "dynamic"
      ? {
        type: "inferred" as const,
        prompt: String(legacyDestination.prompt ?? legacyDestination.number ?? ""),
      }
      : {
        type: "predefined" as const,
        number: String(legacyDestination.number ?? ""),
        extension: String(legacyDestination.extension ?? ""),
      }

  return {
    ...tool,
    transfer_destination: transferDestination,
    transfer_option: coerceTransferOption(legacyOption),
    custom_sip_headers: coerceKeyValueRecord(tool.custom_sip_headers),
    ignore_e164_validation:
      tool.ignore_e164_validation ?? Boolean(legacyDestination.ignore_e164_validation),
    speak_during_execution: tool.speak_during_execution ?? false,
    execution_message_type: tool.execution_message_type ?? "prompt",
    execution_message_description: tool.execution_message_description ?? "",
  }
}

function coerceTransferOption(option: Record<string, unknown>): TransferCallTool["transfer_option"] {
  const type = option.type

  if (type === "warm_transfer") {
    const legacyIvrOption = option.ivr_option as Record<string, unknown> | undefined
    const ivrOption =
      legacyIvrOption && typeof legacyIvrOption === "object"
        ? {
          type: "prompt" as const,
          prompt: String(legacyIvrOption.prompt ?? ""),
        }
        : option.navigate_ivr
          ? { type: "prompt" as const, prompt: "" }
          : undefined

    return {
      type,
      agent_detection_timeout_ms: Number(option.agent_detection_timeout_ms ?? option.wait_for_answer_ms ?? 30000),
      custom_on_hold_music_asset_id: String(option.custom_on_hold_music_asset_id ?? ""),
      enable_bridge_audio_cue: Boolean(option.enable_bridge_audio_cue ?? option.three_way_ringtone ?? true),
      ivr_option: ivrOption,
      on_hold_music: coerceTransferHoldMusic(option.on_hold_music),
      opt_out_human_detection: Boolean(option.opt_out_human_detection ?? false),
      private_handoff_option: coerceHandoffOption(option.private_handoff_option, option.whisper_message),
      public_handoff_option: coerceHandoffOption(option.public_handoff_option, option.three_way_message),
      show_transferee_as_caller: Boolean(option.show_transferee_as_caller),
      transfer_ring_duration_ms: Number(option.transfer_ring_duration_ms ?? option.ring_duration_ms ?? 30000),
    }
  }

  if (type === "agentic_warm_transfer") {
    const agenticConfig = option.agentic_transfer_config as Record<string, unknown> | undefined
    const transferAgent = agenticConfig?.transfer_agent as Record<string, unknown> | undefined

    return {
      type,
      agentic_transfer_config: {
        action_on_timeout:
          agenticConfig?.action_on_timeout === "bridge_transfer" || option.action_on_timeout === "bridge_transfer"
            ? "bridge_transfer"
            : "cancel_transfer",
        transfer_agent: {
          agent_id: String(transferAgent?.agent_id ?? option.transfer_agent_id ?? ""),
          agent_version: String(transferAgent?.agent_version ?? ""),
        },
        transfer_timeout_ms: Number(agenticConfig?.transfer_timeout_ms ?? option.wait_for_answer_ms ?? 30000),
      },
      custom_on_hold_music_asset_id: String(option.custom_on_hold_music_asset_id ?? ""),
      enable_bridge_audio_cue: Boolean(option.enable_bridge_audio_cue ?? option.three_way_ringtone ?? true),
      on_hold_music: coerceTransferHoldMusic(option.on_hold_music),
      public_handoff_option: coerceHandoffOption(option.public_handoff_option, option.three_way_message),
      show_transferee_as_caller: Boolean(option.show_transferee_as_caller),
      transfer_ring_duration_ms: Number(option.transfer_ring_duration_ms ?? option.ring_duration_ms ?? 30000),
    }
  }

  return {
    type: "cold_transfer",
    cold_transfer_mode: option.cold_transfer_mode === "sip_refer" || option.sip_transfer_method === "refer"
      ? "sip_refer"
      : "sip_invite",
    on_hold_music: coerceTransferHoldMusic(option.on_hold_music),
    custom_on_hold_music_asset_id: String(option.custom_on_hold_music_asset_id ?? ""),
    show_transferee_as_caller: Boolean(option.show_transferee_as_caller),
    transfer_ring_duration_ms: Number(option.transfer_ring_duration_ms ?? option.ring_duration_ms ?? 30000),
  }
}

function coerceHandoffOption(value: unknown, legacyMessage: unknown): TransferHandoffOption | null {
  if (typeof value === "object" && value !== null && "type" in value) {
    if (value.type === "prompt" && "prompt" in value && typeof value.prompt === "string") {
      return { type: "prompt", prompt: value.prompt }
    }
    if (value.type === "static_message" && "message" in value && typeof value.message === "string") {
      return { type: "static_message", message: value.message }
    }
  }

  const message = value === undefined ? String(legacyMessage ?? "") : ""
  return message ? { type: "static_message", message } : null
}

function coerceTransferHoldMusic(value: unknown): TransferHoldMusic {
  if (
    value === "none" ||
    value === "relaxing_sound" ||
    value === "uplifting_beats" ||
    value === "ringtone" ||
    value === "custom"
  ) {
    return value
  }

  return "ringtone"
}

function coerceKeyValueRecord(value: Record<string, string> | unknown): Record<string, string> {
  if (Array.isArray(value)) {
    return Object.fromEntries(
      value
        .filter((item): item is { key: string; value: string } =>
          typeof item === "object" &&
          item !== null &&
          "key" in item &&
          "value" in item
        )
        .map((item) => [item.key, item.value])
        .filter(([key]) => key)
    )
  }

  if (typeof value === "object" && value !== null) {
    return Object.fromEntries(
      Object.entries(value).map(([key, itemValue]) => [key, String(itemValue)])
    )
  }

  return {}
}

function normalizeTransferCallTool(tool: TransferCallTool): TransferCallTool {
  const transferDestination = tool.transfer_destination
  const transferOption = tool.transfer_option

  return {
    ...tool,
    transfer_destination:
      transferDestination.type === "predefined"
        ? {
          type: "predefined",
          number: transferDestination.number.trim(),
          ...(transferDestination.extension?.trim() && {
            extension: transferDestination.extension.trim(),
          }),
        }
        : {
          type: "inferred",
          prompt: transferDestination.prompt.trim(),
        },
    transfer_option: normalizeTransferOption(transferOption),
    custom_sip_headers: coerceKeyValueRecord(tool.custom_sip_headers),
  }
}

function normalizeTransferOption(option: TransferCallTool["transfer_option"]): TransferCallTool["transfer_option"] {
  if (option.type === "cold_transfer") {
    return {
      type: "cold_transfer",
      cold_transfer_mode: option.cold_transfer_mode ?? "sip_invite",
      on_hold_music: option.on_hold_music ?? "ringtone",
      custom_on_hold_music_asset_id: option.custom_on_hold_music_asset_id?.trim() ?? "",
      show_transferee_as_caller: option.show_transferee_as_caller ?? false,
      transfer_ring_duration_ms: option.transfer_ring_duration_ms ?? 30000,
    }
  }

  if (option.type === "warm_transfer") {
    return {
      type: "warm_transfer",
      agent_detection_timeout_ms: option.agent_detection_timeout_ms ?? 30000,
      custom_on_hold_music_asset_id: option.custom_on_hold_music_asset_id ?? "",
      enable_bridge_audio_cue: option.enable_bridge_audio_cue ?? true,
      ivr_option: option.ivr_option?.prompt ? option.ivr_option : undefined,
      on_hold_music: option.on_hold_music ?? "ringtone",
      opt_out_human_detection: option.opt_out_human_detection ?? false,
      private_handoff_option: option.private_handoff_option ?? null,
      public_handoff_option: option.public_handoff_option ?? null,
      show_transferee_as_caller: option.show_transferee_as_caller ?? false,
      transfer_ring_duration_ms: option.transfer_ring_duration_ms ?? 30000,
    }
  }

  const transferAgent = option.agentic_transfer_config.transfer_agent

  return {
    type: "agentic_warm_transfer",
    agentic_transfer_config: {
      action_on_timeout: option.agentic_transfer_config.action_on_timeout ?? "cancel_transfer",
      transfer_agent: transferAgent
        ? {
          agent_id: transferAgent.agent_id.trim(),
          agent_version: String(transferAgent.agent_version).trim(),
        }
        : undefined,
      transfer_timeout_ms: option.agentic_transfer_config.transfer_timeout_ms ?? 30000,
    },
    custom_on_hold_music_asset_id: option.custom_on_hold_music_asset_id ?? "",
    enable_bridge_audio_cue: option.enable_bridge_audio_cue ?? true,
    on_hold_music: option.on_hold_music ?? "ringtone",
    public_handoff_option: option.public_handoff_option ?? null,
    show_transferee_as_caller: option.show_transferee_as_caller ?? false,
    transfer_ring_duration_ms: option.transfer_ring_duration_ms ?? 30000,
  }
}

// ===================================================================
// ====================== TRANSFER CALL TOOL END =====================
// ===================================================================


function toolLabel(type: GeneralTool["type"]) {
  return TOOL_OPTIONS.find((item) => item.type === type)?.label
}
