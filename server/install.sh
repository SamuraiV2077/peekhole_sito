#!/usr/bin/env bash
# Installa o aggiorna il sito thisispeekhole.com sul VPS.
# Uso (da root, dentro la cartella del repository):  bash server/install.sh
# Tocca SOLO: /var/www/thisispeekhole.com, /etc/peekhole, il servizio peekhole-contact
# e la configurazione Nginx di thisispeekhole.com. Gli altri siti non vengono toccati.
set -euo pipefail
D=thisispeekhole.com
WEB=/var/www/$D
CONF=/etc/nginx/sites-available/$D
REPO="$(cd "$(dirname "$0")/.." && pwd)"

[ "$(id -u)" = 0 ] || { echo "Lancia lo script da root"; exit 1; }
[ -f "$REPO/index.html" ] || { echo "Non trovo index.html in $REPO"; exit 1; }
command -v nginx >/dev/null || { echo "Nginx non installato: prima configura il dominio"; exit 1; }

# 1. Node.js (serve per il modulo contatti)
if ! command -v node >/dev/null || [ "$(node -p 'process.versions.node.split(".")[0]')" -lt 18 ]; then
  apt-get update -y && apt-get install -y nodejs
fi
command -v rsync >/dev/null || apt-get install -y rsync

# 2. File del sito
mkdir -p "$WEB"
rsync -a --delete --exclude .git --exclude README.md --exclude DEPLOY.md "$REPO"/ "$WEB"/
chown -R www-data:www-data "$WEB"
echo "File del sito copiati in $WEB"

# 3. Webhook Discord, fuori dal repository
install -d -m 750 -o root -g www-data /etc/peekhole
if [ ! -s /etc/peekhole/contact.env ]; then
  if [ -z "${PEEKHOLE_WEBHOOK:-}" ]; then
    read -r -s -p "Incolla il webhook Discord per le candidature e premi Invio: " PEEKHOLE_WEBHOOK; echo
  fi
  printf 'PEEKHOLE_WEBHOOK=%s\nPORT=3091\n' "$PEEKHOLE_WEBHOOK" > /etc/peekhole/contact.env
  chown root:www-data /etc/peekhole/contact.env && chmod 640 /etc/peekhole/contact.env
fi

# 4. Servizio del modulo contatti
cp "$REPO/server/peekhole-contact.service" /etc/systemd/system/peekhole-contact.service
systemctl daemon-reload
systemctl enable peekhole-contact >/dev/null
systemctl restart peekhole-contact
sleep 1
systemctl is-active --quiet peekhole-contact && echo "Servizio contatti attivo" || { journalctl -u peekhole-contact -n 20 --no-pager; exit 1; }

# 5. Nginx: aggiunge /api/contact solo al sito thisispeekhole.com, con backup e controllo
cp "$CONF" "/root/$D.nginx.bak.$(date +%s)"
if grep -q "listen 443" "$CONF"; then
  # https gia attivo (certbot): aggiungo solo la parte del modulo, se manca
  if ! grep -q "/api/contact" "$CONF"; then
    cat > /etc/nginx/snippets/peekhole-contact.conf <<'EOF'
location = /api/contact {
    limit_except POST { deny all; }
    client_max_body_size 12k;
    proxy_pass http://127.0.0.1:3091;
    proxy_set_header Host $host;
    proxy_set_header X-Real-IP $remote_addr;
}
location ~ ^/(server|\.git)/ { deny all; return 404; }
error_page 404 /404.html;
EOF
    sed -i "/listen 443/a\    include snippets/peekhole-contact.conf;" "$CONF"
  fi
else
  cp "$REPO/server/nginx-thisispeekhole.conf" "$CONF"
fi
ln -sf "$CONF" /etc/nginx/sites-enabled/$D
if nginx -t; then
  systemctl reload nginx
  echo "Nginx aggiornato"
else
  echo "ERRORE nella configurazione Nginx: ripristino il backup"
  cp "$(ls -t /root/$D.nginx.bak.* | head -1)" "$CONF"
  nginx -t && systemctl reload nginx
  exit 1
fi

# 6. Controllo finale
curl -s -o /dev/null -w "Home: HTTP %{http_code}\n" -H "Host: $D" http://127.0.0.1/
curl -s -o /dev/null -w "Modulo (deve dare 400): HTTP %{http_code}\n" -H "Host: $D" -X POST -H 'Content-Type: application/json' -d '{}' http://127.0.0.1/api/contact
echo "Fatto. Apri https://$D"
