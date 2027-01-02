# Release email: State of Davao Web 2026

Copy-paste-ready subscriber announcement for the published 2026 edition. Replace every bracketed placeholder (`[N]`, `[X]`, `[Y]`, `[A]`, `[B]`, `[C]`) from the verified post-close `reports/2026/data/v1/` bundle before sending.

## Header metadata

- Audience: `report_subscribers` where `edition = '2026'` only. Never roll these addresses into 2027 outreach or any other list without a fresh opt-in. Delete all `edition = '2026'` rows within 14 days after sending.
- From: `Ned (webDavao) <hello@webdavao.org>`
- Reply-To: `hello@webdavao.org`
- Subject (primary): `State of Davao Web 2026 results are live`
- Subject (alternate 1): `Year one of State of Davao Web: the results`
- Subject (alternate 2): `Your copy of the State of Davao Web 2026 report`
- Preheader: `[N] responses, three signals we can act on, and the open data.`
- Target URL: `https://state.webdavao.org/2026`
- Tracking: Disable open tracking and click-tracking link rewrites in your mail sender.

## Placeholder map

Each takeaway bullet uses placeholders that map to published `count` and `asked` values in `reports/2026/data/v1/aggregates.csv` and `reports/2026/data/v1/report.json` after test-entry exclusion and small-cell suppression (`k = 5` with complementary suppression):

- `[N]`: total verified responses in `report.json` (`verifiedResponses`).
- Bullet 1 (scheduling and visibility): `[X]` = scheduling conflicts count, `[A]` = unaware of event timing count, `[Y]` = `asked` for the event attendance barriers question.
- Bullet 2 (community requests): `[X]` = mentorship count, `[A]` = more advanced talks count, `[B]` = networking events count, `[Y]` = `asked` for the community needs question.
- Bullet 3 (everyday stack): `[X]` = JavaScript count, `[A]` = TypeScript count, `[B]` = Python count, `[C]` = AI tools for development count, `[Y]` = `asked` for the relevant stack question (if AI tools come from a separate question with a different denominator, split that figure into its own sentence with its own `asked` count).

If any listed count is withheld under `k = 5` or complementary suppression in the final bundle, remove that item or rewrite the bullet using only published counts. Do not substitute estimates or pre-close drafts.

## Plain-text companion

Send this as the `text/plain` MIME part alongside the HTML email below (or on its own if sending plain text only).

```text
State of Davao Web 2026 results are live
https://state.webdavao.org/2026

Hi everyone,

You asked to receive the State of Davao Web 2026 report when fieldwork closed.
It is live now.

[N] verified responses came in between August 2026 and January 2027. That is a
small year one, and we say so plainly inside the report. We withhold breakdowns
below k = 5 and any cells that could reveal them by subtraction.

Three signals stood out enough to act on right away:

- Scheduling and visibility: [X] of [Y] said scheduling conflicts keep them
  from local events, and [A] of [Y] did not know when events were happening.
- Community requests: [X] of [Y] asked for mentorship, [A] of [Y] for more
  advanced talks, and [B] of [Y] for networking events.
- Everyday stack: [X] of [Y] used JavaScript, [A] of [Y] used TypeScript,
  [B] of [Y] used Python, and [C] of [Y] used AI tools for development.

Read the full report and open data files:
https://state.webdavao.org/2026

If you want one reminder when the 2027 survey opens, you can opt in separately
at the bottom of the report page.

We store your email separately from survey answers and never link it to them.
It is only for this message, and we will delete it within 14 days after
sending.

Ned
Community Lead, webDavao
hello@webdavao.org
```

## HTML email template

Single-column, table-based email HTML with inline CSS only. It uses zero scripts, zero external fonts or images, zero open-tracking pixels, and zero click-tracking redirects.

