# Emergent Google Auth Testing Playbook

Create test session via Mongo, then test /api/auth/me with Authorization bearer token. Ensure all user documents use custom user_id and API responses exclude MongoDB _id. For Google Auth, frontend exchanges URL fragment session_id through backend only.

Quick backend check:
- POST /api/auth/register
- POST /api/auth/login
- GET /api/auth/me with Authorization: Bearer token
- POST /api/auth/google/session with {session_id}
- POST /api/wallet/daily-bonus
- POST /api/game/slots/spin
