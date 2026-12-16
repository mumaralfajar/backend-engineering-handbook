import { Module } from '@nestjs/common';
import { FilesNotifController } from './files-notif.controller.js';
import { NotificationService } from './notification.service.js';
import { FILES_CLOCK, SIGNING_SECRET, StorageService } from './storage.service.js';

@Module({
  controllers: [FilesNotifController],
  providers: [
    StorageService,
    NotificationService,
    {
      provide: FILES_CLOCK,
      useValue: () => new Date(),
    },
    {
      provide: SIGNING_SECRET,
      useValue: 'local-seaweedfs-signing-secret',
    },
  ],
})
export class AppModule {}
