#!/bin/sh
# Monta o APK sem Android Studio. No Ubuntu: apt install aapt apksigner zipalign dalvik-exchange
# FRAMEWORK: um android.jar completo (ou o android-all do Robolectric, no Maven Central).
# KEYSTORE e KEYSTORE_PASS: a assinatura, que fica fora do repositório. Atualizar o app exige a mesma.
set -eu
: "${FRAMEWORK:?}" "${KEYSTORE:?}" "${KEYSTORE_PASS:?}"
here=$(cd "$(dirname "$0")" && pwd); out=${OUT:-$(mktemp -d)}; mkdir -p "$out/gen" "$out/classes"
aapt2 compile --dir "$here/res" -o "$out/res.zip"
aapt2 link -I "$FRAMEWORK" --manifest "$here/AndroidManifest.xml" --java "$out/gen" --min-sdk-version 26 --target-sdk-version 35 --version-code "${CODE:-4}" --version-name "${NAME:-1.3}" -o "$out/raw.apk" "$out/res.zip"
javac -nowarn -Xlint:-options --release 8 -encoding UTF-8 -cp "$FRAMEWORK" -d "$out/classes" "$here"/src/app/juki/widgets/*.java "$out"/gen/app/juki/widgets/R.java
dalvik-exchange --dex --min-sdk-version=26 --output="$out/classes.dex" "$out/classes"
(cd "$out" && zip -q -X raw.apk classes.dex)
zipalign -f -p 4 "$out/raw.apk" "$out/aligned.apk"
apksigner sign --ks "$KEYSTORE" --ks-pass env:KEYSTORE_PASS --v1-signing-enabled false --v2-signing-enabled true --v3-signing-enabled true --out "$out/juki.apk" "$out/aligned.apk"
echo "$out/juki.apk"
