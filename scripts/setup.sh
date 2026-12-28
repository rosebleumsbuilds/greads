#!/usr/bin/env bash
# Sets up and publishes GReads. Run it in Google Cloud Shell from the app's folder:
#   bash scripts/setup.sh
# It is safe to run again: it reuses what exists. Run it again to publish a new version.
set -euo pipefail
cd "$(dirname "$0")/.."

say()  { printf '\n\033[1m%s\033[0m\n' "$*"; }
stop() { printf '\n\033[1;31m%s\033[0m\n' "$*" >&2; exit 1; }
# Reads a value, keeping last time's answer when you just press Enter.
ask() { local answer; read -r -p "$1${2:+ [$2]}: " answer; printf '%s' "${answer:-${2:-}}"; }
saved() { [ -f "$1" ] && sed -n "s/^$2=//p" "$1" | head -1 || true; }

command -v gcloud >/dev/null || stop 'Run this in Google Cloud Shell, where the Google tools are already installed.'
if command -v firebase >/dev/null; then FB=firebase; else FB='npx --yes firebase-tools'; fi

PROJECT=$(ask 'Firebase project ID' "$(gcloud config get-value project 2>/dev/null || true)")
[ -n "$PROJECT" ] || stop 'A project ID is needed. It is on the Project settings page in Firebase.'
gcloud projects describe "$PROJECT" >/dev/null 2>&1 || stop "Can't open project $PROJECT. Check the ID and that you're signed in with the account that made it."
[ "$(gcloud billing projects describe "$PROJECT" --format='value(billingEnabled)' 2>/dev/null)" = True ] \
  || stop 'This project is not on the Blaze plan yet. Upgrade it in the Firebase console, then run this again.'

ADMIN_EMAIL=$(ask 'Your email (this account becomes the leader)' "$(saved functions/.env ADMIN_EMAIL)")
[[ "$ADMIN_EMAIL" == *@*.* ]] || stop 'That email does not look right.'
CLIENT_ID=$(ask 'Google OAuth client ID' "$(saved functions/.env GOOGLE_CLIENT_ID)")
[[ "$CLIENT_ID" == *.apps.googleusercontent.com ]] || stop 'The client ID ends in .apps.googleusercontent.com.'
read -r -s -p 'Google OAuth client secret (hidden; press Enter to keep the saved one): ' CLIENT_SECRET; echo
# These two appear on the public Privacy Policy and Terms pages, so they are asked for here and never kept in the code.
LEADER_NAME=$(ask 'Name to show as the person running the club (public, on the privacy policy)' "$(saved .env.production VITE_LEADER_NAME)")
CONTACT_EMAIL=$(ask 'Contact email for privacy questions (public, so not necessarily your own)' "$(saved .env.production VITE_CONTACT_EMAIL)")
[ -n "$LEADER_NAME" ] || stop 'The privacy policy needs to say who runs the club. A first name or a club name is fine.'
[[ "$CONTACT_EMAIL" == *@*.* ]] || stop 'The privacy policy needs a contact email.'
[[ "$LEADER_NAME$CONTACT_EMAIL" != *[\#\$\"\\\`]* ]] || stop 'Leave out these characters from the name and contact email: # $ " \ `'
REGION=$(sed -n "s/.*REGION = '\(.*\)'.*/\1/p" functions/region.js)
URL="https://$PROJECT.web.app"

say 'Turning on the Google services the app uses'
gcloud services enable --project "$PROJECT" firebase.googleapis.com firestore.googleapis.com identitytoolkit.googleapis.com \
  cloudfunctions.googleapis.com run.googleapis.com eventarc.googleapis.com pubsub.googleapis.com artifactregistry.googleapis.com \
  cloudbuild.googleapis.com secretmanager.googleapis.com firebasehosting.googleapis.com calendar-json.googleapis.com drive.googleapis.com \
  maps-backend.googleapis.com places.googleapis.com books.googleapis.com apikeys.googleapis.com

say "Database ($REGION)"
gcloud firestore databases describe --project "$PROJECT" --database='(default)' >/dev/null 2>&1 \
  || gcloud firestore databases create --project "$PROJECT" --location="$REGION" --type=firestore-native
gcloud firestore databases update --project "$PROJECT" --database='(default)' --delete-protection >/dev/null

say 'Web app keys'
app_id() { $FB apps:list WEB --project "$PROJECT" --json | node -pe 'JSON.parse(require("fs").readFileSync(0)).result[0]?.appId ?? ""'; }
APP_ID=$(app_id)
if [ -z "$APP_ID" ]; then $FB apps:create WEB GReads --project "$PROJECT" --non-interactive >/dev/null; APP_ID=$(app_id); fi
CONFIG=$($FB apps:sdkconfig WEB "$APP_ID" --project "$PROJECT" --json)
API_KEY=$(node -pe 'JSON.parse(process.argv[1]).result.sdkConfig.apiKey' "$CONFIG")

# This key is visible to anyone using the app, so it only works on the app's own address and only for maps and book covers.
maps_key() { gcloud services api-keys list --project "$PROJECT" --filter='displayName="GReads maps"' --format='value(name)' | head -1; }
LIMITS=(--allowed-referrers="$URL/*,https://$PROJECT.firebaseapp.com/*"
  --api-target=service=maps-backend.googleapis.com --api-target=service=places.googleapis.com --api-target=service=books.googleapis.com)
KEY=$(maps_key)
if [ -z "$KEY" ]; then
  gcloud services api-keys create --project "$PROJECT" --display-name='GReads maps' "${LIMITS[@]}" >/dev/null
  KEY=$(maps_key)
else
  gcloud services api-keys update "$KEY" "${LIMITS[@]}" >/dev/null
fi
MAPS_KEY=$(gcloud services api-keys get-key-string "$KEY" --format='value(keyString)')

cat > .env.production <<ENV
VITE_FIREBASE_API_KEY=$API_KEY
VITE_FIREBASE_AUTH_DOMAIN=$PROJECT.firebaseapp.com
VITE_FIREBASE_PROJECT_ID=$PROJECT
VITE_FIREBASE_APP_ID=$APP_ID
VITE_GOOGLE_MAPS_KEY=$MAPS_KEY
VITE_REGION=$REGION
VITE_LEADER_NAME=$LEADER_NAME
VITE_CONTACT_EMAIL=$CONTACT_EMAIL
ENV
cat > functions/.env <<ENV
ADMIN_EMAIL=$ADMIN_EMAIL
APP_URL=$URL
WEB_API_KEY=$API_KEY
GOOGLE_CLIENT_ID=$CLIENT_ID
ENV
if [ -n "$CLIENT_SECRET" ]; then
  printf '%s' "$CLIENT_SECRET" | $FB functions:secrets:set GOOGLE_CLIENT_SECRET --data-file - --project "$PROJECT" --non-interactive --force
fi

say 'Building the app'
npm ci --no-audit --no-fund
npm ci --prefix functions --no-audit --no-fund
npm run build

say 'Publishing. The first time takes several minutes.'
publish() { $FB deploy --project "$PROJECT" --only firestore,functions,hosting --non-interactive --force; }
# On a brand new project Google is often still granting permissions, so the first try can fail.
publish || { say 'Google is still preparing the project. Trying again in 90 seconds.'; sleep 90; publish; }

say "Done. Open $URL"
echo "Privacy policy: $URL/privacy"
echo "Terms: $URL/terms"
echo 'Ask to join with your own email first. Once you verify it, you are the leader.'
