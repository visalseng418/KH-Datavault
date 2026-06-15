# Hit rate stats

docker exec kh-datahub-redis redis-cli info stats | Select-String -Pattern "hits|misses"

# Memory used by cached data

docker exec kh-datahub-redis redis-cli info memory | Select-String "used_memory_human"

# See all cached keys

docker exec kh-datahub-redis redis-cli keys "\*"

# See a specific key's value

docker exec kh-datahub-redis redis-cli get "your-key-name"

# How many keys total

docker exec kh-datahub-redis redis-cli dbsize
