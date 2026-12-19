# Tester copy of JobHunter for Railway (or any Docker host). Your own data never goes in the image:
# .dockerignore leaves out the database, storage/, resumes and .env files.
FROM node:22-slim
WORKDIR /app
RUN apt-get update && apt-get install -y --no-install-recommends openssl ca-certificates && rm -rf /var/lib/apt/lists/*
COPY package.json package-lock.json ./
COPY prisma/schema.prisma prisma/schema.sql ./prisma/
RUN npm ci
COPY . .
RUN npx prisma generate && npm run build
ENV NODE_ENV=production
CMD ["bash", "scripts/app/hosted-start.sh"]
