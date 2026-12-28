import { Module } from '@nestjs/common';
import { RoomsController } from './rooms.controller.js';
import { RoomsService } from './rooms.service.js';
import { MapRunController, MapRunService } from './map-run.js';

@Module({ controllers: [RoomsController, MapRunController], providers: [RoomsService, MapRunService], exports: [RoomsService] })
export class RoomsModule {}
