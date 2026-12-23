# Etapas 1 e 2 rodam na arquitetura de quem compila: o resultado é só JavaScript,
# igual para amd64 e arm64 (Raspberry).
FROM --platform=$BUILDPLATFORM node:24-alpine AS deps
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci

FROM --platform=$BUILDPLATFORM node:24-alpine AS build
WORKDIR /app
COPY --from=deps /app/node_modules ./node_modules
COPY . .
# O navegador chama /api no mesmo endereço do site ("/"), e o Next repassa para a API
# pela rede do Docker (next.config.ts). Assim a imagem não depende do IP do servidor.
# As duas variáveis são gravadas na build: mudá-las ao subir o container não tem efeito.
ARG API_PROXY_URL=http://greefy-api:8080
ENV API_PROXY_URL=$API_PROXY_URL NEXT_PUBLIC_API_URL=/ NEXT_TELEMETRY_DISABLED=1
# O sharp (otimizador do next/image, que o app não usa) é binário da arquitetura da build
# e não rodaria no Raspberry; por isso sai da imagem.
RUN npm run build && rm -rf .next/standalone/node_modules/@img .next/standalone/node_modules/sharp

# Etapa 3: imagem final só com o servidor e os arquivos usados
FROM node:24-alpine
WORKDIR /app
ENV NODE_ENV=production NEXT_TELEMETRY_DISABLED=1 PORT=3000 HOSTNAME=0.0.0.0
COPY --from=build --chown=node:node /app/.next/standalone ./
COPY --from=build --chown=node:node /app/.next/static ./.next/static
COPY --from=build --chown=node:node /app/public ./public
USER node
EXPOSE 3000
CMD ["node", "server.js"]
