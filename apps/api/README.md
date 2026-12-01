# apps/api

STIN 백엔드. NestJS 11 · Prisma 7 · PostgreSQL.

설치와 실행은 [루트 README](../../README.md)의 "로컬 실행 방법"을 따른다.

```bash
pnpm --filter api start:dev                  # http://localhost:3001
pnpm --filter api test                       # Jest 단위
pnpm --filter api test:e2e                   # Jest E2E
pnpm --filter api exec prisma migrate dev    # 스키마 변경 후
pnpm --filter api exec prisma db seed
```

작업 규칙(Prisma 7 주의, 스키마 변경 절차, 로깅)은 [AGENTS.md](AGENTS.md).
