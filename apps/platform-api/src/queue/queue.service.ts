import { Injectable, OnModuleDestroy } from "@nestjs/common";
import { Queue } from "bullmq";
import { QUEUE_DEPLOYMENTS } from "@mcp-builder/shared";

@Injectable()
export class QueueService implements OnModuleDestroy {
  readonly deploymentQueue: Queue;

  constructor() {
    const connection = { connection: { url: process.env.REDIS_URL || "redis://localhost:6379" } };
    this.deploymentQueue = new Queue(QUEUE_DEPLOYMENTS, connection);
  }

  async onModuleDestroy() {
    await this.deploymentQueue.close();
  }
}
