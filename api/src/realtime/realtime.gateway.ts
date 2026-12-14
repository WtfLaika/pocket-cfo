import { Logger, OnModuleDestroy } from '@nestjs/common';
import { EventEmitter2 } from '@nestjs/event-emitter';
import {
  OnGatewayConnection,
  OnGatewayInit,
  WebSocketGateway,
  WebSocketServer,
} from '@nestjs/websockets';
import type { Server, Socket } from 'socket.io';

import { TokenService } from '../auth/token.service.js';
import {
  DomainEvent,
  USER_DELETED_EVENT,
  USER_SESSIONS_ENDED_EVENT,
  type DomainEventName,
  type UserEvent,
} from '../common/events.js';

const userRoom = (userId: string) => `user:${userId}`;

/** The longest delay `setTimeout` accepts; longer ones fire immediately. */
const MAX_TIMER_MS = 2 ** 31 - 1;

/**
 * Pushes domain events to the signed-in user only. Clients connect with
 * `io(url, { auth: { token: accessToken } })`; the handshake is rejected
 * before any message handling when the token is missing or invalid. The server
 * disconnects the socket when that token expires; the client has to refresh and
 * connect again.
 */
@WebSocketGateway({
  namespace: 'realtime',
  transports: ['websocket', 'polling'],
})
export class RealtimeGateway
  implements OnGatewayInit, OnGatewayConnection, OnModuleDestroy
{
  private readonly logger = new Logger(RealtimeGateway.name);
  private readonly listeners = new Map<
    DomainEventName,
    (event: UserEvent) => void
  >();

  @WebSocketServer()
  private server!: Server;

  constructor(
    private readonly tokens: TokenService,
    private readonly events: EventEmitter2,
  ) {}

  afterInit(server: Server) {
    server.use(async (socket: Socket, next) => {
      const token: unknown = socket.handshake.auth?.['token'];
      if (typeof token !== 'string') return next(new Error('unauthorized'));
      try {
        const { userId, expiresAt } =
          await this.tokens.verifyAccessToken(token);
        socket.data.userId = userId;
        socket.data.expiresAt = expiresAt.getTime();
        await socket.join(userRoom(userId));
        next();
      } catch {
        next(new Error('unauthorized'));
      }
    });

    for (const name of Object.values(DomainEvent)) {
      const listener = ({ userId, payload }: UserEvent) => {
        this.server.to(userRoom(userId)).emit(name, payload);
      };
      this.listeners.set(name, listener);
      this.events.on(name, listener);
    }
    this.events.on(USER_DELETED_EVENT, this.closeUserSockets);
    this.events.on(USER_SESSIONS_ENDED_EVENT, this.closeUserSockets);
    this.logger.log('Realtime gateway ready');
  }

  /** A deleted account, or one signed out everywhere, must not keep listening until its token expires. */
  private readonly closeUserSockets = (userId: string) => {
    this.server.in(userRoom(userId)).disconnectSockets(true);
  };

  handleConnection(socket: Socket) {
    // Authorization lasts only as long as the token that opened the connection.
    const remainingMs = (socket.data.expiresAt as number) - Date.now();
    const expiry = setTimeout(
      () => socket.disconnect(true),
      Math.min(remainingMs, MAX_TIMER_MS),
    );
    socket.once('disconnect', () => clearTimeout(expiry));
  }

  onModuleDestroy() {
    for (const [name, listener] of this.listeners)
      this.events.off(name, listener);
    this.listeners.clear();
    this.events.off(USER_DELETED_EVENT, this.closeUserSockets);
    this.events.off(USER_SESSIONS_ENDED_EVENT, this.closeUserSockets);
  }
}
