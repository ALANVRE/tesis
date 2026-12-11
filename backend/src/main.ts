import { isIP } from 'node:net';
import type { Request, Response, NextFunction } from 'express';
import { NestFactory } from '@nestjs/core';
import { ValidationPipe } from '@nestjs/common';
import { AppModule } from './app.module';
import { AllExceptionsFilter } from './common/filters/http-exception.filter';
import { demoAccess } from './demo-access';

async function bootstrap() {
  const host = process.env.HOST;
  if (host !== undefined && isIP(host) === 0) {
    throw new Error('HOST debe ser una dirección IP válida');
  }

  const demo = demoAccess();
  const app = await NestFactory.create(AppModule);
  if (demo) app.use(demo.middleware);

  const corsOrigin =
    demo?.origin ?? process.env.CORS_ORIGIN ?? 'http://localhost:5173';
  app.enableCors({
    origin: corsOrigin.split(',').map((o) => o.trim()),
    exposedHeaders: ['X-Catalog-Version', 'X-Publication-Version'],
  });

  app.use((_request: Request, response: Response, next: NextFunction) => {
    response.setHeader('Cache-Control', 'no-store');
    next();
  });
  app.setGlobalPrefix('api');

  app.useGlobalPipes(
    new ValidationPipe({
      whitelist: true,
      forbidNonWhitelisted: true,
      transform: true,
    }),
  );

  app.useGlobalFilters(new AllExceptionsFilter());

  const port = process.env.PORT ?? 3000;
  if (host === undefined) {
    await app.listen(port);
  } else {
    await app.listen(port, host);
  }
}

void bootstrap();
