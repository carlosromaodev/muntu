import { Module } from '@nestjs/common';
import { ChallengesService } from './challenges.service.js';
import { CompetitionsController } from './competitions.controller.js';
import { RacesService } from './races.service.js';
import { RelaysService } from './relays.service.js';

@Module({ controllers: [CompetitionsController], providers: [RacesService, RelaysService, ChallengesService], exports: [RelaysService] })
export class CompetitionsModule {}
