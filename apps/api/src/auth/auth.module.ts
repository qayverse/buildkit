import { Global, Module } from '@nestjs/common';
import { AuthController } from './auth.controller';
import { AuthGuard } from './auth.guard';
import { SupabaseJwtVerifier } from './supabase-jwt.verifier';

@Global()
@Module({
  controllers: [AuthController],
  providers: [SupabaseJwtVerifier, AuthGuard],
  exports: [SupabaseJwtVerifier, AuthGuard],
})
export class AuthModule {}
