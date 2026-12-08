import { Injectable, Module } from '@nestjs/common';
import { ConfigModule, ConfigService } from '@nestjs/config';

@Injectable()
export class EnvLookupService {
  private readonly configService: ConfigService;

  public constructor(configService: ConfigService) {
    this.configService = configService;
  }

  public snapshot(): {
    appTitle: string;
    queueName: string;
    osOverrideKey: string;
  } {
    return {
      appTitle: this.configService.get<string>('LAT3_APP_TITLE', 'missing'),
      queueName: this.configService.get<string>('LAT3_QUEUE_NAME', 'missing'),
      osOverrideKey: this.configService.get<string>('LAT3_OS_WINNER', 'missing'),
    };
  }
}

@Module({})
export class PrecedenceModule {
  public static forFiles(envFilePaths: string[]) {
    return {
      module: PrecedenceModule,
      imports: [
        ConfigModule.forRoot({
          envFilePath: envFilePaths,
        }),
      ],
      providers: [EnvLookupService],
      exports: [EnvLookupService],
    };
  }
}
