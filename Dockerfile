FROM node:22-alpine AS build
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci
COPY . .
ARG VITE_SUPABASE_URL
ARG VITE_SUPABASE_ANON_KEY
ARG VITE_MEDIA_BASE_URL
ARG VITE_MEDIA_TRANSFORMS=false
RUN test -n "$VITE_SUPABASE_URL" && test -n "$VITE_SUPABASE_ANON_KEY" && npm run build
# Arama motorları ve yapay zekâ botları için ön-üretilmiş sayfalar, sitemap, llms.txt ve
# eski ürün adresi yönlendirmeleri; katalog okunamazsa sabit sayfalarla devam eder.
RUN VITE_SUPABASE_URL="$VITE_SUPABASE_URL" VITE_SUPABASE_ANON_KEY="$VITE_SUPABASE_ANON_KEY" node scripts/prerender.mjs

FROM nginx:1.27-alpine
ARG VITE_SUPABASE_URL
ENV SUPABASE_ORIGIN=$VITE_SUPABASE_URL
COPY nginx/default.conf.template /etc/nginx/templates/default.conf.template
COPY --from=build /app/dist /usr/share/nginx/html
COPY --from=build /app/dist-nginx/redirects.conf /etc/nginx/snippets/redirects.conf
HEALTHCHECK --interval=30s --timeout=3s --start-period=10s --retries=3 CMD wget -q -O /dev/null http://127.0.0.1/healthz || exit 1
