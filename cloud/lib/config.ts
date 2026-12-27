/**
 * Stage configuration from CDK context (cdk.json → context.stages.<stage>, or
 * `-c stage=<name>`). Non-secret settings only: no account ids, keys or tokens.
 */
import { askMode } from "../../lib/ask/config";
import type { App } from "aws-cdk-lib";

/**
 * ClearAir's AWS identity. Every deployed name (stacks, tables, functions,
 * buckets, metrics, SSM parameters) derives from these, so a ClearAir deploy can
 * never touch Aura's `Aeroscope-*` stacks in the same account. Wire names the
 * apps depend on (the `x-aeroscope-client` header, the `aeroscope` AppSync
 * namespace, the `aeroscopeAlert` push key) are unchanged until the watch moves.
 */
export const PROJECT = { stackPrefix: "ClearAir", slug: "clearair", metricRoot: "CLEARAIR", tag: "ClearAir" } as const;

/** `clearair-<stage>-<suffix>`: tables, functions, buses and other per-stage resources. */
export const resourceName = (stage: string, suffix: string) => `${PROJECT.slug}-${stage}-${suffix}`;

/** CloudWatch namespace for custom metrics, alarms and dashboards. */
export const metricNamespace = (stage: string) => `${PROJECT.metricRoot}/${stage}`;

/** Lambda service name, also the `Service` metric dimension. */
export const serviceName = (entry: string) => `${PROJECT.slug}-${entry}`;

/** SecureString parameter holding a provider API key. */
export const keyParameterName = (stage: string, key: string) => `/${PROJECT.slug}/${stage}/${key}`;

export interface StageConfig {
  stage: string;
  region: string;
  /** The deployed dashboard (CloudFront) origin, allowed by CORS. */
  webUrl: string;
  devOrigins: string[];
  /** Existing /infra stack tables the backend reads (zone baselines, dashboard scenarios). */
  zonesTableName: string;
  scenariosTableName: string;
  baselineProvenance: "demo" | "verified";
  routing: "amazon-location" | "demo-zone-graph";
  apnsPlatformArnSandbox: string;
  apnsPlatformArnProduction: string;
  /** SNS platform application for Firebase Cloud Messaging (Android app); see cloud/README.md. */
  fcmPlatformArn: string;
  alarmEmail: string;
  /** SES-verified sender for check-in alerts (e.g. alerts@yourdomain). Empty: alerts and contacts answer 503. */
  alertFromEmail: string;
  /** Existing S3 bucket that receives Lambda bundles and templates (no CDK bootstrap needed). */
  assetsBucket: string;
  logRetentionDays: number;
  locationRetentionDays: number;
  /**
   * Put CloudFront in front of the website. New AWS accounts can need a one-off
   * verification (AWS Support) before creating distributions; until then the
   * site is served straight from the Lambda function URL (HTTPS, streaming).
   */
  webCdn: boolean;
  /**
   * Ask ClearAir: "standard" (default) puts Sarvam (India) first with Gemini as backup;
   * "demo" puts Claude on Amazon Bedrock first, for recording the demo video; "free"
   * uses Gemini only. Override per deploy with `ASK_MODE=demo npm run deploy:plan`.
   */
  askMode: "free" | "standard" | "demo";
  /** Bedrock model or inference profile for demo mode (default: the India-only Claude Haiku profile in ap-south-*). */
  askBedrockModel: string;
}

export function stageConfig(app: App): StageConfig {
  const stage = (app.node.tryGetContext("stage") as string) ?? "dev";
  const stages = (app.node.tryGetContext("stages") ?? {}) as Record<string, Partial<StageConfig>>;
  const raw = stages[stage];
  if (!raw) throw new Error(`No configuration for stage "${stage}" in cdk.json context.stages`);
  // Account-specific and personal values stay out of the repo: "{account}" in names is
  // filled from AWS_ACCOUNT_ID, and the alarm email comes from AEROSCOPE_ALARM_EMAIL
  // (both exported by scripts/deploy.sh from the git-ignored cloud/.deploy.env).
  const account = process.env.AWS_ACCOUNT_ID ?? process.env.CDK_DEFAULT_ACCOUNT ?? "";
  if (raw.assetsBucket?.includes("{account}")) {
    if (!account) throw new Error("assetsBucket uses {account}: set AWS_ACCOUNT_ID (scripts/deploy.sh does this)");
    raw.assetsBucket = raw.assetsBucket.replace("{account}", account);
  }
  if (!raw.alarmEmail && process.env.AEROSCOPE_ALARM_EMAIL) raw.alarmEmail = process.env.AEROSCOPE_ALARM_EMAIL;
  if (!raw.alertFromEmail && process.env.CLEARAIR_ALERT_FROM_EMAIL) raw.alertFromEmail = process.env.CLEARAIR_ALERT_FROM_EMAIL;
  const required = ["region", "webUrl", "assetsBucket"] as const;
  for (const key of required) if (!raw[key]) throw new Error(`stages.${stage}.${key} is required`);
  return {
    stage,
    region: raw.region!,
    webUrl: raw.webUrl!.replace(/\/$/, ""),
    devOrigins: raw.devOrigins ?? [],
    zonesTableName: raw.zonesTableName ?? "",
    scenariosTableName: raw.scenariosTableName ?? "",
    baselineProvenance: raw.baselineProvenance === "verified" ? "verified" : "demo",
    routing: raw.routing === "amazon-location" ? "amazon-location" : "demo-zone-graph",
    apnsPlatformArnSandbox: raw.apnsPlatformArnSandbox ?? "",
    apnsPlatformArnProduction: raw.apnsPlatformArnProduction ?? "",
    fcmPlatformArn: raw.fcmPlatformArn ?? "",
    alarmEmail: raw.alarmEmail ?? "",
    alertFromEmail: raw.alertFromEmail ?? "",
    assetsBucket: raw.assetsBucket!,
    logRetentionDays: raw.logRetentionDays ?? 14,
    locationRetentionDays: raw.locationRetentionDays ?? 30,
    webCdn: raw.webCdn ?? true,
    askMode: askMode((app.node.tryGetContext("askMode") as string | undefined) ?? raw.askMode),
    askBedrockModel: raw.askBedrockModel ?? (raw.region!.startsWith("ap-south-") ? "in.anthropic.claude-haiku-5-5" : "global.anthropic.claude-haiku-5-5"),
  };
}
