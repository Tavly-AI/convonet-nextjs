"use client"

import { useState } from "react"
import { GlobeIcon, NetworkIcon } from "lucide-react"

import { WebsiteCustomDropdown } from "./website-custom-dropdown"

type DropdownOption = {
  value: string
  label: string
  description?: string
}

type WebsiteCustomDropdownServerProps = {
  id?: string
  name?: string
  defaultValue: string
  options: DropdownOption[]
  label?: string
  icon?: keyof typeof dropdownIcons
}

const dropdownIcons = {
  globe: GlobeIcon,
  network: NetworkIcon,
}

export function WebsiteCustomDropdownServer({
  defaultValue,
  name,
  options,
  icon,
  ...props
}: WebsiteCustomDropdownServerProps) {
  const [value, setValue] = useState(defaultValue)

  return (
    <>
      {name && <input type="hidden" name={name} value={value} />}
      <WebsiteCustomDropdown
        {...props}
        options={icon ? options.map((option) => ({ ...option, icon: dropdownIcons[icon] })) : options}
        value={value}
        onValueChange={setValue}
      />
    </>
  )
}
