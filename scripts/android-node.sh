#!/usr/bin/env bash
# Prepara o Node.js para o Atlas rodar dentro do app Android (celular sem computador).
# Usa os pacotes do Termux (Node compilado para Android) e as bibliotecas de que ele depende.
# O Android só deixa o app executar arquivos da pasta de bibliotecas nativas, e só com nome "lib*.so";
# por isso o node vira libatlasnode.so e cada biblioteca ganha um nome nesse formato.
#
# Uso: scripts/android-node.sh <aarch64|arm|x86_64> <pasta-de-saída>
# Precisa de: curl, dpkg-deb, readelf e patchelf. Roda no GitHub Actions (ubuntu).
set -euo pipefail

ARCH="${1:?arquitetura: aarch64, arm ou x86_64}"
OUT="${2:?pasta de saída}"
REPO="https://packages.termux.dev/apt/termux-main"
WORK="$(mktemp -d)"
trap 'rm -rf "$WORK"' EXIT

curl -fsSL --retry 3 "$REPO/dists/stable/main/binary-$ARCH/Packages" -o "$WORK/Packages"

field() { # field <pacote> <campo>
  awk -v pkg="$1" -v key="$2" 'BEGIN{RS="";FS="\n"} { name=""; val=""; for(i=1;i<=NF;i++){ if($i ~ "^Package: ") name=substr($i,10); if(index($i, key": ")==1) val=substr($i, length(key)+3) } if(name==pkg){ print val; exit } }' "$WORK/Packages"
}
major() { field "$1" Version | sed -E 's/^[0-9]+://; s/[^0-9].*$//'; }

# O Atlas precisa do Node 24 ou mais novo (node:sqlite, "await using").
PKG=""
for candidate in nodejs-lts nodejs; do
  m="$(major "$candidate")"
  if [ -n "$m" ] && [ "$m" -ge 24 ]; then PKG="$candidate"; break; fi
done
[ -n "$PKG" ] || { echo "O Termux não tem Node 24 ou mais novo para $ARCH." >&2; exit 1; }
echo "Node para $ARCH: $PKG $(field "$PKG" Version)"

# Baixa o pacote e as dependências (cada uma uma vez só).
declare -A SEEN=()
QUEUE=("$PKG")
while [ "${#QUEUE[@]}" -gt 0 ]; do
  name="${QUEUE[0]}"; QUEUE=("${QUEUE[@]:1}")
  [ -n "${SEEN[$name]:-}" ] && continue
  SEEN[$name]=1
  file="$(field "$name" Filename)"
  if [ -z "$file" ]; then echo "  (sem pacote $name, ignorado)"; continue; fi
  curl -fsSL --retry 3 "$REPO/$file" -o "$WORK/$name.deb"
  dpkg-deb -x "$WORK/$name.deb" "$WORK/root"
  deps="$(field "$name" Depends)"
  IFS=',' read -ra parts <<< "$deps"
  for part in "${parts[@]}"; do
    dep="$(echo "$part" | sed -E 's/\|.*$//; s/\(.*\)//; s/[[:space:]]//g')"
    [ -n "$dep" ] && QUEUE+=("$dep")
  done
done

PREFIX="$WORK/root/data/data/com.termux/files/usr"
[ -x "$PREFIX/bin/node" ] || { echo "O pacote não trouxe o node." >&2; exit 1; }

# Bibliotecas do próprio Android: já estão no celular, não vão no app.
SYSTEM_LIBS=" libc.so libm.so libdl.so liblog.so libandroid.so libz.so "
needed() { readelf -d "$1" | sed -nE 's/.*\(NEEDED\).*\[(.*)\]/\1/p'; }
# Nome aceito pelo Android: lib<nome>.so (libicuuc.so.78 vira libicuuc78.so).
safe_name() {
  local base="$1"
  if [[ "$base" =~ ^lib.*\.so$ ]]; then echo "$base"; return; fi
  local stem="${base%%.so*}" ver="${base#*.so}"
  echo "${stem}${ver//./}.so"
}

mkdir -p "$OUT"
declare -A COPIED=()
copy_with_deps() {
  local file="$1"
  for lib in $(needed "$file"); do
    [ -n "${COPIED[$lib]:-}" ] && continue
    local src="$PREFIX/lib/$lib"
    if [ -e "$src" ]; then
      COPIED[$lib]=1
      cp -L "$src" "$OUT/$(safe_name "$lib")"
      copy_with_deps "$src"
    elif [[ "$SYSTEM_LIBS" != *" $lib "* ]]; then
      echo "Biblioteca $lib não encontrada para $ARCH." >&2; exit 1
    fi
  done
}
cp -L "$PREFIX/bin/node" "$OUT/libatlasnode.so"
copy_with_deps "$PREFIX/bin/node"

# Ajusta nomes e tira o caminho do Termux (/data/data/com.termux/...) de dentro dos arquivos.
for f in "$OUT"/*.so; do
  chmod u+w "$f"
  patchelf --remove-rpath "$f"
  for lib in $(needed "$f"); do
    new="$(safe_name "$lib")"
    [ "$new" != "$lib" ] && patchelf --replace-needed "$lib" "$new" "$f"
  done
  [ "$(basename "$f")" != libatlasnode.so ] && patchelf --set-soname "$(basename "$f")" "$f"
done
chmod 755 "$OUT"/*.so
echo "Pronto em $OUT:"; ls -la "$OUT"; du -sh "$OUT"
