import "reflect-metadata";
import { NestFactory } from "@nestjs/core";
import { SwaggerModule, DocumentBuilder } from "@nestjs/swagger";
import { writeFileSync } from "node:fs";
import { AppModule } from "../src/app.module";

async function main(): Promise<void> {
  const app = await NestFactory.create(AppModule, { logger: false });
  app.setGlobalPrefix("api/v1");
  try {
    const document = SwaggerModule.createDocument(
      app,
      new DocumentBuilder()
        .setTitle("BuildKit API")
        .setVersion("1")
        .addBearerAuth()
        .build(),
    );
    writeFileSync("openapi.json", JSON.stringify(document, null, 2) + "\n");
  } finally {
    await app.close();
  }
}
void main();
