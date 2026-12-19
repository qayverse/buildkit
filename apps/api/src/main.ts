import "reflect-metadata";
import { INestApplication } from "@nestjs/common";
import { NestFactory } from "@nestjs/core";
import { AppModule } from "./app.module";
import { ApiExceptionFilter } from "./common/http-exception.filter";
import { requestContextMiddleware } from "./common/request-context";
import { json, urlencoded, raw } from "express";
import helmet from "helmet";
import { SwaggerModule, DocumentBuilder } from "@nestjs/swagger";

export function configureApp(app: INestApplication): INestApplication {
  app.setGlobalPrefix("api/v1");
  app.use(requestContextMiddleware);
  app.useGlobalFilters(new ApiExceptionFilter());
  app.use(
    helmet({
      contentSecurityPolicy: {
        directives: { defaultSrc: ["'none'"], frameAncestors: null },
      },
      frameguard: false,
    }),
  );
  app.use(
    "/api/v1/webhooks/billing",
    raw({ type: "application/json", limit: "64kb" }),
  );
  app.use(json({ limit: "256kb" }));
  app.use(urlencoded({ extended: false, limit: "32kb" }));

  const allowedOrigins = (process.env.CORS_ALLOWED_ORIGINS ?? "")
    .split(",")
    .map((origin) => origin.trim())
    .filter((origin) => origin.length > 0);

  if (allowedOrigins.length > 0) {
    app.enableCors({
      origin: allowedOrigins,
      credentials: true,
      methods: ["GET", "POST", "PATCH", "PUT", "DELETE", "OPTIONS"],
      allowedHeaders: [
        "Authorization",
        "Content-Type",
        "If-Match",
        "Idempotency-Key",
        "X-Request-Id",
      ],
      exposedHeaders: ["ETag", "X-Request-Id", "Retry-After"],
    });
  }

  const document = SwaggerModule.createDocument(
    app,
    new DocumentBuilder()
      .setTitle("BuildKit API")
      .setVersion("1")
      .addBearerAuth()
      .build(),
  );
  if (process.env.OPENAPI_ENABLED === "true")
    SwaggerModule.setup("api/docs", app, document);

  return app;
}

async function bootstrap(): Promise<void> {
  const app = await NestFactory.create(AppModule, { bodyParser: false });
  app.enableShutdownHooks();
  configureApp(app);
  const port = Number(process.env.PORT ?? 3001);
  await app.listen(port);
}

if (require.main === module) {
  void bootstrap();
}
