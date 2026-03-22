import { Module } from '@nestjs/common';
import { JwtModule } from '@nestjs/jwt';
import { PassportModule } from '@nestjs/passport';
import { ConfigModule, ConfigService } from '@nestjs/config';
import { AuthController } from './auth.controller';
import { AuthService } from './auth.service';
import { JwtStrategy } from './strategies/jwt.strategy';
import { UsersModule } from '../users/users.module';
import { AppwriteModule } from '../appwrite/appwrite.module';

/**
 * Authentication Module.
 * Provides JWT-based authentication for the application.
 * 
 * Configuration:
 * - JWT secret and expiration from environment variables
 * - Passport for JWT validation strategy
 * 
 * Dependencies:
 * - UsersModule for user lookup
 * - AppwriteModule for file uploads (profile images)
 * - AuditLogsModule (global) for logging
 */
@Module({
    imports: [
        UsersModule,
        AppwriteModule,
        PassportModule.register({ defaultStrategy: 'jwt' }),
        JwtModule.registerAsync({
            imports: [ConfigModule],
            useFactory: async (configService: ConfigService) => ({
                secret: configService.get<string>('JWT_SECRET'),
                signOptions: {
                    expiresIn: configService.get<string>('JWT_EXPIRES_IN', '15m'),
                },
            }),
            inject: [ConfigService],
        }),
    ],
    controllers: [AuthController],
    providers: [AuthService, JwtStrategy],
    exports: [AuthService, JwtModule],
})
export class AuthModule { }
