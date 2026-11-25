"use client"

import * as React from "react"
import CodeMirror from "@uiw/react-codemirror"
import { autocompletion, insertCompletionText, pickedCompletion } from "@codemirror/autocomplete"
import { Decoration, EditorView, MatchDecorator, ViewPlugin } from "@codemirror/view"
import throttle from "lodash.throttle"

import {
    getGeneralPrompt,
    writeGeneralPrompt,
} from "@/app/agents/_lib/session-storage/agent-session"
import { Session_agent_JobMetadata_DynamicVariables, type Session_agent_JobMetadata } from "@/app/agents/_lib/session-storage/session_agent_job_metadata"

let session_agent_dynamicVariables: NonNullable<Session_agent_JobMetadata["session_dynamic_variables"]> = {}

export function GeneralPrompt() {
    const [prompt, setPrompt] = React.useState(getGeneralPrompt)

    // handle throttle
    const throttledWrite = React.useMemo(() => throttle(writeGeneralPrompt, 1000), [])
    const throttledDynamicVariables = React.useMemo(() => throttle(async () => { session_agent_dynamicVariables = await Session_agent_JobMetadata_DynamicVariables().catch(() => session_agent_dynamicVariables) }, 3000), [])

    async function changePrompt(value: string) {
        setPrompt(value)
        throttledWrite(value)
        throttledDynamicVariables()
    }

    // hack: force agent-session.ts file to make a writeAgentSession() onLoad
    React.useEffect(() => {
        const timeout = setTimeout(() => {
            writeGeneralPrompt(prompt)
        }, 100)
        return () => clearTimeout(timeout)
    }, [])

    return (
        <div className="min-h-[max(90%,300px)] min-w-0 flex-1 resize-y overflow-auto rounded-lg border border-input transition-colors focus-within:border-ring focus-within:ring-3 focus-within:ring-ring/50 dark:bg-input/30">
            <CodeMirror
                value={prompt}
                theme="none"
                placeholder="Describe the agent's role, tone, rules, and conversation flow..."
                className="h-full min-h-[298px] text-base md:text-sm"
                extensions={extensions}
                basicSetup={{ lineNumbers: false, foldGutter: false, highlightActiveLine: false, highlightActiveLineGutter: false, closeBrackets: false, autocompletion: false }}
                onChange={value => { changePrompt(value) }}
            />
        </div>
    )
}


// MISC CODE

const tokens = new MatchDecorator({ regexp: /\{\{[^{}\r\n]+\}\}/g, decoration: Decoration.mark({ class: "prompt-variable" }), })

const extensions = [
    EditorView.lineWrapping,
    EditorView.contentAttributes.of({ "aria-label": "Agent prompt", spellcheck: "true" }),
    ViewPlugin.define(view => ({
        decorations: tokens.createDeco(view),
        update(update) {
            this.decorations = tokens.updateDeco(update, this.decorations)
        },
    }), { decorations: plugin => plugin.decorations }),
    EditorView.theme({
        "&": { height: "100%", color: "var(--foreground)" },
        "&.cm-focused": { outline: "none" },
        ".cm-scroller": { fontFamily: "inherit" },
        ".cm-content": { padding: "16px 12px", lineHeight: "1.5rem", caretColor: "var(--foreground)" },
        ".cm-cursor": { borderLeftColor: "var(--foreground)" },
        ".cm-placeholder": { color: "var(--muted-foreground)" },
        "& .cm-selectionBackground, &.cm-focused .cm-selectionBackground": {
            backgroundColor: "color-mix(in oklch, var(--ring) 30%, transparent)",
        },
        ".prompt-variable": { borderRadius: "4px", outline: "1px solid var(--ring)", backgroundColor: "var(--muted)", fontSize: "0.85em", padding: "2px 4px", },
        ".cm-tooltip.cm-tooltip-autocomplete": {
            borderRadius: "var(--radius)",
            border: "1px solid var(--border)",
            backgroundColor: "var(--popover)",
            color: "var(--popover-foreground)",
            boxShadow: "0 4px 12px rgb(0 0 0 / 15%)",
        },
        "& .cm-tooltip.cm-tooltip-autocomplete > ul": {
            fontFamily: "inherit",
            fontSize: "0.875rem",
            minWidth: "min(12rem, 80vw)",
            maxWidth: "min(20rem, 80vw)",
            maxHeight: "14rem",
            padding: "4px",
        },
        "& .cm-tooltip.cm-tooltip-autocomplete > ul > li": {
            borderRadius: "calc(var(--radius) - 2px)",
            padding: "6px 10px",
            lineHeight: "1.25rem",
        },
        "& .cm-tooltip-autocomplete > ul > li[aria-selected], & .cm-tooltip-autocomplete > ul > li:hover": {
            backgroundColor: "var(--accent)",
            color: "var(--accent-foreground)",
        },
        ".cm-completionMatchedText": { textDecoration: "none", fontWeight: "600" },
    }),
    autocompletion({
        icons: false,
        override: [async context => {
            const match = context.matchBefore(/\{\{[^{}\r\n]*$/)
            if (!match) return null

            const values = session_agent_dynamicVariables
            if (!values || context.aborted) return null
            return {
                from: match.from + 2,
                validFor: /^[^{}\r\n]*$/,
                options: Object.keys(values).filter(name => name.trim() && !/[{}\r\n]/.test(name)).map(name => ({
                    label: name,
                    apply(view, completion, from, to) {
                        const tail = view.state.doc.sliceString(to, view.state.doc.lineAt(to).to)
                        const closing = /^[^{}]*\}\}/.exec(tail)?.[0] ?? ""
                        view.dispatch(insertCompletionText(view.state, `{{${completion.label}}}`, from - 2, to + closing.length), { annotations: pickedCompletion.of(completion) })
                    },
                })),
            }
        }],
    }),
]