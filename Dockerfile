FROM node:22-alpine AS build
WORKDIR /app
COPY package*.json ./
RUN npm ci
COPY . .
ARG PUBLIC_GHL_WEBHOOK_URL=""
ARG PUBLIC_GTM_ID=""
ARG PUBLIC_GTM_LOADER_URL=""
ENV PUBLIC_GHL_WEBHOOK_URL=$PUBLIC_GHL_WEBHOOK_URL
ENV PUBLIC_GTM_ID=$PUBLIC_GTM_ID
ENV PUBLIC_GTM_LOADER_URL=$PUBLIC_GTM_LOADER_URL
RUN npm run build

FROM nginx:1.27-alpine
COPY nginx.conf /etc/nginx/conf.d/default.conf
COPY --from=build /app/dist /usr/share/nginx/html
EXPOSE 80