```html
<!doctype html>
<html lang="en">
  <head>
    <meta charset="utf-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1.0" />
    <meta name="x-apple-disable-message-reformatting" />
    <meta name="color-scheme" content="light" />
    <meta name="supported-color-schemes" content="light" />
    <title>State of Davao Web 2026 results are live</title>
  </head>
  <body style="margin:0;padding:0;background-color:#f8f6f0;color:#191d19;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Arial,sans-serif;font-size:15px;line-height:1.6;-webkit-text-size-adjust:100%;-ms-text-size-adjust:100%;">
    <span style="display:none;font-size:1px;line-height:1px;max-height:0;max-width:0;opacity:0;overflow:hidden;mso-hide:all;">[N] responses, three signals we can act on, and the open data.&zwnj;&nbsp;&zwnj;&nbsp;&zwnj;&nbsp;&zwnj;&nbsp;&zwnj;&nbsp;&zwnj;&nbsp;&zwnj;&nbsp;&zwnj;&nbsp;&zwnj;&nbsp;&zwnj;&nbsp;&zwnj;&nbsp;&zwnj;&nbsp;&zwnj;&nbsp;&zwnj;&nbsp;</span>
    <table role="presentation" cellpadding="0" cellspacing="0" border="0" width="100%" bgcolor="#f8f6f0" style="width:100%;background-color:#f8f6f0;border-collapse:collapse;">
      <tr>
        <td align="center" style="padding:24px 16px 32px 16px;">
          <table role="presentation" cellpadding="0" cellspacing="0" border="0" width="580" style="width:100%;max-width:580px;border-collapse:collapse;background-color:#f8f6f0;">
            <tr>
              <td bgcolor="#132a1e" style="background-color:#132a1e;padding:28px 28px 26px 28px;">
                <p style="margin:0 0 10px 0;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Arial,sans-serif;font-size:12px;line-height:1.4;font-weight:600;letter-spacing:0.04em;color:#d4dad0;">webDavao</p>
                <h1 style="margin:0;font-family:Georgia,'Times New Roman',serif;font-size:28px;line-height:1.18;font-weight:600;color:#f5f3ec;">State of Davao Web 2026</h1>
              </td>
            </tr>
            <tr>
              <td bgcolor="#f8f6f0" style="background-color:#f8f6f0;padding:28px 28px 8px 28px;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Arial,sans-serif;font-size:15px;line-height:1.6;color:#191d19;">
                <p style="margin:0 0 16px 0;color:#191d19;">Hi everyone,</p>
                <p style="margin:0 0 16px 0;color:#191d19;">You asked to receive the State of Davao Web 2026 report when fieldwork closed. It is live now.</p>
                <p style="margin:0 0 20px 0;color:#191d19;">[N] verified responses came in between August 2026 and January 2027. That is a small year one, and we say so plainly inside the report. We withhold breakdowns below k = 5 and any cells that could reveal them by subtraction.</p>
                <p style="margin:0 0 12px 0;color:#191d19;font-weight:600;">Three signals stood out enough to act on right away:</p>
                <table role="presentation" cellpadding="0" cellspacing="0" border="0" width="100%" style="width:100%;border-collapse:collapse;margin:0 0 24px 0;">
                  <tr>
                    <td valign="top" style="padding:0 10px 10px 0;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Arial,sans-serif;font-size:15px;line-height:1.6;color:#132a1e;">&bull;</td>
                    <td valign="top" style="padding:0 0 10px 0;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Arial,sans-serif;font-size:15px;line-height:1.6;color:#191d19;">Scheduling and visibility: [X] of [Y] said scheduling conflicts keep them from local events, and [A] of [Y] did not know when events were happening.</td>
                  </tr>
                  <tr>
                    <td valign="top" style="padding:0 10px 10px 0;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Arial,sans-serif;font-size:15px;line-height:1.6;color:#132a1e;">&bull;</td>
                    <td valign="top" style="padding:0 0 10px 0;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Arial,sans-serif;font-size:15px;line-height:1.6;color:#191d19;">Community requests: [X] of [Y] asked for mentorship, [A] of [Y] for more advanced talks, and [B] of [Y] for networking events.</td>
                  </tr>
                  <tr>
                    <td valign="top" style="padding:0 10px 0 0;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Arial,sans-serif;font-size:15px;line-height:1.6;color:#132a1e;">&bull;</td>
                    <td valign="top" style="padding:0;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Arial,sans-serif;font-size:15px;line-height:1.6;color:#191d19;">Everyday stack: [X] of [Y] used JavaScript, [A] of [Y] used TypeScript, [B] of [Y] used Python, and [C] of [Y] used AI tools for development.</td>
                  </tr>
                </table>
                <table role="presentation" cellpadding="0" cellspacing="0" border="0" style="border-collapse:collapse;margin:0 0 14px 0;">
                  <tr>
                    <td bgcolor="#ebc45d" style="background-color:#ebc45d;border-radius:0;">
                      <a href="https://state.webdavao.org/2026" style="display:inline-block;padding:12px 22px;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Arial,sans-serif;font-size:15px;line-height:1.2;font-weight:600;color:#191d19;text-decoration:none;border-radius:0;">Read the 2026 report</a>
                    </td>
                  </tr>
                </table>
                <p style="margin:0 0 24px 0;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Arial,sans-serif;font-size:13px;line-height:1.5;color:#525a54;">Read the full report and open data files: <a href="https://state.webdavao.org/2026" style="color:#132a1e;text-decoration:underline;">https://state.webdavao.org/2026</a></p>
                <p style="margin:0 0 24px 0;color:#191d19;">If you want one reminder when the 2027 survey opens, you can opt in separately at the bottom of the report page.</p>
              </td>
            </tr>
            <tr>
              <td bgcolor="#f8f6f0" style="background-color:#f8f6f0;padding:0 28px 28px 28px;">
                <table role="presentation" cellpadding="0" cellspacing="0" border="0" width="100%" style="width:100%;border-collapse:collapse;">
                  <tr>
                    <td style="border-top:1px solid #d9d6cc;padding-top:18px;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Arial,sans-serif;font-size:13px;line-height:1.55;color:#525a54;">
                      <p style="margin:0 0 12px 0;color:#525a54;">We store your email separately from survey answers and never link it to them. It is only for this message, and we will delete it within 14 days after sending.</p>
                      <p style="margin:0;color:#191d19;">Ned<br />Community Lead, webDavao<br /><a href="mailto:hello@webdavao.org" style="color:#132a1e;text-decoration:underline;">hello@webdavao.org</a></p>
                    </td>
                  </tr>
                </table>
              </td>
            </tr>
          </table>
        </td>
      </tr>
    </table>
  </body>
</html>
```

