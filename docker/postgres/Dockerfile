FROM postgres:18.4-bookworm

RUN apt-get update \
    && apt-get install -y --no-install-recommends openssl \
    && rm -rf /var/lib/apt/lists/*

COPY entrypoint.sh /usr/local/bin/finance-postgres-entrypoint
RUN chmod 0755 /usr/local/bin/finance-postgres-entrypoint
ENTRYPOINT ["/usr/local/bin/finance-postgres-entrypoint"]
