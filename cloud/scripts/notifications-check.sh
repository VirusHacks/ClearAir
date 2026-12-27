#!/usr/bin/env bash
# Read-only: is each ClearAir notification channel ready to reach a person?
#
#   npm run notifications:check            # the default stage (cdk.json context.stage)
#   STAGE=dev npm run notifications:check
#
# 1. Alarm emails to the operator: an address is configured, and its SNS
#    subscription is confirmed (Amazon sends a confirmation link after deploy).
# 2. Emergency-contact emails ("Send help" on the watch): an SES sender is set,
#    verified, and the account is out of the SES sandbox (in the sandbox SES
#    delivers only to verified addresses, so real contacts would get nothing).
# 3. Push to phones and watches: SNS platform applications (optional).
#
# Changes nothing and prints no secrets. Exit code 1 when a safety channel
# (contact alerts) is not ready, so it can gate a release.
set -uo pipefail
export AWS_PAGER=""
cd "$(dirname "$0")/.."
STAGE="${STAGE:-$(node -p "require('./cdk.json').context.stage || 'dev'")}"
[[ -f .deploy.env ]] && { set -a; source .deploy.env; set +a; }
cfg() { node -p "require('./cdk.json').context.stages['$STAGE']['$1'] || ''"; }
REGION="$(cfg region)"
aws_() { aws --region "$REGION" "$@"; }
mask() { local e="$1"; [[ "$e" == *@* ]] && echo "${e:0:2}…@${e#*@}" || echo "$e"; }

ok() { echo "  ok    $*"; }
warn() { echo "  !!    $*"; }
FAIL=0

if ! aws_ sts get-caller-identity >/dev/null 2>&1; then
  echo "AWS credentials missing or expired: run 'aws login' and try again." >&2
  exit 2
fi
ACCOUNT="$(aws_ sts get-caller-identity --query Account --output text)"
TOPIC="arn:aws:sns:$REGION:$ACCOUNT:clearair-$STAGE-alarms"
echo "ClearAir $STAGE notifications ($REGION)"

echo "1. Alarm emails (operator)"
ALARM_EMAIL="$(cfg alarmEmail)"; ALARM_EMAIL="${ALARM_EMAIL:-${AEROSCOPE_ALARM_EMAIL:-}}"
if [[ -z "$ALARM_EMAIL" ]]; then
  warn "No alarm email: alarms fire but nobody hears. Put AEROSCOPE_ALARM_EMAIL=… in cloud/.deploy.env and deploy."
elif ! aws_ sns get-topic-attributes --topic-arn "$TOPIC" >/dev/null 2>&1; then
  warn "Alarm topic not deployed yet ($TOPIC). Deploy the App stack first."
else
  SUB="$(aws_ sns list-subscriptions-by-topic --topic-arn "$TOPIC" \
    --query "Subscriptions[?Protocol=='email' && Endpoint=='$ALARM_EMAIL'].SubscriptionArn | [0]" --output text)"
  case "$SUB" in
    None|"")
      warn "$(mask "$ALARM_EMAIL") is not subscribed to the alarm topic."
      warn "If the App stack already has it, the confirmation expired (SNS deletes unconfirmed subscriptions after 3 days)."
      warn "Re-subscribe, then click the link in the email: aws sns subscribe --region $REGION --topic-arn $TOPIC --protocol email --notification-endpoint <address>" ;;
    PendingConfirmation) warn "$(mask "$ALARM_EMAIL") has not confirmed: open the 'AWS Notification - Subscription Confirmation' email and click the link." ;;
    *) ok "$(mask "$ALARM_EMAIL") receives alarms" ;;
  esac
fi

echo "2. Emergency-contact emails (watch 'Send help')"
FROM="$(cfg alertFromEmail)"; FROM="${FROM:-${CLEARAIR_ALERT_FROM_EMAIL:-}}"
PROD_ACCESS="$(aws_ sesv2 get-account --query ProductionAccessEnabled --output text 2>/dev/null || echo unknown)"
if [[ -z "$FROM" ]]; then
  warn "No sender: 'Send help' answers 'Alert not sent' and contacts can't be added. Verify an SES identity, then set CLEARAIR_ALERT_FROM_EMAIL=… in cloud/.deploy.env and deploy."
  FAIL=1
else
  DOMAIN="${FROM#*@}"
  ADDR_OK="$(aws_ sesv2 get-email-identity --email-identity "$FROM" --query VerifiedForSendingStatus --output text 2>/dev/null || echo False)"
  DOMAIN_OK="$(aws_ sesv2 get-email-identity --email-identity "$DOMAIN" --query VerifiedForSendingStatus --output text 2>/dev/null || echo False)"
  if [[ "$ADDR_OK" == "True" || "$DOMAIN_OK" == "True" ]]; then ok "sender $(mask "$FROM") is verified in SES"; else warn "sender $(mask "$FROM") is not verified in SES ($REGION)"; FAIL=1; fi
fi
case "$PROD_ACCESS" in
  True) ok "SES production access: contacts receive alerts" ;;
  False) warn "SES is in the sandbox: it delivers only to verified addresses, so real contacts get nothing. Request production access (SES console → Account dashboard)."; FAIL=1 ;;
  *) warn "Could not read the SES account status" ;;
esac

echo "3. Push to phones and watches (optional)"
PUSH=0
for key in apnsPlatformArnSandbox apnsPlatformArnProduction fcmPlatformArn; do
  ARN="$(cfg "$key")"
  [[ -z "$ARN" ]] && continue
  PUSH=1
  ENABLED="$(aws_ sns get-platform-application-attributes --platform-application-arn "$ARN" --query 'Attributes.Enabled' --output text 2>/dev/null || echo missing)"
  [[ "$ENABLED" == "true" ]] && ok "$key enabled" || warn "$key: platform application $ENABLED"
done
[[ "$PUSH" == 0 ]] && echo "  --    Not configured: alerts show while the app is open (cloud/README.md → Push notifications)."

exit "$FAIL"
