import { Module } from "@nestjs/common";
import { ConfigModule } from "@nestjs/config";
import { DeploymentsModule } from "./deployments/deployments.module";

@Module({
  imports: [ConfigModule.forRoot({ isGlobal: true }), DeploymentsModule]
})
export class AppModule {}
