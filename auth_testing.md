# Emergent Google Auth Testing Playbook

## Expected Google Flow
1. Frontend derives redirect dynamically from `window.location.origin`.
2. Google button sends user to `https://auth.emergentagent.com/?redirect=<encoded-current-origin>`.
3. Emergent Auth returns to the app with `#session_id=<id>`; app also tolerates `?session_id=<id>`.
4. Frontend posts `{session_id}` to `/api/auth/google/session`.
5. Backend calls `https://demobackend.emergentagent.com/auth/v1/env/oauth/session-data` with `X-Session-ID`.
6. Backend upserts the returned `session_token`, sets an httpOnly cookie, and returns token/user/wallet.

## Quick Checks
- POST `/api/auth/register`
- POST `/api/auth/login`
- GET `/api/auth/me` with `Authorization: Bearer <token>`
- Click Google button and verify redirect URL is `https://auth.emergentagent.com/?redirect=<current preview origin>`
- After real Google completion, verify the app URL has `session_id`, then lands in the lobby.

## Notes
- Do not hardcode redirect URLs.
- Do not call Emergent `/session-data` from frontend.
- Google OAuth has no app-managed password.
- Repeated Google login should not fail on duplicate `session_token`; backend uses upsert.
- Native Expo callback handling uses `WebBrowser.openAuthSessionAsync` plus `Linking.getInitialURL`/`Linking.addEventListener` and extracts `session_id` from any query/hash URL shape.
