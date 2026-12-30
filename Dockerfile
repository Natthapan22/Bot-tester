# เก็บเฉพาะเบราว์เซอร์และ dependency โค้ดเข้ามาตอนรันผ่าน volume จึงแก้ sites/ หรือ tests/ แล้วไม่ต้อง build ใหม่
ARG PLAYWRIGHT_VERSION
FROM mcr.microsoft.com/playwright:v${PLAYWRIGHT_VERSION}-noble
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci --ignore-scripts --no-audit --no-fund
ENV BOT_DOCKER=1
