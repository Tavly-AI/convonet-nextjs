import { LIVEKIT_URL_OPTIONS } from '../../../lib/constants.ts';
import { voice, type JobContext } from '@livekit/agents';
import { EgressClient } from 'livekit-server-sdk';

export function registerAutoEgress_StopEgressManualy(ctx: JobContext, session: voice.AgentSession) {
    const roomName = ctx.job.room?.name;
    if (!roomName) throw new Error('Room name is missing from job');

    let stopEgressTask: Promise<void> | undefined;
    session.once(voice.AgentSessionEventTypes.Close, (event) => {
        if (event.reason === voice.CloseReason.PARTICIPANT_DISCONNECTED) {
            stopEgressTask = stopRoomCompositeEgress(roomName);
        }
    });
    ctx.addShutdownCallback(async () => { await stopEgressTask; });
}

async function stopRoomCompositeEgress(roomName: string): Promise<void> {
    try {
        const egress = new EgressClient(LIVEKIT_URL_OPTIONS.DEFAULT, process.env.LIVEKIT_API_KEY!, process.env.LIVEKIT_API_SECRET!);

        const recordings = await egress.listEgress({ roomName, active: true });
        await Promise.all(recordings.filter((recording) => recording.request.case === 'roomComposite')
            .map(async ({ egressId }) => {
                try {
                    await egress.stopEgress(egressId);
                } catch (error) {
                    console.warn('Failed to stop LiveKit egress', { roomName, egressId, error });
                }
            }));
    } catch (error) {
        console.warn('Failed to list LiveKit egress', { roomName, error });
    }
}
