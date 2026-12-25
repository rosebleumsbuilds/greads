#!/usr/bin/env bash
# Runs the backend tests against local Firebase emulators and a fake Google Calendar.
# Nothing here touches the real project.
set -euo pipefail
cd "$(dirname "$0")/.."
cat > functions/.env.demo-greads <<'ENV'
ADMIN_EMAIL=leader@example.com
APP_URL=http://127.0.0.1:5000
WEB_API_KEY=demo-key
GOOGLE_CLIENT_ID=demo-client
FAKE_GOOGLE_URL=http://127.0.0.1:9555
ENV
echo 'GOOGLE_CLIENT_SECRET=demo' > functions/.secret.local
${FIREBASE:-npx firebase-tools} emulators:exec --project demo-greads --only auth,firestore,functions "node --test ${1:-tests/*.test.js}"
