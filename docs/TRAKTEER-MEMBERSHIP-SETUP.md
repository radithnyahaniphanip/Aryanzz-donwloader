# ARYANZZ Membership — Trakteer wallet checkout

ARYANZZ uses the community-maintained `@fomnn/trakteer` JSR package (pinned to `0.0.3`) to create a provider checkout for a selected payment method. This is an **unofficial, reverse-engineered integration**, not an API contract supported by Trakteer. Trakteer may change its private endpoints without notice. Do not describe this integration as an official Trakteer API.

The storefront offers only methods that the Trakteer endpoint reports as available at the time of checkout: DANA, GoPay, OVO, and QRIS. Availability can vary by creator account, payment partner, and supporter.

**Do not use Stream Gift (`/gift`) for membership checkout.** Membership is a benefit, not a live-stream gift. The creator slug is used to resolve the Trakteer creator ID; the member is not asked to visit the public Tip page and paste an order code manually.

## 1. Configure the creator page

1. Sign in to the Trakteer creator dashboard.
2. Confirm the creator profile is public and the slug in `TRAKTEER_CREATOR_URL` is correct.
3. Keep the support amount configuration compatible with ARYANZZ package prices. Current prices are exact multiples of Rp1,000.
4. Configure the creator's payment-fee preference to match the Worker variable `TRAKTEER_PAYMENT_FEE_BY_SUPPORTER`.
   - `true`: quote assumes the supporter pays the payment-gateway fee.
   - `false`: quote assumes the creator pays the payment-gateway fee.
5. The selected setting controls **PG / transfer fees** only. Trakteer has a separate **Platform Fee by Supporter** setting in the creator dashboard. Keep that setting as configured on the account; the quote displays the supporter-paid platform fee only when Trakteer reports it. Do not treat the two fee settings as interchangeable.

The integration resolves the creator ID from the first path segment of the URL, e.g. `https://trakteer.id/<creator-slug>`. An optional `TRAKTEER_CREATOR_ID` Worker variable can override automatic lookup. The `/tip` URL is accepted for compatibility but is not the checkout page used by the new direct flow.

## 2. Configure the Cloudflare Worker

Production uses `MEMBERSHIP_PAYMENT_PROVIDER=trakteer-when-ready` and `TRAKTEER_PAYMENT_FEE_BY_SUPPORTER = "true"`. The site keeps its existing QRIS provider when the Trakteer webhook token is absent; an unconfigured Trakteer checkout never creates an order. Preview still exercises Trakteer UI without production secrets.

The owner-provided creator profile is configured as the non-secret Worker variable `TRAKTEER_CREATOR_URL = "https://trakteer.id/Aryanz2855"` in `wrangler.toml`. The isolated Preview intentionally keeps this value blank and has no production webhook secret. Do not add production credentials to Preview.

For a different creator profile, change `TRAKTEER_CREATOR_URL` in the production `[vars]` section and deploy through the repository release workflow.

If the creator account is configured so the creator pays the payment-gateway fee, change `TRAKTEER_PAYMENT_FEE_BY_SUPPORTER` to `false` in the Worker variables and redeploy. The quote flag must match the creator's actual Trakteer setting; it does not change that setting on Trakteer.

Set the webhook token as a Worker secret. Never commit it to GitHub or place it in browser JavaScript:

```sh
npx wrangler secret put TRAKTEER_WEBHOOK_TOKEN
```

When prompted, paste the exact webhook token issued by Trakteer (see step 3). A different token causes legitimate notifications to be rejected.

## 3. Configure the Trakteer webhook

In the Trakteer creator dashboard, open **Integrasi → Webhook**:

1. Register endpoint: `https://aryanzz-donwloader.aryanz.workers.dev/api/membership/trakteer/webhook`.
2. Select the `tip` event if event selection is shown.
3. Copy the webhook token displayed by Trakteer in the webhook settings. Do not invent a new token or put the token in GitHub.
4. Store that exact token as the Cloudflare Worker secret `TRAKTEER_WEBHOOK_TOKEN` (see the next steps below).
5. Save and enable the webhook. Use **Send Webhook Test**. Test notifications must never activate membership.

