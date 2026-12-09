#!/bin/sh
set -eu

cert=/var/lib/postgresql/server.crt
key=/var/lib/postgresql/server.key
ca_cert=/var/lib/postgresql/server-ca.crt
ca_key=/var/lib/postgresql/server-ca.key
ca_created=false

if [ ! -s "$ca_cert" ] || [ ! -s "$ca_key" ]; then
  openssl req -new -x509 -nodes -days 3650 -newkey rsa:3072     -keyout "$ca_key"     -out "$ca_cert"     -subj '/CN=Finance Tracker local PostgreSQL CA'     -addext 'basicConstraints=critical,CA:TRUE'     -addext 'keyUsage=critical,keyCertSign,cRLSign'
  chmod 600 "$ca_key"
  chmod 644 "$ca_cert"
  chown postgres:postgres "$ca_key" "$ca_cert"
  ca_created=true
fi

if [ "$ca_created" = true ] || [ ! -s "$cert" ] || [ ! -s "$key" ]   || ! openssl x509 -checkend 2592000 -noout -in "$cert" >/dev/null 2>&1; then
  extension_file=$(mktemp)
  request_file=$(mktemp)
  cat > "$extension_file" <<'EOF'
[server_cert]
basicConstraints=critical,CA:FALSE
keyUsage=critical,digitalSignature,keyEncipherment
extendedKeyUsage=serverAuth
subjectAltName=DNS:db,DNS:localhost,IP:127.0.0.1
EOF
  openssl req -new -nodes -newkey rsa:3072     -keyout "$key"     -out "$request_file"     -subj '/CN=db'
  openssl x509 -req -in "$request_file" -CA "$ca_cert" -CAkey "$ca_key"     -CAcreateserial -out "$cert" -days 365 -sha256     -extfile "$extension_file" -extensions server_cert
  rm -f "$extension_file" "$request_file"
  chmod 644 "$cert"
  chmod 600 "$key"
  chown postgres:postgres "$cert" "$key"
fi

mkdir -p /run/postgres-ca
cp "$ca_cert" /run/postgres-ca/ca.crt
chmod 755 /run/postgres-ca
chmod 644 /run/postgres-ca/ca.crt
chown postgres:postgres /run/postgres-ca /run/postgres-ca/ca.crt

exec /usr/local/bin/docker-entrypoint.sh "$@"