## Pre-send verification checklist

- [ ] Replace `[N]`, `[X]`, `[Y]`, `[A]`, `[B]`, and `[C]` directly from the verified `reports/2026/data/v1/aggregates.csv` and `reports/2026/data/v1/report.json` files after excluding test entries. Replace each bullet's placeholders individually rather than using global find-and-replace, because `[X]`, `[Y]`, `[A]`, and `[B]` refer to different questions per bullet. Confirm no bracketed placeholders remain in the subject, preheader, plain-text part, or HTML part.
- [ ] Confirm every count cited in the email clears `k = 5` and matches the published report pages (drop or rewrite any item withheld under small-cell or complementary suppression).
- [ ] Confirm `https://state.webdavao.org/2026` and `https://state.webdavao.org/2026/data` return HTTP `200`, and verify downloaded bundle files match the SHA-256 checksums in `manifest.json`.
- [ ] Export recipients strictly from `report_subscribers` where `edition = '2026'`. Deduplicate addresses and remove any prior opt-out requests. Never mix in `edition = '2027'` rows.
- [ ] Send individually per recipient or via BCC so subscriber email addresses are never exposed in `To` or `CC`.
- [ ] Verify the raw sent test message has zero open-tracking pixels, zero external fonts or images, and zero click-tracking or link-rewriting wrappers on `https://state.webdavao.org/2026`.
- [ ] Inspect both the HTML rendering and the plain-text fallback in at least one desktop email client and one mobile email client. Confirm readable contrast (including dark mode if supported by the client) and working links.
- [ ] Confirm `From` and `Reply-To` are `hello@webdavao.org` and replies route to a monitored inbox.

## Post-send verification and cleanup

- [ ] Record the send date, time (PHT), sender account, and total recipients delivered/bounced in your private release log (do not commit subscriber addresses).
- [ ] Retry only transient soft bounces within the 14-day window; drop hard bounces without re-adding them to future editions.
- [ ] Set a calendar reminder and delete all `edition = '2026'` rows from `report_subscribers` within 14 days after the send date, per `docs/data-retention-policy.md`.
- [ ] Delete any temporary local recipient CSV or export files once the send and 14-day purge are complete.
- [ ] Confirm no `edition = '2026'` address was copied into `edition = '2027'` outreach or any general mailing list.
