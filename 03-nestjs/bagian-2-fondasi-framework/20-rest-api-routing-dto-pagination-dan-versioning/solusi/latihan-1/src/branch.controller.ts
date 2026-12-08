import {
  BadRequestException,
  Body,
  Controller,
  Get,
  Header,
  HttpCode,
  HttpStatus,
  Param,
  Post,
  Query,
  Res,
} from '@nestjs/common';

export interface HeaderWriter {
  setHeader(name: string, value: string): unknown;
}

export interface BranchSummaryDto {
  tenant: string;
  branchCode: string;
  city: string;
  timeZone: string;
}

export interface CreateBranchInput {
  branchCode?: string;
  city?: string;
  timeZone?: string;
}

@Controller('tenants/:tenant/branches')
export class BranchController {
  private readonly branches: BranchSummaryDto[] = [
    {
      tenant: 'salon-melati',
      branchCode: 'jkt-kemang',
      city: 'Jakarta Selatan',
      timeZone: 'Asia/Jakarta',
    },
    {
      tenant: 'studio-senja',
      branchCode: 'dps-canggu',
      city: 'Badung',
      timeZone: 'Asia/Makassar',
    },
  ];

  @Get()
  listByTenant(
    @Param('tenant') tenant: string,
    @Query('city') city?: string,
  ): BranchSummaryDto[] {
    return this.branches.filter(
      (item) =>
        item.tenant === tenant &&
        (!city || item.city.toLowerCase().includes(city.toLowerCase())),
    );
  }

  @Post()
  @HttpCode(HttpStatus.CREATED)
  @Header('X-Tenant-Boundary', 'strict')
  createBranch(
    @Param('tenant') tenant: string,
    @Body() body: CreateBranchInput,
    @Res({ passthrough: true }) res: HeaderWriter,
  ): BranchSummaryDto {
    if (!body.branchCode || !body.city || !body.timeZone) {
      throw new BadRequestException(
        'Field branchCode, city, dan timeZone wajib diisi.',
      );
    }

    const created: BranchSummaryDto = {
      tenant,
      branchCode: body.branchCode.toLowerCase(),
      city: body.city.trim(),
      timeZone: body.timeZone.trim(),
    };
    this.branches.push(created);

    res.setHeader(
      'Location',
      `/tenants/${tenant}/branches/${created.branchCode}`,
    );
    return created;
  }
}
