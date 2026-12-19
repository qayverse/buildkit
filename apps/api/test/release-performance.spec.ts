import { randomUUID } from "node:crypto";
import { writeFileSync, mkdirSync } from "node:fs";
import { resolve } from "node:path";
import { Test } from "@nestjs/testing";
import type { INestApplication } from "@nestjs/common";
import request from "supertest";
import { afterAll, beforeAll, describe, it, expect } from "vitest";
import { AppModule } from "../src/app.module";
import { configureApp } from "../src/main";
import { SupabaseJwtVerifier } from "../src/auth/supabase-jwt.verifier";
import { PrismaService } from "../src/prisma/prisma.service";
describe.skipIf(process.env.BE15_PERF_TESTS !== "true")(
  "BE-15 measured local endpoint budgets",
  () => {
    let app: INestApplication, workspace: string, slug: string;
    let queries = 0;
    const user = randomUUID(),
      before = process.env.PRISMA_QUERY_METRICS,
      rate = process.env.RATE_LIMIT_ENABLED;
    beforeAll(async () => {
      const url = new URL(process.env.DATABASE_URL ?? "");
      if (url.hostname !== "127.0.0.1" || url.pathname !== "/buildkit_local")
        throw Error("Isolated local DB required");
      process.env.PRISMA_QUERY_METRICS = "true";
      process.env.RATE_LIMIT_ENABLED = "false";
      const mod = await Test.createTestingModule({ imports: [AppModule] })
        .overrideProvider(SupabaseJwtVerifier)
        .useValue({
          verifyAccessToken: async () => ({
            userId: user,
            email: "perf@example.test",
            expiresAt: new Date(Date.now() + 60000).toISOString(),
            issuedAt: Math.floor(Date.now() / 1000),
          }),
        })
        .compile();
      app = configureApp(mod.createNestApplication());
      await app.init();
      app.get(PrismaService).$on("query", () => {
        queries++;
      });
      const made = await request(app.getHttpServer())
        .post("/api/v1/workspaces")
        .set("Authorization", "Bearer fixture")
        .send({
          name: "Local performance fixture",
          slug: "perf-" + randomUUID(),
        });
      expect(made.status).toBe(201);
      workspace = made.body.id;
      slug = "perf-tool-" + randomUUID();
      const tool = await request(app.getHttpServer())
        .post(`/api/v1/workspaces/${workspace}/widgets`)
        .set("Authorization", "Bearer fixture")
        .send({
          source: "template",
          templateId: "printing-quote",
          name: "Performance estimate",
          slug,
        });
      expect(tool.status).toBe(201);
      const path = `/api/v1/workspaces/${workspace}/widgets/${tool.body.id}`;
      await request(app.getHttpServer())
        .post(path + "/versions/" + tool.body.versions[0].id + "/approve")
        .set("Authorization", "Bearer fixture")
        .send({})
        .expect(200);
      await request(app.getHttpServer())
        .post(path + "/publish")
        .set("Authorization", "Bearer fixture")
        .set("If-Match", '"1"')
        .send({ versionId: tool.body.versions[0].id })
        .expect(200);
    }, 30000);
    afterAll(async () => {
      await app?.close();
      if (before === undefined) delete process.env.PRISMA_QUERY_METRICS;
      else process.env.PRISMA_QUERY_METRICS = before;
      if (rate === undefined) delete process.env.RATE_LIMIT_ENABLED;
      else process.env.RATE_LIMIT_ENABLED = rate;
    });
    const results:{endpoint:string;samples:number;p50ms:number;p95ms:number;maxQueries:number;maxQueriesIncludesTransactions:boolean}[]=[];
    for(const endpointName of ["workspace overview","public projection","public evaluate"] as const) it(endpointName+" meets the local p95/query budget",async()=>{
      const call=()=>endpointName==="workspace overview"?request(app.getHttpServer()).get(`/api/v1/workspaces/${workspace}/overview`).set("Authorization","Bearer fixture"):endpointName==="public projection"?request(app.getHttpServer()).get(`/api/v1/public/widgets/${slug}`):request(app.getHttpServer()).post(`/api/v1/public/widgets/${slug}/evaluate`).send({inputs:{quantity:100},recordAnalytics:false});
      for(let n=0;n<3;n++)expect((await call()).status).toBe(200);
      const ms:number[]=[],queryCounts:number[]=[];
      for(let n=0;n<30;n++){queries=0;const start=performance.now();const value=await call();ms.push(performance.now()-start);queryCounts.push(queries);expect(value.status).toBe(200);}
      ms.sort((a,b)=>a-b);const p95=Number(ms[Math.ceil(ms.length*.95)-1]?.toFixed(2));
      results.push({endpoint:endpointName,samples:30,p50ms:Number(ms[14]?.toFixed(2)),p95ms:p95,maxQueries:Math.max(...queryCounts),maxQueriesIncludesTransactions:true});
      mkdirSync(resolve('../../tmp'),{recursive:true});writeFileSync(resolve('../../tmp/be15-performance.json'),JSON.stringify({environment:'isolated loopback HTTP, PostgreSQL 17, Redis; single caller; 3 warmups then 30 samples per endpoint',results,proposedP95BudgetMs:500,notProductionLoadEvidence:true},null,2));
      expect(p95,endpointName).toBeLessThanOrEqual(500);expect(Math.max(...queryCounts),endpointName).toBeGreaterThan(0);expect(Math.max(...queryCounts),endpointName).toBeLessThanOrEqual(80);
    },30000);
  },
);
