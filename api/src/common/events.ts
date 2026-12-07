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
