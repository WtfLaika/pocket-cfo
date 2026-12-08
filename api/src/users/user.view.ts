import type { User } from '../generated/prisma/client.js';

export interface UserView {
  id: string;
  email: string;
  displayName: string;
  currency: User['currency'];
  locale: User['locale'];
  onboardingCompleted: boolean;
  createdAt: string;
}

export function toUserView(user: User): UserView {
  return {
    id: user.id,
    email: user.email,
    displayName: user.displayName,
    currency: user.currency,
    locale: user.locale,
    onboardingCompleted: user.onboardingCompletedAt !== null,
    createdAt: user.createdAt.toISOString(),
  };
}
