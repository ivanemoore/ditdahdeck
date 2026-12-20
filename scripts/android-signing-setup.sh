#!/bin/sh
# One-time Android signing setup (free). Creates your upload key and stores it as GitHub secrets so every
# Android build is signed the same way and new versions install over old ones.
# Usage:  sh scripts/android-signing-setup.sh
set -e
# keytool comes with Java. Use Android Studio's built-in Java if there's no separate Java installed.
KEYTOOL=keytool
if ! /usr/libexec/java_home >/dev/null 2>&1; then
  for j in "/Applications/Android Studio.app/Contents/jbr/Contents/Home" "$HOME/Applications/Android Studio.app/Contents/jbr/Contents/Home"; do
    [ -x "$j/bin/keytool" ] && KEYTOOL="$j/bin/keytool" && break
  done
  if [ "$KEYTOOL" = keytool ]; then
    echo "Java isn't installed. Install it with:  brew install openjdk   (or install Android Studio), then run this again."
    exit 1
  fi
fi
KS="$HOME/ditdahdeck-upload.jks"
REPO="ivanemoore/ditdahdeck"
if [ ! -f "$KS" ]; then
  echo "Creating $KS — choose a password and remember it (at least 6 characters)."
  "$KEYTOOL" -genkeypair -v -keystore "$KS" -alias upload -keyalg RSA -keysize 2048 -validity 10000 \
    -dname "CN=DitDahDeck, O=K7STY, C=US"
fi
printf "Keystore password again (for GitHub): "; stty -echo; read PW; stty echo; echo
base64 -i "$KS" | gh secret set ANDROID_KEYSTORE_BASE64 --repo "$REPO"
printf %s "$PW" | gh secret set ANDROID_KEYSTORE_PASSWORD --repo "$REPO"
printf %s "$PW" | gh secret set ANDROID_KEY_PASSWORD --repo "$REPO"
printf %s "upload" | gh secret set ANDROID_KEY_ALIAS --repo "$REPO"
echo
echo "Done. Back up $KS and its password (password manager + USB stick): without it you can't update the app."
