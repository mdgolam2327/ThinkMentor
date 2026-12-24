# Troubleshooting

- **AI routes disabled**: ensure `backend/.env.local` has valid provider keys, those provider IDs in `AI_ALLOWED_PROVIDERS`, and positive `AI_CALL_MICROS` and `AI_DAILY_MICROS`.
- **403 Origin not allowed**: add the exact frontend origin (no trailing slash) to `ALLOWED_ORIGINS` in `backend/.env.local` and restart the backend.
- **First-visit notice reappears**: browser cache/`localStorage` was cleared or blocked, removing `dsa_mentor_notice_accepted`.
- **Chats disappeared**: ThinkDSA has no database or server-side history; clearing site data or switching devices clears `localStorage`.
- **Legacy `SUPABASE_*` notice in `npm run doctor`**: unused old variables remain in your local `.env.local`; remove them manually whenever convenient.
- **Monaco assets unavailable warning**: `monaco-editor` is optional; the Code tab falls back cleanly to a plain textarea.
