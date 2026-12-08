import {
  Injectable,
  Module,
  type BeforeApplicationShutdown,
  type OnApplicationShutdown,
  type OnModuleInit,
} from '@nestjs/common';

@Injectable()
export class LifecycleTrackerService
  implements OnModuleInit, BeforeApplicationShutdown, OnApplicationShutdown
{
  readonly events: string[] = [];

  onModuleInit(): void {
    this.events.push('onModuleInit');
  }

  beforeApplicationShutdown(signal?: string): void {
    this.events.push(`beforeApplicationShutdown:${signal ?? 'none'}`);
  }

  onApplicationShutdown(signal?: string): void {
    this.events.push(`onApplicationShutdown:${signal ?? 'none'}`);
  }
}

@Module({
  providers: [LifecycleTrackerService],
  exports: [LifecycleTrackerService],
})
export class LifecycleModule {}
