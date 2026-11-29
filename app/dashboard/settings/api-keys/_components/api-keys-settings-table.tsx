"use client"

import { useState } from "react"
import { Ellipsis, KeyRound, Plus } from "lucide-react"
import { Button } from "@/components/ui/button"
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog"
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "@/components/ui/dropdown-menu"
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table"
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs"
import { ApiKeyType } from "@/generated/prisma/enums"
import type { ApiKey } from "@/generated/prisma/client"
import type { ApiKeyTypes } from "../_lib/api-keys-global-types"
import { KeyForm } from "./api-keys-key-form-popup"

type Key = Pick<ApiKey, "id" | "name" | "type" | "preview" | "createdAt">

export function ApiKeysSettings({ initialKeys }: { initialKeys: Key[] }) {
  const [type, setType] = useState<ApiKeyTypes["Type"]>(ApiKeyType.PRIVATE)
  const [keys, setKeys] = useState<Key[]>(initialKeys)
  const [adding, setAdding] = useState(false)
  const [removing, setRemoving] = useState<Key | null>(null)

  function addKey(key: Key) {
    setKeys(current => [key, ...current])
  }

  function removeKey() {
    setKeys(current => current.filter(key => key.id !== removing?.id))
    setRemoving(null)
  }

  return (
    <main className="flex min-w-0 flex-1 flex-col p-4 lg:p-6">
      <section aria-labelledby="api-keys-heading" className="flex min-h-[calc(100svh-var(--header-height)-3rem)] min-w-0 flex-col gap-5 rounded-xl bg-card p-4 ring-1 ring-foreground/10 md:p-5">
        <header className="flex flex-wrap items-center justify-between gap-3">
          <div className="space-y-1">
            <h1 id="api-keys-heading" className="text-lg font-medium">API Keys</h1>
            <p className="text-sm text-muted-foreground">Manage API keys for your workspace.</p>
          </div>

          <Dialog open={adding} onOpenChange={setAdding}>
            <DialogTrigger render={<Button />}>
              <Plus aria-hidden="true" /> Add key
            </DialogTrigger>

            <DialogContent className="max-h-[calc(100dvh-2rem)] max-w-xl overflow-y-auto">
              <DialogHeader className="px-5 pt-5 pb-4 pr-12">
                <DialogTitle>Add {type.toLowerCase()} key</DialogTitle>
                <DialogDescription>Configure your {type.toLowerCase()} API key.</DialogDescription>
              </DialogHeader>
              {adding && <KeyForm type={type} onSave={addKey} onCancel={() => setAdding(false)} />}
            </DialogContent>
          </Dialog>
        </header>

        <Tabs value={type} onValueChange={setType} className="gap-4">
          <TabsList aria-label="Key type">
            {Object.values(ApiKeyType).map(item => (
              <TabsTrigger key={item} value={item} className="px-3 capitalize">
                {item.toLowerCase()} keys
              </TabsTrigger>
            ))}
          </TabsList>

          {Object.values(ApiKeyType).map(item => {
            const rows = keys.filter(key => key.type === item)

            return (
              <TabsContent key={item} value={item} className="min-w-0 rounded-xl border">
                <Table aria-label={`${item.toLowerCase()} keys`}>
                  <TableHeader>
                    <TableRow className="bg-muted/50">
                      {["Name", "Key preview", "Created", "Actions"].map(label => (
                        <TableHead key={label}>
                          <span className={label === "Actions" ? "sr-only" : undefined}>{label}</span>
                        </TableHead>
                      ))}
                    </TableRow>
                  </TableHeader>

                  <TableBody>
                    {!rows.length && (
                      <TableRow>
                        <TableCell colSpan={4} className="h-44 text-center">
                          <div className="mx-auto flex flex-col items-center gap-2 whitespace-normal px-4 py-6">
                            <div className="rounded-lg border bg-muted/50 p-2 text-muted-foreground">
                              <KeyRound className="size-4" aria-hidden="true" />
                            </div>
                            <p className="font-medium">No {item.toLowerCase()} keys yet</p>
                            <p className="text-sm text-muted-foreground">Use Add key to create your first {item.toLowerCase()} key.</p>
                          </div>
                        </TableCell>
                      </TableRow>
                    )}

                    {rows.map(key => (
                      <TableRow key={key.id}>
                        <TableCell className="max-w-48 whitespace-normal break-words font-medium">{key.name}</TableCell>
                        <TableCell><code className="rounded-md bg-muted px-2 py-1 font-mono text-xs text-muted-foreground">{key.preview}</code></TableCell>
                        <TableCell className="text-muted-foreground">{key.createdAt.toLocaleDateString(undefined, { dateStyle: "medium" })}</TableCell>
                        <TableCell className="w-10 text-right">
                          <DropdownMenu>
                            <DropdownMenuTrigger render={<Button size="icon-sm" variant="ghost" aria-label={`Actions for ${key.name}`} />}>
                              <Ellipsis />
                            </DropdownMenuTrigger>
                            <DropdownMenuContent align="end">
                              <DropdownMenuItem variant="destructive" onClick={() => setRemoving(key)}>
                                Remove key
                              </DropdownMenuItem>
                            </DropdownMenuContent>
                          </DropdownMenu>
                        </TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              </TabsContent>
            )
          })}
        </Tabs>
      </section>

      <Dialog open={!!removing} onOpenChange={open => !open && setRemoving(null)}>
        <DialogContent className="max-w-sm space-y-4 p-5">
          <DialogHeader className="pr-8">
            <DialogTitle>Remove API key?</DialogTitle>
            <DialogDescription>{removing?.name} will be removed.</DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button variant="outline" onClick={() => setRemoving(null)}>Cancel</Button>
            <Button variant="destructive" onClick={removeKey}>Remove key</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </main>
  )
}
