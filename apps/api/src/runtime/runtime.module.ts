import { Module } from '@nestjs/common';
import { CustomerRuntimeController } from './customer-runtime.controller';
import { CustomerRuntimeService } from './customer-runtime.service';

@Module({
  controllers: [CustomerRuntimeController],
  providers: [CustomerRuntimeService],
  exports: [CustomerRuntimeService],
})
export class RuntimeModule {}
