import { ConfigManifest, GeneratedConfig, AdditionalConfigObject } from '@kikoda/generated-config';
import { ICertificate } from 'aws-cdk-lib/aws-certificatemanager';
import { OriginRequestPolicy, SecurityPolicyProtocol } from 'aws-cdk-lib/aws-cloudfront';
import { HostedZone, IHostedZone } from 'aws-cdk-lib/aws-route53';
import { HttpMethods } from 'aws-cdk-lib/aws-s3';
import { Source } from 'aws-cdk-lib/aws-s3-deployment';
import { Construct } from 'constructs';
import { SinglePageApp, SinglePageAppProps } from './single-page-app';

/** Presets used for invalidation after deployments to Cloudfront Distributions */
export const DistributionPathsConfig = {
  /** Typical React app build with Create React App/react-scripts
   * that includes a custom config file and config-manifest.json
   */
  REACT_APP: [
    '/asset-manifest.json',
    '/config-manifest.json',
    '/index.html',
    '/manifest.json',
    '/robots.txt',
  ],
};

export interface GenerateWebConfigProps extends AdditionalConfigObject {
  /** The directory where base (optional) and stage level config (json) files are stored. This
   * should be relative to `appDir`. When using `generateConfig`, there needs to at least be a
   * `${stage}.config.json` in this directory. You can optionally include a `base.config.json`
   * file that all stage configs will inherit from (likewise you can override base config values
   * in stage level configs if needed).
   */
  readonly configDir: string;
}

export interface WebsiteProps {
  /** String indicator of which environment/stage is being deployed ex. 'dev', 'test', 'prod' */
  readonly stage: string;

  /** This should be the root directory of the git repository. Depending on your repository setup this may be required for Docker-based bundling. This path, if provided will be used as the mount point for the Docker container during bundling. If this is not provided, the `appDir` path will be used. */
  readonly repoRoot?: string;

  /** The full absolute path of the Single Page App */
  readonly appDir: string;

  /** The command for building the website (e.g. "yarn run build"). */
  readonly buildCommand?: string;

  /** Path to the build output, relative to the `appDir` */
  readonly buildDir?: string;

  /**
   * Provide an array of glob patterns to exclude from the build output. This is useful if you have
   * files that are generated during the build process that you don't want to include in the
   * final build output.
   */
  readonly buildAssetExcludes?: string[];

  readonly bundling?: SinglePageAppProps['bundling'];

  /** A description of the website. */
  readonly description?: string;

  /**
   * The name of the index document to load, typically 'index.html'
   *
   * @default "index.html"
   */
  readonly indexDoc?: string;

  /** Specify options for generating a web config from base and stage level configs. Must enable `generateWebConfig`. */
  readonly generateWebConfigProps?: GenerateWebConfigProps;

  /**
   * Specify a domain name to use for the website. This property is required unless `onlyDefaultDomain` is `true`, in which case it will be ignored.
   */
  readonly domainName?: string;

  /**
   * Specify alternate domain names to use for the website. An Alias record will
   * only be created if the alternate domain name is in the provided hosted zone.
   * If you need to use a different hosted zone, consider using the `certificate`
   * option instead to provide a certificate with the alternate domain names.
   * This property will be ignored if `onlyDefaultDomain` is `true`.
   *
   * @default - No alternate domain names
   */
  readonly alternateDomainNames?: string[];

  /**
   * Provide an ACM certificate to use for the website. This property will be ignored if `onlyDefaultDomain` is `true`.
   */
  readonly certificate?: ICertificate;

  /**
   * Specify an existing hosted zone to use for the website. This property will be ignored if `onlyDefaultDomain` is `true`.
   *
   * @default - This construct will try to lookup an existing hosted zone for the domain name provided, unless `onlyDefaultDomain` is `true`.
   */
  readonly hostedZone?: IHostedZone;

  /**
   * Do not create or look up a hosted zone or certificates for the website. The website will be served under the default CloudFront domain only.
   * Setting this to `true` will ignore the values set for `certificate`, `domainName`, `alternateDomainNames`, and `hostedZone`.
   *
   * @default false
   */
  readonly onlyDefaultDomain?: boolean;

  /** Setup S3 bucket and Cloudfront distribution to allow CORS requests. Optionally specify the allowed Origins with `corsAllowedOrigins` */
  readonly enableCors?: boolean;

  /**
   * Specify a list of allowed request origins to use when configuring CORS (must also specify `enableCors`).
   *
   * @default - ['*']
   */
  readonly corsAllowedOrigins?: string[];

