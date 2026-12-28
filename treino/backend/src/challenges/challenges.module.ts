import { Module } from '@nestjs/common';
import { RoomsModule } from '../rooms/rooms.module.js';
import { ChallengesController } from './challenges.controller.js';
import { ChallengesService } from './challenges.service.js';

@Module({ imports: [RoomsModule], controllers: [ChallengesController], providers: [ChallengesService] })
export class ChallengesModule {}
