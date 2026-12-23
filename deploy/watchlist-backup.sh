#!/usr/bin/env bash
# Daily logical backup of the watchlist database.
#
#   watchlist-backup.sh                dump the database, then rotate old dumps
#   watchlist-backup.sh status         show the dumps on disk
#   watchlist-backup.sh test-restore   restore the latest dump into a throwaway
#                                      container and count the rows (prod untouched)

set -euo pipefail
umask 077   # dumps contain e-mails and password hashes

DB_CONTAINER="${WATCHLIST_DB_CONTAINER:-watchlist-db}"
DEST="${WATCHLIST_BACKUP_DIR:-/var/backups/watchlist}"
KEEP="${WATCHLIST_BACKUP_KEEP:-14}"

# The timestamp format sorts chronologically.
list_dumps() { find "$DEST" -maxdepth 1 -type f -name 'watchlist-*.dump' | sort; }

backup() {
    [[ "$KEEP" =~ ^[1-9][0-9]*$ ]] || { echo "WATCHLIST_BACKUP_KEEP must be >= 1" >&2; exit 2; }
    mkdir -p "$DEST"

    # One run at a time.
    exec 9>"$DEST/.lock"
    flock -n 9 || { echo "another backup is running" >&2; exit 1; }

    local final partial
    final="$DEST/watchlist-$(date +%Y%m%d-%H%M%S).dump"
    partial="$final.partial"
    # shellcheck disable=SC2064  # expand now: the variable is local
    trap "rm -f -- '$partial'" EXIT

    # Credentials stay inside the container; -Fc is compressed.
    docker exec "$DB_CONTAINER" sh -c 'exec pg_dump -Fc -U "$POSTGRES_USER" -d "$POSTGRES_DB"' >"$partial"

    # Read the dump through to the end: --list would only read its header and
    # accept a truncated file.
    docker exec -i "$DB_CONTAINER" pg_restore -f /dev/null <"$partial"

    mv -- "$partial" "$final"
    echo "saved $final ($(stat -c %s "$final") bytes)"

    # Only reached after a good dump, so failures never eat the old ones.
    list_dumps | head -n "-$KEEP" | while IFS= read -r old; do
        rm -- "$old"
        echo "rotated out $old"
    done
}

status() {
    echo "dumps: $(list_dumps | wc -l)"
    list_dumps | xargs -r ls -lh
}

test_restore() {
    local dump image name
    dump=$(list_dumps | tail -n 1)
    [[ -n "$dump" ]] || { echo "no dump to test in $DEST" >&2; exit 1; }
    image=$(docker inspect -f '{{.Config.Image}}' "$DB_CONTAINER")
    name="watchlist-restore-test-$$"
    # shellcheck disable=SC2064
    trap "docker rm -fv '$name' >/dev/null 2>&1 || true" EXIT

    docker run -d --name "$name" --network none \
        -e POSTGRES_PASSWORD=throwaway -e POSTGRES_DB=restore "$image" >/dev/null
    # Over TCP: the temporary server used during initialisation only has a socket.
    for _ in $(seq 60); do
        docker exec "$name" pg_isready -q -h 127.0.0.1 -U postgres && break
        sleep 1
    done

    docker exec -i "$name" pg_restore --exit-on-error --no-owner -U postgres -d restore <"$dump"
    docker exec "$name" psql -v ON_ERROR_STOP=1 -U postgres -d restore -At -F ': ' -c "
        SELECT 'schema version', version_num FROM alembic_version
        UNION ALL SELECT 'users', count(*)::text FROM users
        UNION ALL SELECT 'shows', count(*)::text FROM shows
        UNION ALL SELECT 'episodes', count(*)::text FROM episodes
        UNION ALL SELECT 'user_shows', count(*)::text FROM user_shows
        UNION ALL SELECT 'episode_watches', count(*)::text FROM episode_watches
        UNION ALL SELECT 'season_ratings', count(*)::text FROM season_ratings"
    echo "restore OK: $dump"
}

case "${1:-backup}" in
    backup)       backup ;;
    status)       status ;;
    test-restore) test_restore ;;
    *) echo "usage: $(basename "$0") [backup|status|test-restore]" >&2; exit 2 ;;
esac