  /**
   * Specify the paths to be invalidated in the Cloudfront Distribution at the end of the deployment.
   *
   * @default - All files in the distribution will be invalidated unless disableInvalidation is set to true.
   */
  readonly cloudfrontInvalidationPaths?: string[];

  /**
   * Disable the CloudFront Distribution cache invalidation that runs after deployment.
   * When enabled, `cloudfrontInvalidationPaths` is ignored and updated files may
   * continue to be served from the cache until they expire.
   *
   * @default - The files in the distribution are invalidated.
   */
  readonly disableInvalidation?: boolean;

  /**
   * Whether to delete files in the destination bucket that do not exist in the source.
   *
   * @default false - The files are not deleted.
   */
  readonly pruneBucket?: boolean;
}

/** Deploy a single page app with a standard static website architecture to AWS using CloudFront, S3, and Route53. This is typically
 * coupled with the `configProvider` hooks in the `@kikoda/delivery-hooks` package using the `generateWebConfig`
 * and `generateWebConfigProps` options.
 */
export class Website extends Construct {
  /** Full website endpoint w/protocol. */
  public readonly endpoint: string;
  public readonly generatedWebConfig?: GeneratedConfig<AdditionalConfigObject>;

  constructor(scope: Construct, id: string, props: WebsiteProps) {
    super(scope, id);

    const {
      alternateDomainNames,
      appDir,
      buildAssetExcludes,
      buildCommand,
      buildDir,
      bundling,
      certificate,
      cloudfrontInvalidationPaths,
      corsAllowedOrigins,
      description,
      disableInvalidation,
      domainName,
      enableCors,
      generateWebConfigProps,
      hostedZone,
      indexDoc,
      onlyDefaultDomain,
      pruneBucket,
      repoRoot,
      stage,
    } = props;

    // check domain props
    if (!onlyDefaultDomain && domainName === undefined) {
      throw new Error(`domainName must be provided if onlyDefaultDomain is not true`);
    }

    // create frontend config file asset
    if (generateWebConfigProps) {
      // generate dynamic config
      this.generatedWebConfig = new GeneratedConfig({
        stage,
        srcPath: appDir,
        configDir: generateWebConfigProps.configDir,
        additionalConfig: generateWebConfigProps.additionalConfig,
      });
    }

    const spa = new SinglePageApp(this, 'Spa', {
      hostedZone: onlyDefaultDomain
        ? undefined
        : hostedZone ?? HostedZone.fromLookup(this, 'HostedZone', { domainName: domainName! }),
      domainName: onlyDefaultDomain ? undefined : domainName,
      alternateDomainNames: onlyDefaultDomain ? undefined : alternateDomainNames,
      certificate: onlyDefaultDomain ? undefined : certificate,
      onlyDefaultDomain: onlyDefaultDomain,
      repoRoot,
      appDir,
      buildDir,
      buildAssetExcludes: [
        ...(buildAssetExcludes ?? []),
        ...[ConfigManifest.CONFIG_MANIFEST_FILENAME, '*.config.json'],
      ],
      buildCommand,
      bundling,
      description,
      indexDoc: indexDoc ?? 'index.html',
      securityPolicy: SecurityPolicyProtocol.TLS_V1_2_2021,
      originRequestPolicy: enableCors ? OriginRequestPolicy.CORS_S3_ORIGIN : undefined,
      bucketCorsRules: enableCors
        ? [
            {
              allowedHeaders: ['*'],
              allowedMethods: [HttpMethods.GET],
              allowedOrigins: corsAllowedOrigins ?? ['*'],
              exposedHeaders: ['x-amz-server-side-encryption', 'x-amz-request-id', 'x-amz-id-2'],
              maxAge: 3000,
            },
          ]
        : undefined,
      additionalSources: this.generatedWebConfig
        ? webConfigSources(this.generatedWebConfig)
        : undefined,
      cloudfrontInvalidationPaths: cloudfrontInvalidationPaths,
      disableInvalidation: disableInvalidation,
      pruneBucket,
    });

    // export endpoint
    if (onlyDefaultDomain) {
      this.endpoint = `https://${spa.distribution.distributionDomainName}`;
    } else {
      this.endpoint = `https://${domainName}`;
    }
  }
}

function webConfigSources<T extends AdditionalConfigObject>(
  generatedWebConfig: GeneratedConfig<T>,
) {
  return [
    Source.jsonData(
      ConfigManifest.CONFIG_MANIFEST_FILENAME,
      new ConfigManifest(generatedWebConfig.fileName),
    ),
    Source.jsonData(generatedWebConfig.fileName, generatedWebConfig.config),
  ];
}
