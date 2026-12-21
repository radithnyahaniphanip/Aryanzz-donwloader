# ARYANZZ Membership — Trakteer setup

This integration uses Trakteer **Stream Gift** for one-time membership payments. Trakteer is not a subscription manager or a direct payment gateway; payment processing is handled by Trakteer's payment partners.

## 1. Configure the Trakteer creator page

1. Open the creator dashboard in Trakteer.
2. Enable the Stream Gift page.
3. Set the Trakteer support unit to **Rp1,000**. All ARYANZZ package prices are multiples of Rp1,000.
4. Enable the support message field. If Trakteer offers a required-message setting, enable it; otherwise tell members not to leave the message blank.
5. Set the support display to direct Rupiah amount, not a fixed unit count.
6. For Stream Gift, set every support level's minimum to one unit (Rp1,000), or remove higher minimums that would force a package amount upward. Trakteer can adjust direct amounts to the selected unit/level minimum; ARYANZZ intentionally rejects any amount that differs from the order.
7. Preferred page: `https://trakteer.id/<creator-slug>/gift` for direct Rupiah amount. If the creator account does not have Stream Gift, use the Simple Page `https://trakteer.id/<creator-slug>/tip`; set the unit price to Rp1,000 and let the supporter choose the quantity matching the exact package amount.

The Worker accepts `TRAKTEER_CREATOR_URL` as the base creator URL, a complete `/gift` URL, or a complete `/tip` URL. A base URL defaults to `/gift`; explicit `/tip` is preserved.

## 2. Configure the Worker

The repository already selects `MEMBERSHIP_PAYMENT_PROVIDER=trakteer` in `wrangler.toml`. Set the creator URL as a non-secret Worker variable in Cloudflare Dashboard:

1. Open **Workers & Pages → aryanzz-donwloader → Settings → Variables and Secrets**.
2. Add a text variable named `TRAKTEER_CREATOR_URL`.
3. Set its value to `https://trakteer.id/<creator-slug>`. The Worker adds `/gift` automatically.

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

Save and enable the webhook. Use **Send Webhook Test**. The Worker acknowledges Trakteer test transaction IDs without activating a membership.

## 4. How a real purchase works

1. The member chooses Starter, Pro, Ultra, or Max and selects weekly, monthly, or yearly.
2. ARYANZZ creates a unique order code and displays the exact support amount.
3. The member opens Stream Gift, enters the exact Rupiah amount, and pastes the order code into the support message.
4. Trakteer sends a signed-by-token webhook event to the Worker.
5. The Worker matches the unique order code, exact amount, event timestamp, and transaction ID before activating the package.

The current package durations are preserved:

| Tier | Weekly | Monthly | Yearly |
|---|---:|---:|---:|
| Starter | 7 days | 30 days | 365 days |
| Pro | 14 days | 60 days | 365 days |
| Ultra | 21 days | 90 days | 365 days |
| Max | 28 days | 120 days | 365 days |

Trakteer payments are one-time supports. ARYANZZ does not auto-renew the package. Members must purchase again to extend access.

## 5. Important safeguards

- The amount must match exactly; mismatched payments do not activate membership.
- The webhook's `price` field is the gross support amount; `net_amount` is the amount after platform/payment deductions. ARYANZZ matches `price` to the order amount, so fees do not change the membership amount check.
- The unique order code must be included in the support message.
- Webhook requests without the correct `X-Webhook-Token` are rejected.
- Duplicate webhook transaction IDs are idempotently ignored.
- The support amount may be subject to Trakteer platform or payment fees. The ARYANZZ amount is the support amount, not a promise of the final amount shown by the payment provider.
- Trakteer support transactions may be non-refundable under Trakteer's terms. Test with a small real payment only after the creator page and webhook are configured.
- Preview Workers do not receive the production webhook secret and must not accept live payments.
