"use client"

import { useState, type FormEvent } from "react"
import { Button } from "@/components/ui/button"
import { Checkbox } from "@/components/ui/checkbox"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Switch } from "@/components/ui/switch"
import { ApiKeyType } from "@/generated/prisma/enums"
import type { ApiKey } from "@/generated/prisma/client"
import { toast } from "sonner"
import { api_key_db_functions } from "../_lib/api-keys-db-functions"
import type { ApiKeyTypes } from "../_lib/api-keys-global-types"

const groups = {
  Build: ["Agent", "Testing"],
  Monitor: ["History", "Export"],
  Deploy: ["Call", "Phone"],
}

const accessLevels: ApiKeyTypes["Access"][] = ["No access", "Read", "Edit"]
const protections = ["recaptcha", "fraudProtection"] as const
const hostname = /^(?:[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?$/

export function KeyForm({ type, onSave, onCancel }: {
  type: ApiKeyTypes["Type"]
  onSave: (key: Pick<ApiKey, "id" | "name" | "type" | "preview" | "createdAt">) => void
  onCancel: () => void
}) {
  const [pending, setPending] = useState(false)
  const [secret, setSecret] = useState("")
  const [name, setName] = useState("")
  const [permissions, setPermissions] = useState<ApiKeyTypes["Private"]["permissions"]>(null)
  const [settings, setSettings] = useState<Omit<ApiKeyTypes["Public"], "type" | "name">>({
    domains: [],
    recaptcha: false,
    fraudProtection: false,
  })
  const [domain, setDomain] = useState("")
  const [error, setError] = useState("")

  function addDomain() {
    const value = domain.trim().toLowerCase()

    if (value.length > 253 || !hostname.test(value)) {
      setError("Enter a hostname such as example.com.")
      return null
    }

    if (settings.domains.includes(value)) {
      setError("This domain is already on the list.")
      return null
    }

    const domains = [...settings.domains, value]
    setSettings(current => ({ ...current, domains }))
    setDomain("")
    setError("")
    return domains
  }

  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (pending || !name.trim()) return

    const domains = type === ApiKeyType.PUBLIC && domain.trim() ? addDomain() : settings.domains
    if (!domains) return

    setPending(true)
    try {
      const { key, secret } = await api_key_db_functions({
        action: "create",
        settings: type === ApiKeyType.PRIVATE
          ? { type, name, permissions }
          : { type, name, ...settings, domains },
      })
      onSave(key)
      setSecret(secret)
    } catch {
      toast.error("Could not create the API key.")
    } finally {
      setPending(false)
    }
  }

  if (secret) {
    return (
      <div className="grid gap-3 px-5 pb-5">
        <Label htmlFor="new-api-key">Copy your API key now. It’s only shown once.</Label>
        <Input id="new-api-key" readOnly value={secret} onFocus={event => event.target.select()} />
        <Button onClick={onCancel}>Done</Button>
      </div>
    )
  }

  return (
    <form onSubmit={save} className="flex flex-col gap-5 px-5 pb-5">
      <div className="grid gap-2">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <Label htmlFor="key-name">Key name</Label>

          {type === ApiKeyType.PRIVATE && (
            <Label className="gap-2 font-normal">
              <Checkbox checked={permissions !== null} onCheckedChange={checked => setPermissions(checked === true ? {} : null)} />
              Restrict permissions
            </Label>
          )}
        </div>

        <Input
          id="key-name"
          required
          maxLength={80}
          value={name}
          onChange={e => setName(e.target.value)}
          placeholder={type === ApiKeyType.PRIVATE ? "Development" : "Website widget"}
        />
      </div>

      {type === ApiKeyType.PRIVATE && permissions !== null && (
        <section className="grid gap-2">
          <Label>Permissions</Label>

          <div className="overflow-hidden rounded-lg border">
            {Object.entries(groups).map(([group, resources]) => (
              <details key={group} open className="border-b last:border-b-0">
                <summary className="cursor-pointer bg-muted/60 px-3 py-2 text-sm font-medium">{group}</summary>

                {resources.map(resource => (
                  <div key={resource} role="radiogroup" aria-label={resource} className="grid grid-cols-[1fr_1.3fr_1fr_1fr] divide-x border-t text-xs sm:text-sm">
                    <span className="flex items-center px-2 py-2.5 font-medium">{resource}</span>

                    {accessLevels.map(level =>
                      level === "Read" && ["Export", "Call"].includes(resource) ? (
                        <span key={level} className="flex items-center px-2 text-muted-foreground" aria-label="Read unavailable">—</span>
                      ) : (
                        <label key={level} className="flex cursor-pointer items-center gap-2 px-2 py-2.5 hover:bg-muted/40">
                          <input
                            type="radio"
                            name={resource}
                            className="shrink-0 accent-primary"
                            checked={(permissions[resource] ?? "No access") === level}
                            onChange={() => setPermissions(current => ({ ...current, [resource]: level }))}
                          />
                          {level}
                        </label>
                      )
                    )}
                  </div>
                ))}
              </details>
            ))}
          </div>
        </section>
      )}

      {type === ApiKeyType.PUBLIC && (
        <>
          <div className="grid gap-2">
            <Label htmlFor="allowed-domain">Allowed domains</Label>

            <div className="flex gap-2">
              <Input
                id="allowed-domain"
                placeholder="example.com"
                value={domain}
                aria-invalid={!!error}
                aria-describedby={error ? "domain-error" : undefined}
                onChange={e => {
                  setDomain(e.target.value)
                  setError("")
                }}
                onKeyDown={e => {
                  if (e.key !== "Enter") return
                  e.preventDefault()
                  addDomain()
                }}
              />
              <Button type="button" variant="outline" onClick={addDomain}>Add</Button>
            </div>

            {error && <p id="domain-error" role="alert" className="text-sm text-destructive">{error}</p>}

            {!!settings.domains.length && (
              <ul className="divide-y rounded-lg border">
                {settings.domains.map(item => (
                  <li key={item} className="flex items-center justify-between gap-2 px-2 py-1">
                    <span className="min-w-0 break-all text-sm">{item}</span>
                    <Button
                      type="button"
                      size="sm"
                      variant="ghost"
                      aria-label={`Remove domain ${item}`}
                      onClick={() => setSettings(current => ({
                        ...current,
                        domains: current.domains.filter(domain => domain !== item),
                      }))}
                    >
                      Remove
                    </Button>
                  </li>
                ))}
              </ul>
            )}
          </div>

          <fieldset className="space-y-3 rounded-lg border p-3">
            <legend className="px-1 text-sm font-medium">Protection settings</legend>

            {protections.map(key => (
              <div key={key} className="flex items-center justify-between gap-3">
                <Label htmlFor={key}>{key === "recaptcha" ? "Google reCAPTCHA" : "Fraud protection"}</Label>
                <Switch id={key} checked={settings[key]} onCheckedChange={checked => setSettings(current => ({ ...current, [key]: checked }))} />
              </div>
            ))}
          </fieldset>
        </>
      )}

      <div className="flex justify-end gap-2">
        <Button type="button" variant="outline" disabled={pending} onClick={onCancel}>Cancel</Button>
        <Button type="submit" disabled={pending || !name.trim()}>{pending ? "Saving…" : "Save"}</Button>
      </div>
    </form>
  )
}