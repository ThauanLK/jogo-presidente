import { CallHandler, Controller, ExecutionContext, Get, Header, HttpException, Injectable, NestInterceptor } from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { performance } from 'node:perf_hooks';
import { finalize, tap } from 'rxjs';

const boundaries = [25, 50, 100, 250, 500, 1000, 2500, 5000];
type RouteStats = { requests: number; clientErrors: number; serverErrors: number; totalMs: number; maxMs: number; histogram: number[] };

@Injectable()
export class RuntimeMetrics implements NestInterceptor {
  private readonly routes = new Map<string, RouteStats>();

  intercept(context: ExecutionContext, next: CallHandler) {
    const route = `${context.getClass().name}.${context.getHandler().name}`;
    if (context.getClass() === MetricsController) return next.handle();
    const start = performance.now();
    let status = 200;
    return next.handle().pipe(
      tap({ error: (error: unknown) => { status = error instanceof HttpException ? error.getStatus() : 500; } }),
      finalize(() => this.record(route, performance.now() - start, status)),
    );
  }

  private record(route: string, elapsed: number, status: number) {
    const stats = this.routes.get(route) ?? {
      requests: 0, clientErrors: 0, serverErrors: 0, totalMs: 0, maxMs: 0, histogram: Array(boundaries.length + 1).fill(0),
    };
    stats.requests++;
    stats.clientErrors += Number(status >= 400 && status < 500);
    stats.serverErrors += Number(status >= 500);
    stats.totalMs += elapsed;
    stats.maxMs = Math.max(stats.maxMs, elapsed);
    const bucket = boundaries.findIndex((boundary) => elapsed <= boundary);
    stats.histogram[bucket === -1 ? boundaries.length : bucket]++;
    this.routes.set(route, stats);
  }

  snapshot() {
    return {
      uptimeSeconds: Math.floor(process.uptime()), residentMemoryBytes: process.memoryUsage.rss(),
      routes: [...this.routes.entries()].map(([route, { requests, clientErrors, serverErrors, totalMs, maxMs, histogram }]) => {
        let count = 0;
        const percentile = histogram.findIndex((size) => {
          count += size;
          return count >= Math.ceil(requests * 0.95);
        });
        return { route, requests, clientErrors, serverErrors, averageMs: Math.round(totalMs / requests),
          maxMs: Math.round(maxMs), p95UpperBoundMs: boundaries[percentile] ?? null };
      }),
    };
  }
}

@ApiTags('operations')
@ApiBearerAuth()
@Controller('metrics')
export class MetricsController {
  constructor(private readonly metrics: RuntimeMetrics) {}

  @Get()
  @Header('Cache-Control', 'private, no-store')
  snapshot() {
    return this.metrics.snapshot();
  }
}
