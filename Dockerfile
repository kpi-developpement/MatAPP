# ---------- Build: dependencies + frontend (Vite) ----------
FROM node:22-alpine AS build
WORKDIR /app

COPY package.json ./
RUN npm install --no-audit --no-fund

COPY . .
RUN npm run build

# ---------- Runtime: Express server (tsx) serving dist/ + API ----------
FROM node:22-alpine
WORKDIR /app

ENV NODE_ENV=production
ENV PORT=2763

COPY --from=build /app/node_modules ./node_modules
COPY --from=build /app/dist ./dist
COPY package.json server.ts tsconfig.json firebase-applet-config.json ./
COPY src ./src

EXPOSE 2763
CMD ["npx", "tsx", "server.ts"]
