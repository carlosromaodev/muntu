import { Module, type DynamicModule } from '@nestjs/common';
import { ActivitiesModule } from './activities/activities.module.js';
import { AuthModule } from './auth/auth.module.js';
import { ChallengesModule } from './challenges/challenges.module.js';
import { CompetitionsModule } from './competitions/competitions.module.js';
import { CoreModule, type CoreOptions } from './core/core.module.js';
import { GroupsModule } from './groups/groups.module.js';
import { HealthController } from './health.controller.js';
import { ModerationModule } from './moderation/moderation.module.js';
import { PostsModule } from './posts/posts.module.js';
import { ProfileModule } from './profile/profile.module.js';
import { RewardsModule } from './rewards/rewards.module.js';
import { RoomsModule } from './rooms/rooms.module.js';
import { RoutesModule } from './routes/routes.module.js';
import { SocialModule } from './social/social.module.js';
import { TerritoryModule } from './territory/territory.module.js';
import { TrainingModule } from './training/training.module.js';
import { VoiceModule } from './voice/voice.module.js';
import { WalletModule } from './wallet/wallet.module.js';

/** Módulos por domínio. Cada um só fala com os outros pelos seus serviços. */
@Module({})
export class AppModule {
  static forRoot(core: CoreOptions): DynamicModule {
    return {
      module: AppModule,
      imports: [CoreModule.forRoot(core), WalletModule, AuthModule, ProfileModule, ActivitiesModule, TerritoryModule, CompetitionsModule, SocialModule, RewardsModule, TrainingModule, VoiceModule, RoomsModule, ChallengesModule, GroupsModule, ModerationModule, PostsModule, RoutesModule],
      controllers: [HealthController],
    };
  }
}
