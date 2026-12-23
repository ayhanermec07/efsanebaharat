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
