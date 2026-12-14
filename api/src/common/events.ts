/** Domain events published through @nestjs/event-emitter and fanned out to clients by the realtime gateway. */
export const DomainEvent = {
  TransactionCreated: 'transaction.created',
  TransactionUpdated: 'transaction.updated',
  TransactionDeleted: 'transaction.deleted',
  AccountSynced: 'account.synced',
  SyncFailed: 'sync.failed',
} as const;

export type DomainEventName = (typeof DomainEvent)[keyof typeof DomainEvent];

export interface UserEvent<T = unknown> {
  userId: string;
  payload: T;
}

/**
 * Not `DomainEvent`s, so they are never relayed to clients. The realtime gateway
 * uses them to close that user's sockets: the account is gone, or every session
 * was ended on purpose.
 */
export const USER_DELETED_EVENT = 'user.deleted';
export const USER_SESSIONS_ENDED_EVENT = 'user.sessions-ended';
