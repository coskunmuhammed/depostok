#!/usr/bin/env bash
# Tek komutluk yerel kurulum: npm run setup
# Gereken: Node 22 (.nvmrc) ve Docker (docker compose).
set -euo pipefail

cd "$(dirname "$0")/.."

fail() { echo "❌ $1" >&2; exit 1; }

node_major="$(node -p 'process.versions.node.split(".")[0]' 2>/dev/null || echo 0)"
[ "$node_major" = "22" ] || fail "Node 22 gerekli (bulunan: $(node -v 2>/dev/null || echo yok)). nvm use veya mise kullanın; .nvmrc dosyasına bakın."
command -v docker >/dev/null 2>&1 || fail "Docker bulunamadı."

random_secret() { node -e 'process.stdout.write(require("crypto").randomBytes(24).toString("hex"))'; }

if [ ! -f .env ]; then
  echo "📝 .env oluşturuluyor (.env.example kopyalanıyor, sırlar rastgele üretiliyor)..."
  cp .env.example .env
  db_password="$(random_secret)"
  app_password="$(random_secret)"
  # Dosya kopyalandıktan sonra her CHANGE_ME yerine kendi rastgele değerini koyuyoruz; sıra önemli değil.
  node -e '
    const fs = require("fs");
    let text = fs.readFileSync(".env", "utf8");
    const map = {
      POSTGRES_PASSWORD: process.argv[1],
      DATABASE_URL: process.argv[1],
      APP_DB_PASSWORD: process.argv[2],
      RUNTIME_DATABASE_URL: process.argv[2],
      JWT_SECRET: process.argv[3],
      ADMIN_SEED_PASSWORD: process.argv[4],
      SETUP_TOKEN: process.argv[5],
    };
    text = text.split("\n").map((line) => {
      const key = line.split("=")[0];
      if (!(key in map) || !line.includes("CHANGE_ME")) return line;
      return line.replace("CHANGE_ME", map[key]);
    }).join("\n");
    fs.writeFileSync(".env", text);
  ' "$db_password" "$app_password" "$(random_secret)" "$(random_secret)" "$(random_secret)" "$(random_secret)"
  chmod 600 .env
else
  echo "ℹ️ .env zaten var; değerleri olduğu gibi kullanılıyor."
fi

if grep -v "^#" .env | grep -q "CHANGE_ME"; then
  fail ".env içinde hâlâ CHANGE_ME var. Değerleri düzenleyin veya .env dosyasını silip tekrar çalıştırın."
fi

set -a
# shellcheck disable=SC1091
. ./.env
set +a

echo "🐘 PostgreSQL 16 başlatılıyor..."
docker compose up -d postgres

echo "⏳ Veritabanının hazır olması bekleniyor..."
container_id="$(docker compose ps -q postgres)"
for _ in $(seq 1 60); do
  status="$(docker inspect -f '{{.State.Health.Status}}' "$container_id" 2>/dev/null || echo starting)"
  [ "$status" = "healthy" ] && break
  sleep 2
done
[ "$(docker inspect -f '{{.State.Health.Status}}' "$container_id")" = "healthy" ] || fail "PostgreSQL sağlıklı duruma gelmedi. docker compose logs postgres"

if [ ! -d node_modules ]; then
  echo "📦 Bağımlılıklar kuruluyor (npm ci)..."
  npm ci
fi

echo "🗄️ Migration'lar uygulanıyor..."
npx prisma migrate deploy

echo "🔒 Çalışma zamanı rolü hazırlanıyor..."
node scripts/provision_runtime_user.js

echo "🌱 Başlangıç verisi yükleniyor..."
npx prisma db seed

echo ""
echo "✅ Kurulum tamam."
echo "   Uygulamayı başlatmak için: npm run dev  (http://localhost:3000)"
echo "   Yönetici giriş e-postası: admin@didimkiyi.com"
echo "   İlk şifre: .env dosyasındaki ADMIN_SEED_PASSWORD değeri (ilk girişte değiştirmeniz istenir)"
