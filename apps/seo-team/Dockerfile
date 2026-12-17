# One image, two roles. ROLE=web runs Next.js; ROLE=worker runs migrations, then the schedule and jobs.
FROM node:22-slim AS base
RUN corepack enable pnpm

FROM base AS build
WORKDIR /app
COPY package.json pnpm-lock.yaml pnpm-workspace.yaml ./
RUN pnpm install --frozen-lockfile
COPY . .
RUN pnpm build

FROM base AS runtime
WORKDIR /app
RUN groupadd -g 1001 app && useradd -u 1001 -g app -m app
# The worker runs Claude through the CLI. Pinned: after any upgrade, run one test call (the worker does at start).
# Never --bare (it ignores CLAUDE_CODE_OAUTH_TOKEN), and never ANTHROPIC_API_KEY (it would bill the API, not the plan).
RUN npm i -g @anthropic-ai/claude-code@2.1.296 && npm cache clean --force

# web: the standalone server
COPY --from=build --chown=app:app /app/.next/standalone ./
COPY --from=build --chown=app:app /app/.next/static ./.next/static
COPY --from=build --chown=app:app /app/public ./public
# worker: TypeScript run by tsx, migrations by drizzle-kit
COPY --from=build --chown=app:app /app/node_modules ./node_modules
COPY --from=build --chown=app:app /app/src ./src
COPY --from=build --chown=app:app /app/scripts ./scripts
COPY --from=build --chown=app:app /app/drizzle ./drizzle
COPY --from=build --chown=app:app /app/prompts ./prompts
COPY --from=build --chown=app:app /app/schemas ./schemas
COPY --from=build --chown=app:app /app/drizzle.config.ts /app/tsconfig.json /app/package.json ./
COPY --chown=app:app docker/entrypoint.sh ./docker/entrypoint.sh
RUN chmod +x ./docker/entrypoint.sh

USER app
ENV NODE_ENV=production PORT=3000 HOSTNAME=0.0.0.0 NEXT_TELEMETRY_DISABLED=1
EXPOSE 3000
ENTRYPOINT ["./docker/entrypoint.sh"]
