import { Injectable, NotFoundException } from '@nestjs/common';

import { PrismaService } from '../prisma/prisma.service.js';
import { seedStarterData } from './starter-data.js';
import type { UpdateProfileDto } from './users.schemas.js';
import { toUserView, type UserView } from './user.view.js';

@Injectable()
export class UsersService {
  constructor(private readonly prisma: PrismaService) {}

  async getProfile(userId: string): Promise<UserView> {
    const user = await this.prisma.user.findUnique({ where: { id: userId } });
    if (!user) throw new NotFoundException('User not found');
    return toUserView(user);
  }

  async updateProfile(
    userId: string,
    dto: UpdateProfileDto,
  ): Promise<UserView> {
    const { onboardingCompleted, ...rest } = dto;
    const user = await this.prisma.$transaction(async (tx) => {
      const updated = await tx.user.update({
        where: { id: userId },
        data: {
          ...rest,
          ...(onboardingCompleted === false && { onboardingCompletedAt: null }),
        },
      });
      if (!onboardingCompleted) return updated;

      // Only the request that flips the flag seeds, even if two race.
      const onboardingCompletedAt = new Date();
      const { count } = await tx.user.updateMany({
        where: { id: userId, onboardingCompletedAt: null },
        data: { onboardingCompletedAt },
      });
      if (count === 0) return updated;

      await seedStarterData(tx, userId, updated.currency);
      return { ...updated, onboardingCompletedAt };
    });
    return toUserView(user);
  }
}
