import { Module } from '@nestjs/common';
import { AuthController } from './auth.controller.js';
import { AuthService } from './auth.service.js';
import { SocialService } from './social.service.js';

@Module({ controllers: [AuthController], providers: [AuthService, SocialService] })
export class AuthModule {}
