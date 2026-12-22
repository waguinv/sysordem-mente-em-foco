#!/usr/bin/env bash
# Instala o APK no Android simulado, abre o app e confere se a tela inicial aparece e o app continua aberto.
# Uso (dentro do simulador do CI): abrir_app.sh <pasta com o apk>
set -euo pipefail
pacote=br.com.sysordemsistemas.menteemfoco
mkdir -p evidencia
adb install -r "$1"/*.apk
adb logcat -c
adb shell monkey -p "$pacote" -c android.intent.category.LAUNCHER 1 > /dev/null

achou=nao
for _ in $(seq 1 24); do
  sleep 5
  adb shell uiautomator dump /sdcard/tela.xml > /dev/null 2>&1 || continue
  adb pull /sdcard/tela.xml evidencia/tela.xml > /dev/null 2>&1 || continue
  if grep -q "Criar conta" evidencia/tela.xml; then achou=sim; break; fi
done
adb exec-out screencap -p > evidencia/inicio.png
adb logcat -d -s AndroidRuntime:E ReactNativeJS:V > evidencia/log.txt || true

[ "$achou" = sim ] || { echo "A tela inicial não apareceu."; cat evidencia/log.txt; exit 1; }
adb shell pidof "$pacote" > /dev/null || { echo "O app fechou sozinho."; cat evidencia/log.txt; exit 1; }
if grep -q "FATAL EXCEPTION" evidencia/log.txt; then echo "Erro fatal no app."; cat evidencia/log.txt; exit 1; fi
echo "App aberto: tela inicial conferida."
