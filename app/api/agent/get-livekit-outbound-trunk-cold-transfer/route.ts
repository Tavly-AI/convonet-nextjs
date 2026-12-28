import { prisma } from "@/lib/prisma";

export async function GET(request: Request) {

    const phoneNumber = new URL(request.url).searchParams.get("phoneNumber")?.trim();
    if (!phoneNumber) { return Response.json({ error: "phoneNumber is required." }, { status: 400 }); }

    const number = await prisma.phoneNumber.findUnique({
        where: { phoneNumber },
        select: {
            sipTrunkConnection: { select: { livekitOutboundTrunkId: true } },
        },
    });

    const trunkId = number?.sipTrunkConnection?.livekitOutboundTrunkId;
    if (!trunkId) { return Response.json({ error: "No outbound trunk configured for this number." }, { status: 404 }); }

    return Response.json({ trunkId });
}
