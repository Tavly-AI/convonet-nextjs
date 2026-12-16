import { prisma } from "@/lib/prisma"
import { OAuth2Client } from "google-auth-library"
import jwt from "jsonwebtoken"
import { cookies } from "next/headers"
import { NextResponse } from "next/server"
import { AUTH_TOKEN } from "@/lib/constants"

const ONE_MONTH_SECONDS = 60 * 60 * 24 * 30
const googleClientId = process.env.NEXT_PUBLIC_GOOGLE_CLIENT_ID
const jwtSecret = process.env.JWT_SECRET

export type JwtLoginPayload = {
    userId: number
    name: string
    email: string
    google_hosted_picture_url?: string
}

export async function POST(request: Request) {
    if (!googleClientId || !jwtSecret) {
        return NextResponse.json(
            { error: "Google authentication is not configured." },
            { status: 500 }
        )
    }

    try {
        const { credential } = (await request.json()) as { credential?: unknown }
        const googleUser = await verifyGoogleCredential(credential, googleClientId)

        const user = await prisma.$transaction(async (tx) => {
            const existingUser = await tx.user.findUnique({
                where: { sub: googleUser.sub },
                select: { id: true },
            })

            // handle login
            if (existingUser) {
                return tx.user.update({
                    where: { id: existingUser.id },
                    data: { email: googleUser.email },
                })
            }

            // handle signups
            const newUser = await tx.user.create({
                data: {
                    sub: googleUser.sub,
                    email: googleUser.email,
                    createdWorkspaces: {
                        create: { name: "My Workspace" },
                    },
                },
                include: { createdWorkspaces: { select: { id: true } } },
            })

            const workspaceId = newUser.createdWorkspaces[0].id
            return tx.user.update({
                where: { id: newUser.id },
                data: {
                    workspaceId,
                    workspaceMemberships: {
                        create: { workspaceId, role: "ADMIN" },
                    },
                },
            })
        })

        const token = jwt.sign({
            userId: user.id,
            name: googleUser.email.split("@")[0],
            email: googleUser.email,
            google_hosted_picture_url: googleUser.google_hosted_picture_url,
        } satisfies JwtLoginPayload, jwtSecret, {
            expiresIn: "30d",
        })

        const cookieStore = await cookies()
        cookieStore.set({
            name: AUTH_TOKEN,
            value: token,
            httpOnly: true,
            secure: process.env.NODE_ENV === "production",
            sameSite: "lax",
            path: "/",
            maxAge: ONE_MONTH_SECONDS,
        })

        return NextResponse.json({ success: true })
    } catch (error) {
        console.error("Google login failed:", error)
        return NextResponse.json(
            { error: "Google login failed." },
            { status: 401 }
        )
    }
}

async function verifyGoogleCredential(
    credential: unknown,
    clientId: string
) {
    if (typeof credential !== "string" || !credential) {
        throw new Error("Google credential is required.")
    }

    const client = new OAuth2Client(clientId)
    const ticket = await client.verifyIdToken({
        idToken: credential,
        audience: clientId,
    })
    const payload = ticket.getPayload()

    if (!payload?.sub || !payload.email || !payload.email_verified) {
        throw new Error("Google account email is not verified.")
    }

    return {
        sub: payload.sub,
        email: payload.email,
        google_hosted_picture_url: payload.picture,
    }
}
