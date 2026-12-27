import { App, Stack } from "aws-cdk-lib";
import { Match, Template } from "aws-cdk-lib/assertions";
import { describe, expect, it } from "vitest";
import type { StageConfig } from "../lib/config";
import { AppStack } from "../lib/app-stack";
import { DataStack } from "../lib/data-stack";

const config: StageConfig = {
  stage: "test",
  region: "ap-south-1",
  webUrl: "https://example.test",
  devOrigins: [],
  zonesTableName: "zones",
  scenariosTableName: "scenarios",
  baselineProvenance: "demo",
  routing: "demo-zone-graph",
  apnsPlatformArnSandbox: "",
  apnsPlatformArnProduction: "",
  fcmPlatformArn: "",
  alarmEmail: "",
  alertFromEmail: "",
  assetsBucket: "assets",
  logRetentionDays: 7,
  locationRetentionDays: 30,
  webCdn: false,
  askMode: "free",
  askBedrockModel: "in.anthropic.claude-haiku-5-5",
};

describe("data stack", () => {
  const app = new App();
  const data = new DataStack(app, "Data", { env: { region: "ap-south-1" }, config });
  const template = Template.fromStack(data);

  it("has a safety table whose alerts and invites expire", () => {
    template.hasResourceProperties("AWS::DynamoDB::Table", {
      TableName: "clearair-test-safety",
      TimeToLiveSpecification: { AttributeName: "expiresAt", Enabled: true },
      PointInTimeRecoverySpecification: { PointInTimeRecoveryEnabled: true },
    });
  });

  it("has a Cognito app client for the Android app: email + password, no secret", () => {
    template.hasResourceProperties("AWS::Cognito::UserPoolClient", {
      ClientName: "clearair-test-android",
      GenerateSecret: false,
      ExplicitAuthFlows: Match.arrayWith(["ALLOW_USER_PASSWORD_AUTH", "ALLOW_REFRESH_TOKEN_AUTH"]),
    });
  });

  it("lets the API accept tokens from every app client, the Android one included", () => {
    const resolve = (v: string) => Stack.of(data).resolve(v);
    const audience = data.apiAudience.map(resolve);
    for (const c of [data.webClient, data.iosClient, data.watchClient, data.androidClient]) expect(audience).toContainEqual(resolve(c.userPoolClientId));
  });
});

describe("Ask ClearAir in the app stack", () => {
  const app = new App();
  const env = { region: "ap-south-1", account: "111111111111" };
  const data = new DataStack(app, "AskData", { env, config });
  const stack = new AppStack(app, "AskApp", { env, config: { ...config, askMode: "demo" }, data });
  const template = Template.fromStack(stack);

  it("runs as its own function with time for a spoken answer, in the mode the stage chose", () => {
    template.hasResourceProperties("AWS::Lambda::Function", {
      Timeout: 28,
      MemorySize: 1024,
      Environment: { Variables: Match.objectLike({ ASK_MODE: "demo", ASK_BEDROCK_MODEL: "in.anthropic.claude-haiku-5-5", ASK_GEMINI_KEY_PARAM: "/clearair/test/gemini-api-key" }) },
    });
  });

  it("is a public POST route with its own tight throttle", () => {
    template.hasResourceProperties("AWS::ApiGatewayV2::Route", { RouteKey: "POST /v1/ask", AuthorizationType: "NONE" });
    template.hasResourceProperties("AWS::ApiGatewayV2::Stage", {
      RouteSettings: Match.objectLike({ "POST /v1/ask": { ThrottlingRateLimit: 2, ThrottlingBurstLimit: 5 } }),
    });
  });

  it("raises an alarm when questions go unanswered or go to the backup provider", () => {
    for (const name of ["AskUnavailable", "AskBackupUsed"]) template.hasResourceProperties("AWS::CloudWatch::Alarm", { MetricName: name });
  });

  it("serves spoken warnings from the same function, throttled, with a 7-day speech cache", () => {
    template.hasResourceProperties("AWS::ApiGatewayV2::Route", { RouteKey: "POST /v1/speak", AuthorizationType: "NONE" });
    template.hasResourceProperties("AWS::ApiGatewayV2::Stage", {
      RouteSettings: Match.objectLike({ "POST /v1/speak": { ThrottlingRateLimit: 5, ThrottlingBurstLimit: 10 } }),
    });
    template.hasResourceProperties("AWS::CloudWatch::Alarm", { MetricName: "SpeakUnavailable" });
    template.hasResourceProperties("AWS::Lambda::Function", { Environment: { Variables: Match.objectLike({ SPEECH_BUCKET: Match.anyValue() }) } });
    const policies = JSON.stringify(template.findResources("AWS::IAM::Policy"));
    expect(policies).toContain("/speech/*");
    Template.fromStack(data).hasResourceProperties("AWS::S3::Bucket", {
      LifecycleConfiguration: { Rules: Match.arrayWith([Match.objectLike({ Id: "expire-speech", Prefix: "speech/", ExpirationInDays: 7 })]) },
    });
  });

  it("may call only the configured Claude model on Bedrock, and read only its own keys", () => {
    const policies = JSON.stringify(template.findResources("AWS::IAM::Policy"));
    expect(policies).toContain("inference-profile/in.anthropic.claude-haiku-5-5");
    expect(policies).toContain("foundation-model/anthropic.claude-haiku-5-5");
    expect(policies).not.toMatch(/"bedrock:\*"/);
    expect(policies).toContain("parameter/clearair/test/sarvam-api-key");
  });
});
