import { Socket, Server as SocketServer } from 'socket.io';
import { SOCKET_EVENTS, SOCKET_ROOMS } from '../../constant/socket';
import { SocketUser } from '../handshake';

/**
 * Example feature handler demonstrating:
 * - reading authenticated user from socket.data.user
 * - handling an incoming socket event
 * - joining/leaving a room
 * - responding with an ack callback (request/response pattern)
 * - emitting to a room or user
 */
export const registerExampleHandlers = (io: SocketServer, socket: Socket): void => {
    const user = socket.data.user as SocketUser | undefined;
    if (!user) return;

    // Listen for the "example" event
    socket.on(
        SOCKET_EVENTS.EXAMPLE,
        (
            payload: { message?: string; roomId?: string },
            ack?: (res: { success: boolean; data?: unknown; error?: string }) => void
        ) => {
            try {
                const { message = 'hello', roomId } = payload || {};

                // If a roomId is provided, socket joins that room
                if (roomId) {
                    socket.join(SOCKET_ROOMS.example(roomId));
                }

                const responseData = {
                    senderId: user.id,
                    message,
                    receivedAt: new Date().toISOString(),
                };

                // Broadcast to the example room if roomId provided
                if (roomId) {
                    io.to(SOCKET_ROOMS.example(roomId)).emit(SOCKET_EVENTS.EXAMPLE, responseData);
                }

                // Acknowledge receipt to the sender
                ack?.({
                    success: true,
                    data: responseData,
                });
            } catch (err) {
                ack?.({
                    success: false,
                    error: err instanceof Error ? err.message : 'Unknown error',
                });
            }
        }
    );
};

export default registerExampleHandlers;
