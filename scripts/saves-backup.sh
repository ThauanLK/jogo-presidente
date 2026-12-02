#!/usr/bin/env bash
set -euo pipefail
umask 077

usage() {
  echo 'Uso: bash scripts/saves-backup.sh backup ARQUIVO ou restore ARQUIVO BANCO_NOVO' >&2
  exit 2
}

case "${1:-}" in
  backup)
    [[ $# -eq 2 && ! -e $2 && ! -L $2 ]] || usage
    archive=$2
    temporary=$(mktemp -- "${archive}.XXXXXX")
    trap 'rm -f -- "$temporary"' EXIT
    docker compose exec -T db sh -ec '
      export PGPASSWORD="$POSTGRES_PASSWORD"
      exec pg_dump -h 127.0.0.1 -w -U "$POSTGRES_USER" -d "$POSTGRES_DB" --format=custom --no-owner --no-acl
    ' > "$temporary"
    [[ -s $temporary ]]
    ln -T -- "$temporary" "$archive"
    echo "Backup criado em $archive."
    ;;
  restore)
    [[ $# -eq 3 && -f $2 && $3 =~ ^[a-z][a-z0-9_]{0,62}$ ]] || usage
    archive=$2
    database=$3
    docker compose exec -T db pg_restore --list < "$archive" > /dev/null
    docker compose exec -T db sh -ec '
      export PGPASSWORD="$POSTGRES_PASSWORD"
      target=$1
      if [ "$target" = "$POSTGRES_DB" ]; then
        echo "Escolha um banco novo para a restauração." >&2
        exit 2
      fi
      createdb -h 127.0.0.1 -w -U "$POSTGRES_USER" -T template0 "$target"
      exec pg_restore -h 127.0.0.1 -w -U "$POSTGRES_USER" -d "$target" --no-owner --no-acl --single-transaction --exit-on-error
    ' sh "$database" < "$archive"
    echo "Backup restaurado em $database."
    ;;
  *)
    usage
    ;;
esac
