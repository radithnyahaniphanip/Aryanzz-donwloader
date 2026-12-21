# ARYANZZ Membership — Trakteer Simple Page setup

ARYANZZ uses Trakteer **Tip / Simple Page** (`/tip`) to receive one-time membership payments. Trakteer processes payments through its payment partners; ARYANZZ activates membership only after its webhook validates the payment.

**Do not use Stream Gift (`/gift`) for membership checkout.** Trakteer documents Stream Gift as a live-stream support feature and says Stream Gift units cannot be used to claim rewards. ARYANZZ membership is a benefit, so use the regular Tip / Simple Page instead.

## 1. Configure the creator page

1. Sign in to the Trakteer creator dashboard.
2. Open **Edit Page** and configure the **Simple Page**.
3. Set the Trakteer support unit to **Rp1,000**. All ARYANZZ package prices must be exact multiples of Rp1,000; the regression test checks this.
4. Enable the supporter message field. Members must paste their unique ARYANZZ order code into this message.
5. Remove any minimum tip amount above one unit, or otherwise make sure every ARYANZZ package can be paid at an exact amount.
6. Use this page URL: `https://trakteer.id/<creator-slug>/tip`.

The Worker accepts `TRAKTEER_CREATOR_URL` as either the base creator URL (`https://trakteer.id/<creator-slug>`) or the complete `/tip` URL. A base URL is normalized to `/tip`. The `/gift` path is intentionally rejected for membership checkout.

## 2. Configure the Cloudflare Worker

The repository selects `MEMBERSHIP_PAYMENT_PROVIDER=trakteer` in `wrangler.toml`. Set the creator URL as a non-secret Worker variable in Cloudflare Dashboard:

1. Open **Workers & Pages → aryanzz-donwloader → Settings → Variables and Secrets**.
2. Add a text variable named `TRAKTEER_CREATOR_URL`.
3. Set it to `https://trakteer.id/<creator-slug>`. The Worker adds `/tip` automatically.

Set the webhook token as a Worker secret. Never commit it to GitHub or place it in browser JavaScript:

```sh
npx wrangler secret put TRAKTEER_WEBHOOK_TOKEN
```

Paste the token from the Trakteer webhook settings when Wrangler prompts for its value.

## 3. Configure the Trakteer webhook

In the Trakteer creator dashboard, open **Integrasi → Webhook** and configure:

- Endpoint: `https://aryanzz-donwloader.aryanz.workers.dev/api/membership/trakteer/webhook`
- Header token: the same value stored as `TRAKTEER_WEBHOOK_TOKEN`
- Event: `tip`

Save and enable the webhook. Use **Send Webhook Test**. Test notifications must never activate membership.

Trakteer documents the `X-Webhook-Token` header for request verification and retries failed webhook delivery three times. After three failed deliveries, the webhook can be disabled automatically. Check the Trakteer webhook event history after testing.

## 4. How a member pays

1. The member chooses Starter, Pro, Ultra, or Max and selects weekly, monthly, or yearly.
2. ARYANZZ creates a unique order code and displays the exact support amount.
3. The member opens the Simple Page `/tip`, selects the number of Rp1,000 units that equals the displayed package amount, and pastes the order code into the supporter message.
4. The member checks the final amount shown by Trakteer and completes payment.
5. Trakteer sends a `tip` webhook. The Worker validates the token, unique order code, exact gross `price`, event time, and transaction ID before activating membership.

The current package durations are preserved:

| Tier | Weekly | Monthly | Yearly |
|---|---:|---:|---:|
| Starter | 7 days | 30 days | 365 days |
| Pro | 14 days | 60 days | 365 days |
| Ultra | 21 days | 90 days | 365 days |
| Max | 28 days | 120 days | 365 days |

Trakteer payments are one-time supports. ARYANZZ does not auto-renew membership; members must purchase again to extend access.

## 5. Fees and safeguards

- The webhook `price` field is the gross support amount; `net_amount` is the amount received after deductions. ARYANZZ matches `price` to the package amount, not `net_amount`.
- Trakteer currently lists a 5% platform fee. Payment gateway fees vary by method and can be configured to be borne by the supporter or the creator. The final amount at Trakteer may therefore differ from the ARYANZZ package amount.
- Payment methods are determined by Trakteer and may vary by supporter, creator configuration, and available payment partners. ARYANZZ does not promise a fixed list of e-wallets or banks.
- Mismatched amounts, missing order codes, invalid webhook tokens, old events, and duplicate transaction IDs must not activate membership.
- Trakteer Tip transactions are non-refundable under its terms, except where required by law. Test with a small real payment only after the creator page and webhook are configured.
- Preview Workers do not receive the production webhook secret and must not accept live payments.

Official references:
- [Trakteer Simple Page](https://help.trakteer.id/help-center/articles/62/x)
- [Trakteer Stream Gift restrictions](https://help.trakteer.id/help-center/articles/87/stream-gift-page)
- [Trakteer webhook payload and token](https://help.trakteer.id/help-center/articles/70/panduan-webhook)
- [Trakteer fees](https://new.trakteer.id/feature-and-pricing)
- [Trakteer terms](https://new.trakteer.id/terms)