To set the token safely, run `npx wrangler secret put TRAKTEER_WEBHOOK_TOKEN` from the project directory and paste the token copied from Trakteer when Wrangler prompts for its value. Do not paste it into chat, source files, or a public issue.

The Worker verifies the `X-Webhook-Token` header, exact gross `price`, unique ARYANZZ reference embedded in the supporter message, event time, and transaction ID before activating membership. Duplicate transactions and amount mismatches are ignored.

## 4. Member checkout flow

1. The member selects Starter, Pro, Ultra, or Max and a weekly, monthly, or yearly period.
2. ARYANZZ fetches the currently available Trakteer payment methods.
3. The member selects DANA, GoPay, OVO, or QRIS.
4. ARYANZZ calls the Trakteer fee calculator and displays the package price, available fee components, PPN rate/amount when reported, and total before the member presses **Bayar Sekarang**.
5. For OVO, the member enters the active OVO phone number. ARYANZZ never asks for a wallet PIN or OTP.
6. ARYANZZ creates a checkout URL with the selected payment method and a unique support reference embedded in the provider message. The provider URL may open a checkout page first and then hand off to the wallet app; a native-app handoff depends on the provider and device.
7. The member completes payment and returns to the ARYANZZ tab. The page checks the ARYANZZ order status every five seconds. This is polling of ARYANZZ's order record, not a direct poll of Trakteer's private payment API.
8. Membership activates only after the Trakteer webhook has been validated. ARYANZZ then displays the success message and a receipt with the selected method and the fee quote saved at checkout.

Current package durations:

| Tier | Weekly | Monthly | Yearly |
|---|---:|---:|---:|
| Starter | 7 days | 30 days | 365 days |
| Pro | 14 days | 60 days | 365 days |
| Ultra | 21 days | 90 days | 365 days |
| Max | 28 days | 120 days | 365 days |

Payments are one-time. ARYANZZ does not auto-renew membership.

## 5. Fees, tax, and receipt limitations

- ARYANZZ uses the Trakteer quote response for the total. It stores the base package amount, PG/transfer fee, platform-fee components returned by the provider, PPN rate/amount if exposed, and total quote.
- The owner-selected option A means the buyer pays the **payment-gateway / transfer fee**. Trakteer’s Platform Fee by Supporter is a separate creator-dashboard setting and is not changed by this Worker variable. Trakteer documents these as two separate settings.
- Do not hardcode a PPN percentage. If Trakteer reports a rate but not a separate tax amount, the storefront shows the rate and explicitly says the amount was not separately exposed.
- The amount verified by the webhook is the gross support `price` that corresponds to the package amount. Provider fees are recorded separately in the quote; they must not be added to the webhook's package-price comparison unless Trakteer changes its payload contract.
- The fee-payer setting in Trakteer must match `TRAKTEER_PAYMENT_FEE_BY_SUPPORTER`. A mismatch can make the previewed total differ from the final checkout total. Confirm with a small real payment before opening sales.
- The direct checkout package relies on undocumented provider endpoints. If method discovery, quote, or payment creation fails after a Trakteer change, ARYANZZ must fail closed rather than activate membership or fabricate a payment URL.
- The provider may display its own tax and fee breakdown at checkout. The ARYANZZ receipt reflects only fields returned by the quote endpoint at the time of checkout.
- Preview Workers do not receive the production webhook secret and must not accept live payments.

## 6. Regression tests

Run:

```sh
npm run test:membership
```

The Trakteer smoke test mocks provider calls and checks method discovery, fee quote, DANA/GoPay/OVO/QRIS checkout creation, OVO phone validation, webhook verification, duplicate protection, exact package durations, and expiry handling. It does not replace a small real-payment test against the creator account.

## References

- [Trakteer Simple Page](https://help.trakteer.id/help-center/articles/62/x)
- [Trakteer webhook payload and token](https://help.trakteer.id/help-center/articles/70/panduan-webhook)
- [Trakteer fees](https://new.trakteer.id/feature-and-pricing)
- [Trakteer terms](https://new.trakteer.id/terms)
- [JSR package: @fomnn/trakteer](https://jsr.io/@fomnn/trakteer)
