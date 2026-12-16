import { Body, Controller, Get, Post } from '@nestjs/common';
import { MicroService } from './micro.service.js';

@Controller('v1/micro')
export class MicroController {
  private readonly micro: MicroService;

  constructor(micro: MicroService) {
    this.micro = micro;
  }

  @Post('notify/service-state')
  setState(@Body() body: { online: boolean }) {
    return this.micro.setNotificationServiceState(body.online);
  }

  @Post('notify')
  notify(@Body() body: { id: string; message: string }) {
    return this.micro.enqueueNotification(body.id, body.message);
  }

  @Get('notify/delivered')
  delivered() {
    return this.micro.getDelivered();
  }

  @Post('saga/upgrade')
  upgrade(@Body() body: { tenantId: string; targetPlan: 'PRO' | 'BUSINESS'; simulateFail?: boolean }) {
    return this.micro.runUpgradePlanSaga(body.tenantId, body.targetPlan, body.simulateFail ?? false);
  }
}
