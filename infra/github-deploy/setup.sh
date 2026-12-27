#!/usr/bin/env bash
# One-time: create the roles that let GitHub Actions deploy ClearAir (github-deploy.yaml).
# Prints the change set and asks before applying. Run with your own AWS sign-in.
#
#   bash infra/github-deploy/setup.sh            # repository VirusHacks/ClearAir, environment "production"
#   REPOSITORY=owner@id/name@id bash infra/github-deploy/setup.sh   (GitHub immutable subject)
set -euo pipefail
export AWS_PAGER=""
cd "$(dirname "$0")"
REGION="${AWS_REGION:-ap-south-1}"
STACK="ClearAir-github-deploy"
# GitHub signs this repository's tokens with its immutable subject (owner@id/name@id),
# so the trust rule must use that form: see repos/VirusHacks/ClearAir/actions/oidc/customization/sub.
REPOSITORY="${REPOSITORY:-VirusHacks@192218247/ClearAir@1503491304}"
EXISTS="$(aws iam list-open-id-connect-providers --query "length(OpenIDConnectProviderList[?ends_with(Arn,'token.actions.githubusercontent.com')])" --output text)"
CREATE_PROVIDER=true; [[ "$EXISTS" != "0" ]] && CREATE_PROVIDER=false

aws --region "$REGION" cloudformation deploy --stack-name "$STACK" --template-file github-deploy.yaml \
  --capabilities CAPABILITY_NAMED_IAM --no-execute-changeset \
  --parameter-overrides "Repository=$REPOSITORY" "CreateOidcProvider=$CREATE_PROVIDER" \
  --tags Project=ClearAir ManagedBy=CloudFormation
CS="$(aws --region "$REGION" cloudformation list-change-sets --stack-name "$STACK" --query 'Summaries[?Status==`CREATE_COMPLETE`]|[-1].ChangeSetName' --output text)"
aws --region "$REGION" cloudformation describe-change-set --stack-name "$STACK" --change-set-name "$CS" \
  --query 'Changes[].ResourceChange.[Action,LogicalResourceId,ResourceType]' --output table
read -r -p "Apply this change set to $STACK? [y/N] " yes
[[ "$yes" == "y" || "$yes" == "Y" ]] || { echo "Not applied."; exit 0; }
aws --region "$REGION" cloudformation execute-change-set --stack-name "$STACK" --change-set-name "$CS"
aws --region "$REGION" cloudformation wait stack-create-complete --stack-name "$STACK" 2>/dev/null \
  || aws --region "$REGION" cloudformation wait stack-update-complete --stack-name "$STACK"
aws --region "$REGION" cloudformation describe-stacks --stack-name "$STACK" --query 'Stacks[0].Outputs[].[OutputKey,OutputValue]' --output table
echo "Add both values as GitHub secrets (Settings → Secrets and variables → Actions), and create the"
echo "'production' environment with yourself as a required reviewer (Settings → Environments)."
