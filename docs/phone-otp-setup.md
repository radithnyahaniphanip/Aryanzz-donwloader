# ARYANZZ — OTP email dan nomor telepon (SMS)

## OTP email
Existing /api/auth/register/start and /api/auth/register/verify use Resend and D1 with 10 minute expiration, 60-second resend cooldown and five code attempts. For public email use, verify your owned domain in Resend, configure server-side `RESEND_API_KEY` and `AUTH_EMAIL_FROM` using an address on the verified domain. `onboarding@resend.dev` is for allowed testing only.

## OTP SMS nomor Indonesia
Phone signup uses official Twilio Verify V2; the provider sends and checks the code. The worker does not store or reveal the SMS code. Create a Twilio Verify Service with SMS enabled and configure **Worker secrets** `TWILIO_ACCOUNT_SID`, `TWILIO_AUTH_TOKEN`, `TWILIO_VERIFY_SERVICE_SID` for the deployed Worker. Values must NOT be committed or embedded in frontend assets. Enable payment/region coverage and Indonesian carrier/sender ID requirements at Twilio as applicable. User's consent to receive SMS is required.

When all three secrets are configured, `/api/auth/config` reports `phoneOtpReady:true` and the phone signup option becomes available; without them, the option is visibly disabled. Supported Indonesian mobile input: `08...`, `628...` and `+628...`, converted to E.164. Phone signup starts from the already authenticated guest ID on the original device. The verified number is unique; successful verification retains the original ID and promotes it to a member. Once associated, the member can log in with phone/ID and password, still protected by Cloudflare Turnstile.

Endpoints: `POST /api/auth/phone/register/start` and `POST /api/auth/phone/register/verify`. Only a successfully approved Twilio Verify code can promote the guest. Cooldown is 60 seconds, verification expires after 10 minutes, five invalid attempts, and endpoint/IP rate limits apply. Do not share full phone numbers, access tokens, passwords, OTP codes, or session cookies in issue logs.

Database: apply `migrations/0017_verified_phones.sql` with the D1 migration procedure. The phone endpoints also perform an idempotent CREATE for environments with the existing restricted migration token, without modifying existing account records.

## Release checks
- Check the new `tests/auth-phone-otp-smoke.mjs` before deploying.
- Confirm site receives an active `phoneOtpReady` only with all three credentials.
- Verify real SMS delivery and code approval with a consenting number on an affected Indonesian carrier. CI mocks provider calls; CI passing does not prove operator delivery.
- Confirm re-sending, wrong/expired codes, another phone reusing a number, refreshed sessions, and CAPTCHA-protected login.
