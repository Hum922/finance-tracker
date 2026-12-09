FROM node:22-alpine3.24

WORKDIR /app

COPY package.json package-lock.json ./
RUN npm ci --omit=dev && npm cache clean --force

COPY --chown=node:node . .

ENV NODE_ENV=production
ENV PORT=4000

USER node
EXPOSE 4000

CMD ["sh", "-c", "npm run migrate && exec npm start"]
