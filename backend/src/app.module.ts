import { openCheckedDataSource } from './database/checked-data-source';
import { SchemaCompatibilityError } from './database/schema-compatibility';
import { databaseOptions } from './database/database-options';
import { RolesGuard } from './auth/guards/roles.guard';
import { validateEnvironment } from './auth/auth.config';
import { Module } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { TypeOrmModule } from '@nestjs/typeorm';
import { APP_GUARD } from '@nestjs/core';
import { AppController } from './app.controller';
import { AppService } from './app.service';
import { TestsModule } from './tests/tests.module';
import { ResultadosModule } from './resultados/resultados.module';
import { AuthModule } from './auth/auth.module';
import { GruposModule } from './grupos/grupos.module';
import { PreguntasModule } from './preguntas/preguntas.module';
import { JwtAuthGuard } from './auth/guards/jwt-auth.guard';

@Module({
  imports: [
    ConfigModule.forRoot({ isGlobal: true, validate: validateEnvironment }),

    TypeOrmModule.forRootAsync({
      useFactory: () => ({
        ...databaseOptions(),
        autoLoadEntities: true,
        retryAttempts: 3,
        toRetry: (error: unknown) =>
          !(error instanceof SchemaCompatibilityError),
      }),
      dataSourceFactory: openCheckedDataSource,
    }),

    AuthModule,
    TestsModule,
    ResultadosModule,
    GruposModule,
    PreguntasModule,
  ],
  controllers: [AppController],
  providers: [
    AppService,
    {
      provide: APP_GUARD,
      useClass: JwtAuthGuard,
    },
    { provide: APP_GUARD, useClass: RolesGuard },
  ],
})
export class AppModule {}
