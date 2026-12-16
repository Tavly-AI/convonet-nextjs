import { parsePhoneNumberFromString } from "libphonenumber-js"

// ====================================================================================
// ======================== HANDLE ALLOWED COUNTRIES ==================================
// ====================================================================================

export function check_allowed_outbound_countries_in_outbound_call_agent(allowedCountries: unknown, destinationNumber: string, batchCallId?: string,): { country: string | undefined } | { error: string } {

  const destination = parsePhoneNumberFromString(destinationNumber)
  const country = destination?.country

  if (allowedCountries == null) return { country }
  if (Array.isArray(allowedCountries)) {
    if (allowedCountries.length === 0) return { country }
    if (destination?.country && destination.isValid() && allowedCountries.includes(destination.country)) return { country }
  }

  const error = "The destination is outside the allowed outbound countries for this phone number."
  if (batchCallId) throw new Error(error)
  return { error }
}
