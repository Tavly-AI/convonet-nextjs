"use client"

import type { ComponentPropsWithoutRef } from "react"

type WebsiteCustomToggleSwitchProps = Omit<
    ComponentPropsWithoutRef<"input">,
    "type" | "role" | "children" | "className" | "aria-label"
> & {
    label: string
    className?: string
}

// Adapted from Uiverse.io by TimTrayler.
export function WebsiteCustomToggleSwitch({
    label,
    className,
    ...inputProps
}: WebsiteCustomToggleSwitchProps) {
    return (
        <label className={["website-toggle", className].filter(Boolean).join(" ")}>
            <input {...inputProps} type="checkbox" role="switch" aria-label={label} />

            <span className="website-toggle-track" aria-hidden="true">
                <span className="website-toggle-thumb" />
            </span>

            <style>{toggleStyles}</style>
        </label>
    )
}

const toggleStyles = `
  .website-toggle {
    position: relative;
    display: inline-block;
    flex: none;
    vertical-align: middle;
    width: 34px;
    height: 18px;
  }

  .website-toggle > input {
    position: absolute;
    width: 1px;
    height: 1px;
    opacity: 0;
  }

  .website-toggle-track {
    position: absolute;
    inset: 0;
    cursor: pointer;
    border-radius: 30px;
    background-color: #313033;
    transition: background-color 180ms ease;
  }

  .website-toggle-thumb {
    position: absolute;
    top: 2px;
    left: 2px;
    width: 14px;
    height: 14px;
    border-radius: 50%;
    background-color: #aeaaae;
    transform: translateX(0);
    transition:
      transform 260ms cubic-bezier(0.34, 1.56, 0.64, 1),
      background-color 180ms ease;
  }

  .website-toggle > input:checked + .website-toggle-track {
    background-color: #3a4b39;
  }

  .website-toggle > input:checked + .website-toggle-track .website-toggle-thumb {
    transform: translateX(16px);
    background-color: #84da89;
  }

  .website-toggle > input:focus-visible + .website-toggle-track {
    outline: 2px solid #84da89;
    outline-offset: 2px;
  }

  .website-toggle > input:disabled + .website-toggle-track {
    cursor: not-allowed;
    opacity: 0.5;
  }
`