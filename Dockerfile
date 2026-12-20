FROM node:24-bookworm-slim
WORKDIR /app
ENV PLAYWRIGHT_BROWSERS_PATH=/ms-playwright
COPY package*.json ./
RUN npm ci && npx playwright install --with-deps chromium
COPY . .
RUN mkdir -p /app/data && chown -R node:node /app && chmod -R a+rX /ms-playwright
USER node
ENV NO_CHROME_SANDBOX=1
CMD ["node","src/server.mjs"]
