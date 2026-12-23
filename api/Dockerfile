FROM oven/bun:1-alpine
WORKDIR /app

COPY package.json bun.lock ./
RUN bun install --frozen-lockfile --production

COPY prisma ./prisma
COPY prisma.config.ts ./
COPY src ./src
# generate only reads the schema; it never connects, so a placeholder URL is enough
RUN DATABASE_URL=postgresql://placeholder@localhost/placeholder bunx --bun prisma generate

ENV NODE_ENV=production
USER bun
EXPOSE 3000

# Apply pending migrations, then start the API
CMD ["sh", "-c", "bunx --bun prisma migrate deploy && bun src/index.ts"]
