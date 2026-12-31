import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import test from 'node:test'

const conf = readFileSync(new URL('../nginx/default.conf.template', import.meta.url), 'utf8')

test('fiyatlı tedarikçi XML mağaza alan adından yayınlanmaz', () => {
  const block = conf.match(/location = \/urunler\.xml \{([^}]*)\}/)
  assert.ok(block, '/urunler.xml için açık bir kural olmalı (SPA 200 döndürmesin)')
  assert.match(block[1], /return 404;/)
  assert.ok(!/proxy_pass[^;]*urunler\.xml/.test(conf))
})

test('bulunamayan dosyanın 404 yanıtı önbelleğe alınmaz', () => {
  assert.match(conf, /map \$status \$not_found_cache \{\s*404 "no-store";\s*default "";\s*\}/)
  assert.match(conf, /add_header Cache-Control \$not_found_cache always;/)
  // Kendi add_header'ı olursa sunucu düzeyindeki başlıkları (no-store dahil) devralmaz.
  assert.doesNotMatch(conf.match(/location = \/404\.html \{([^}]*)\}/)[1], /add_header/)
})

test('hesap sayfaları doğrudan açılınca 404 dönmez: uygulamadaki rota nginx listesinde de vardır', () => {
  const app = readFileSync(new URL('../src/App.tsx', import.meta.url), 'utf8')
  const seo = readFileSync(new URL('../src/lib/seo.ts', import.meta.url), 'utf8')
  const shell = new RegExp(conf.match(/location ~ (\^\/\(admin\|\S+) \{/)[1])
  const routes = [...app.matchAll(/path="(\/[^":*]*)"/g)].map((m) => m[1])
  assert.ok(routes.includes('/bakiyem'))
  for (const route of routes) if (seo.includes(`'${route}': '`) && /^\/(xml-|bakiye|hesab|sepet|favori|sorular|bayi-|odeme-|sifre-|giris|kayit)/.test(route)) assert.match(route, shell, route)
})

test('yeni yayınlanan tarif gece derlemesinden önce de açılır', () => {
  assert.match(conf, /location \/tarif\/ \{[^}]*try_files \$uri\/index\.html \/spa\.html =404;/)
})
