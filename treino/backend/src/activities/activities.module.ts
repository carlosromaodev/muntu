import { Module } from '@nestjs/common';
import { CompetitionsModule } from '../competitions/competitions.module.js';
import { TerritoryModule } from '../territory/territory.module.js';
import { ActivitiesController } from './activities.controller.js';
import { ActivitiesService } from './activities.service.js';

@Module({ imports: [TerritoryModule, CompetitionsModule], controllers: [ActivitiesController], providers: [ActivitiesService] })
export class ActivitiesModule {}
