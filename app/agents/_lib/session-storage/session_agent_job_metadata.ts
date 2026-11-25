"use server"

import { cookies } from "next/headers";

export type Session_agent_JobMetadata = {
    agentId: string;
    session_dynamic_variables?: Record<string, string>;
};

export async function Session_agent_JobMetadata_DynamicVariables(action: "get" | "set" | "clear" = "get", variables: Record<string, string> = {}): Promise<Record<string, string>> {

    const store = await cookies();
    const key = "session_dynamic_variables_agent";

    if (action === "set") {
        store.set(key, JSON.stringify(variables), {
            httpOnly: true,
            secure: process.env.NODE_ENV === "production",
            sameSite: "lax",
            path: "/",
        });
    }

    if (action === "clear") store.delete(key);

    return JSON.parse(store.get(key)?.value ?? "{}");
}