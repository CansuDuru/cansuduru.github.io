#!/bin/sh
# Orijinal görselleri (assets/img-source) siteye uygun WebP'lere çevirir (assets/img).
# Her dosya 400 KB'ın altında olmalı; aşarsa kalite adım adım düşürülür.
#
# Kullanım:  sh tools/convert-images.sh
# Gerekli:   cwebp (brew install webp)
#
# assets/img-source yalnızca yerelde durur (.gitignore); siteye sadece WebP'ler gider.

set -e
cd "$(dirname "$0")/.."

LIMIT=409600 # 400 KB

# convert <kaynak> <hedef> <genişlik> <başlangıç kalitesi> [ek cwebp seçenekleri]
convert() {
  src=$1; out=$2; width=$3; quality=$4; shift 4
  while :; do
    cwebp -quiet -m 6 -q "$quality" -resize "$width" 0 "$@" "$src" -o "$out"
    size=$(wc -c < "$out" | tr -d ' ')
    if [ "$size" -le "$LIMIT" ] || [ "$quality" -le 50 ]; then break; fi
    quality=$((quality - 4))
  done
  echo "$out  $((size / 1024)) KB  (genişlik $width, kalite $quality)"
}

mkdir -p assets/img/desktop assets/img/mobile

# Arka planlar: masaüstü 16:9, mobil 9:16.
for src in assets/img-source/desktop/*.jpg; do
  name=$(basename "$src" .jpg)
  convert "$src" "assets/img/desktop/$name.webp" 2304 82
done
for src in assets/img-source/mobile/*.jpg; do
  name=$(basename "$src" .jpg)
  convert "$src" "assets/img/mobile/$name.webp" 1170 80
done

# Parşömen: saydam arka planlı; saydamlık kayıpsız (-alpha_q 100), kenar renkleri korunur (-exact).
# CSS boyutu kendisi belirlediği için (background-size) piksel sayısı yerleşimi etkilemez.
convert assets/img-source/parsomen.png assets/img/parsomen.webp 1272 88 -alpha_q 100 -exact
