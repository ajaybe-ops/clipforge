-- Default guest user. Matches DEFAULT_USER_ID in .env.example.
-- Zero signup friction: the app works instantly; real auth can be added later.
INSERT INTO users (id, email, display_name, is_guest)
VALUES ('00000000-0000-0000-0000-000000000001', NULL, 'Guest Creator', true)
ON CONFLICT (id) DO NOTHING;
