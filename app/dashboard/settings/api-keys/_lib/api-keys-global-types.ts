import type { ApiKey } from "@/generated/prisma/client"
import type { ApiKeyType } from "@/generated/prisma/enums"


export type ApiKeyTypes = {
    Type: ApiKeyType
    Access: "No access" | "Read" | "Edit"

    Private: Pick<ApiKey, "name"> & {
        type: "PRIVATE"
        permissions: Partial<Record<string, ApiKeyTypes["Access"]>> | null
    }

    Public: Pick<ApiKey, "name" | "domains" | "recaptcha" | "fraudProtection"> & {
        type: "PUBLIC"
    }
}