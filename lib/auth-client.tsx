"use server"

import type { JwtLoginPayload } from "@/app/api/auth/google/route"
import jwt from "jsonwebtoken"
import { cookies } from "next/headers"
import { AUTH_TOKEN } from "./constants"

export async function Jwt_get_params_and_credentials(): Promise<JwtLoginPayload | null> {
    const token = (await cookies()).get(AUTH_TOKEN)?.value
    const secret = process.env.JWT_SECRET
    if (!token || !secret) return null

    try {
        const claims = jwt.verify(token, secret)
        if (typeof claims === "string" || typeof claims.userId !== "number" || typeof claims.name !== "string" || typeof claims.email !== "string") { return null }

        return {
            userId: claims.userId,
            name: claims.name,
            email: claims.email,
            google_hosted_picture_url: typeof claims.google_hosted_picture_url === "string" && claims.google_hosted_picture_url.trim() ? claims.google_hosted_picture_url : undefined,
        }
    } catch {
        return null
    }
}
