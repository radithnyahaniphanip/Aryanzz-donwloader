# Mailtarget OTP for ARYANZZ

The backend keeps the existing Cloudflare D1 auth flow, 10-minute hashed one-time code, 60-second resend cooldown and 5-attempt limit.

1. Revoke the API key exposed in chat, and create a new Mailtarget API key with Send via API permission.
2. On the Cloudflare Worker aryanzz-donwloader, set MAILTARGET_API_KEY as a secret. Never commit it.
3. Sandbox: leave MAILTARGET_FROM_EMAIL unset to use default@sandbox.mailtarget.co and set AUTH_EMAIL_TEST_RECIPIENT to the exact verified test email. Email OTP will be available only for that recipient.
4. Production: set MAILTARGET_FROM_EMAIL to a verified sender email on a domain you control. A sandbox sender cannot deliver to arbitrary users.
5. Open /api/auth/config to inspect registrationReady, emailSandboxMode and publicEmailRegistrationReady without exposing secrets.
6. Test registration, OTP delivery, correct/incorrect codes, resend after 60 seconds, expiry, login and refresh before broad rollout.

Mailtarget is selected if MAILTARGET_API_KEY is set. Otherwise, configured Resend is used as fallback. SMS OTP remains separate.
