FROM node:20-alpine

# Dependências de build do better-sqlite3 (binding nativo)
RUN apk add --no-cache python3 make g++

WORKDIR /app

COPY package*.json ./
RUN npm install --production

COPY . .

RUN mkdir -p /app/db /app/uploads/kyc

EXPOSE 3000

CMD ["node", "server.js"]
