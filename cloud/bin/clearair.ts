/**
 * ClearAir CDK app. Synthesizes CloudFormation templates only; deployment
 * goes through AWS CLI change sets (scripts/deploy.sh) so every change is
 * reviewed before it is applied. No CDK bootstrap: assets go to the stage's
 * existing bucket via the CLI-credentials synthesizer.
 */
import { App, CliCredentialsStackSynthesizer, Tags } from "aws-cdk-lib";
import { AppStack } from "../lib/app-stack";
import { PROJECT, stageConfig } from "../lib/config";
import { DataStack } from "../lib/data-stack";
import { WebStack, webBundleExists } from "../lib/web-stack";

const app = new App();
const config = stageConfig(app);
const synthesizer = () =>
  new CliCredentialsStackSynthesizer({ fileAssetsBucketName: config.assetsBucket, bucketPrefix: `${PROJECT.slug}-cdk/${config.stage}/` });
const env = { region: config.region };

const data = new DataStack(app, `${PROJECT.stackPrefix}-${config.stage}-Data`, {
  env,
  synthesizer: synthesizer(),
  description: "ClearAir stateful resources: Cognito users and DynamoDB tables (retained).",
  config,
});
const appStack = new AppStack(app, `${PROJECT.stackPrefix}-${config.stage}-App`, {
  env,
  synthesizer: synthesizer(),
  description: "ClearAir API, functions, events, real-time, routing and monitoring.",
  config,
  data,
});
appStack.addStackDependency(data);

// The website stack needs the packaged Next.js bundle (scripts/deploy.sh builds it first).
if (webBundleExists()) {
  const web = new WebStack(app, `${PROJECT.stackPrefix}-${config.stage}-Web`, {
    env,
    synthesizer: synthesizer(),
    description: "ClearAir website: Next.js on Lambda behind CloudFront.",
    config,
    apiUrl: appStack.apiUrl,
  });
  web.addStackDependency(appStack);
} else {
  console.warn("Web bundle not built (infra/web/.build/app): skipping the Web stack. Run ../infra/web/build.sh to include it.");
}

Tags.of(app).add("Project", PROJECT.tag);
Tags.of(app).add("Environment", config.stage);
Tags.of(app).add("ManagedBy", "AWS-CDK");

app.synth();
