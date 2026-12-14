import { KikodaOpenSourceProject } from '@kikoda/projen-templates';
import { YamlFile } from 'projen';
import { AwsCdkConstructLibrary } from 'projen/lib/awscdk';
import { GithubCredentials, PullRequestLintTrigger } from 'projen/lib/github';
import {
  ArrowParens,
  EndOfLine,
  NodePackageManager,
  TrailingComma,
  TypescriptConfig,
  TypescriptConfigExtends,
} from 'projen/lib/javascript';

const project = new AwsCdkConstructLibrary({
  name: 'kikoda-cdk-constructs',
  description:
    'Collection of useful platform constructs for modern applications deployed with AWS CDK',
  author: 'Kikoda, LLC',
  authorAddress: 'platform@kikoda.com',
  repositoryUrl: 'https://github.com/KikodaCode/kikoda-cdk-constructs.git',
  packageName: '@kikoda/cdk-constructs',
  packageManager: NodePackageManager.YARN_CLASSIC,
  defaultReleaseBranch: 'main',
  keywords: ['cdk', 'awscdk', 'compliance', 'configuration', 'websites', 'scaffolding', 'cicd'],
  stability: 'experimental',
  license: 'Apache-2.0',
  cdkVersion: '2.156.0',
  npmTrustedPublishing: true,
  projenrcTs: true,
  // jsii 1.x generates its own `tsconfig.json` which conflicts with projen.
  disableTsconfig: true,
  devContainer: true,
  vscode: true,
  docgen: true,
  codeCov: true,
  codeCovTokenSecret: 'CODECOV_TOKEN',
  pullRequestTemplate: false,
  prettier: true,
  prettierOptions: {
    settings: {
      printWidth: 100,
      tabWidth: 2,
      useTabs: false,
      semi: true,
      singleQuote: true,
      trailingComma: TrailingComma.ALL,
      arrowParens: ArrowParens.AVOID,
      endOfLine: EndOfLine.LF,
    },
  },
  tsconfig: {
    compilerOptions: { esModuleInterop: true, skipLibCheck: true },
  },
  jsiiVersion: '1.x',
  deps: ['@kikoda/generated-config'] /* Runtime dependencies of this module. */,
  peerDeps: ['@kikoda/generated-config'] /* Peer dependencies of this module. */,
  bundledDeps: [
    '@yarnpkg/esbuild-plugin-pnp',
    'esbuild',
    'fs-extra',
    'lodash',
    'minimatch',
  ] /* Dependencies that must be bundled into this module. */,
  devDeps: [
    '@jest/globals',
    '@kikoda/generated-config',
    '@kikoda/projen-templates',
    '@types/fs-extra',
    '@types/lodash@4.14.191',
    '@types/minimatch',
    'delay',
  ] /* Build dependencies for this module. */,
  gitignore: ['test/dist/spa_local_build_artifact'],
  githubOptions: {
    projenCredentials: GithubCredentials.fromApp(),
    pullRequestLintOptions: {
      trigger: PullRequestLintTrigger.PULL_REQUEST,
    },
  },
  autoApproveUpgrades: true,
  autoApproveOptions: {
    allowedUsernames: ['projen-workflows[bot]'],
  },
  jestOptions: {
    jestConfig: {
      coveragePathIgnorePatterns: ['/node_modules/', 'test/util.ts'],
      globals: {
        'ts-jest': {
          isolatedModules: true,
        },
      },
    },
  },
  typecheckTests: true,
  publishToNuget: {
    dotNetNamespace: 'Kikoda.CdkConstructs',
    packageId: 'Kikoda.CdkConstructs',
    trustedPublishing: true,
  },
});

/**
 * Create `test/tsconfig.json` for jsii 1.x <-> projen compatibility.
 */
new TypescriptConfig(project, {
  fileName: 'test/tsconfig.json',
  extends: TypescriptConfigExtends.fromTypescriptConfigs([project.tsconfigDev!]),
  include: ['**/*.ts'],
  exclude: ['node_modules'],
  compilerOptions: {
    isolatedModules: true,
    noEmit: true,
    rootDir: '..',
    skipLibCheck: true,
    stripInternal: true,
  },
});

// Unignore `projenrc/tsconfig.json` from git.
project.addGitIgnore('!/projenrc/tsconfig.json');

/**
 * Unable to upgrade to `jsii@5` and `jsii-rosetta@5` because of inclusion of
 * generic types.
 *
 * Generic types are not supported in all jsii target languages so `jsii@5`
 * reports generic types as a compilation error instead of silently ignoring
 * them as is done in `jsii@1.x`.
 *
 * @ref https://aws.github.io/jsii/user-guides/lib-author/typescript-restrictions/#typescript-mapped-types
 */
project.tasks.addEnvironment('JSII_SUPPRESS_UPGRADE_PROMPT', 'true');

new YamlFile(project, 'codecov.yml', {
  obj: {
    coverage: {
      status: {
        patch: true,
      },
    },
  },
});

new KikodaOpenSourceProject(project, {
  title: 'Kikoda CDK Constructs Library',
});

project.synth();
