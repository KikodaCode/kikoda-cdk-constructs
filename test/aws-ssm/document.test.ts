import * as cdk from 'aws-cdk-lib';
import { App, Stack } from 'aws-cdk-lib';
import { Match, Template } from 'aws-cdk-lib/assertions';
import * as iam from 'aws-cdk-lib/aws-iam';
import { AutomationDocument, DocumentType, UpdateMethod } from '../../src/aws-ssm/document';

describe('AutomationDocument', () => {
  let stack: Stack;

  beforeEach(() => {
    const app = new App();
    stack = new Stack(app, 'Stack', {
      env: { account: '123456789012', region: 'us-east-1' },
    });
  });

  describe('constructor', () => {
    it('creates an automation document with required props', () => {
      new AutomationDocument(stack, 'AutomationDocument', {
        documentName: 'Document',
        content: { schemaVersion: '0.3', description: 'test', mainSteps: [] },
      });

      const template = Template.fromStack(stack);
      template.hasResourceProperties('AWS::SSM::Document', {
        Name: 'Document',
        DocumentType: 'Automation',
        Content: { schemaVersion: '0.3', description: 'test', mainSteps: [] },
      });
    });

    it('sets updateMethod and versionName when provided', () => {
      new AutomationDocument(stack, 'AutomationDocument', {
        documentName: 'Document',
        content: { schemaVersion: '0.3' },
        updateMethod: UpdateMethod.NEW_VERSION,
        versionName: 'v1',
      });

      const template = Template.fromStack(stack);
      template.hasResourceProperties('AWS::SSM::Document', {
        UpdateMethod: 'NewVersion',
        VersionName: 'v1',
      });
    });

    it('exposes documentName, documentArn, type, and version', () => {
      const doc = new AutomationDocument(stack, 'AutomationDocument', {
        documentName: 'Document',
        content: { schemaVersion: '0.3' },
      });

      expect(stack.resolve(doc.documentName)).toEqual({
        Ref: expect.stringMatching(/^AutomationDocument/),
      });
      expect(doc.type).toBe(DocumentType.AUTOMATION);
      expect(doc.version).toBeUndefined();
      const resolvedArn = JSON.stringify(stack.resolve(doc.documentArn));
      expect(resolvedArn).toContain('automation-definition');
      expect(resolvedArn).toContain('123456789012');
    });
  });

  describe('document name validation', () => {
    it('skips validation for unresolved token names', () => {
      expect(
        () =>
          new AutomationDocument(stack, 'AutomationDocument', {
            documentName: cdk.Lazy.string({ produce: () => 'Document' }),
            content: {},
          }),
      ).not.toThrow();
    });

    it('throws when name is too short', () => {
      expect(
        () =>
          new AutomationDocument(stack, 'AutomationDocument', {
            documentName: 'ab',
            content: {},
          }),
      ).toThrow(/Document name must be between 3 and 128 characters/);
    });

    it('throws when name is too long', () => {
      expect(
        () =>
          new AutomationDocument(stack, 'AutomationDocument', {
            documentName: 'a'.repeat(129),
            content: {},
          }),
      ).toThrow(/Document name must be between 3 and 128 characters/);
    });

    it.each(['aws', 'amazon', 'amzn'])('throws when name uses reserved prefix %s', prefix => {
      expect(
        () =>
          new AutomationDocument(stack, 'AutomationDocument', {
            documentName: `${prefix}-Document`,
            content: {},
          }),
      ).toThrow(/reserved by AWS/);
    });

    it('throws when name contains invalid characters', () => {
      expect(
        () =>
          new AutomationDocument(stack, 'AutomationDocument', {
            documentName: 'Document!',
            content: {},
          }),
      ).toThrow(/name must only contain letters, numbers/);
    });
  });

  describe('version name validation', () => {
    it('skips validation for unresolved token version names', () => {
      expect(
        () =>
          new AutomationDocument(stack, 'AutomationDocument', {
            documentName: 'Document',
            content: {},
            versionName: cdk.Lazy.string({ produce: () => 'v1' }),
          }),
      ).not.toThrow();
    });

    it('throws when version is too long', () => {
      expect(
        () =>
          new AutomationDocument(stack, 'AutomationDocument', {
            documentName: 'Document',
            content: {},
            versionName: 'v'.repeat(129),
          }),
      ).toThrow(/Version must be between 1 and 128 characters/);
    });

    it('throws when version contains invalid characters', () => {
      expect(
        () =>
          new AutomationDocument(stack, 'AutomationDocument', {
            documentName: 'Document',
            content: {},
            versionName: 'v 1',
          }),
      ).toThrow(/Version must only contain letters, numbers/);
    });

    it('accepts a valid version name', () => {
      expect(
        () =>
          new AutomationDocument(stack, 'AutomationDocument', {
            documentName: 'Document',
            content: {},
            versionName: 'Release12.1',
          }),
      ).not.toThrow();
    });
  });

  describe('fromAutomationDocumentName', () => {
    it('imports a document by name', () => {
      const doc = AutomationDocument.fromAutomationDocumentName(stack, 'Imported', 'Doc');
      expect(doc.documentName).toBe('Doc');
      expect(doc.type).toBe(DocumentType.AUTOMATION);
      expect(doc.version).toBeUndefined();
      expect(doc.documentArn).toContain('automation-definition/Doc');
    });
  });

  describe('fromAutomationDocumentAttributes', () => {
    it('imports a document with version', () => {
      const doc = AutomationDocument.fromAutomationDocumentAttributes(stack, 'Imported', {
        documentName: 'Doc',
        version: '1',
      });
      expect(doc.documentName).toBe('Doc');
      expect(doc.version).toBe('1');
      expect(doc.type).toBe(DocumentType.AUTOMATION);
      expect(doc.documentArn).toContain('Doc:1');
    });
  });

  describe('fromAutomationDocumentArn', () => {
    it('imports a document by ARN without version', () => {
      const arn = 'arn:aws:ssm:us-east-1:123456789012:automation-definition/Doc';
      const doc = AutomationDocument.fromAutomationDocumentArn(stack, 'Imported', arn);
      expect(doc.documentName).toBe('Doc');
      expect(doc.version).toBeUndefined();
      expect(doc.type).toBe(DocumentType.AUTOMATION);
    });

    it('imports a document by ARN with version', () => {
      const arn = 'arn:aws:ssm:us-east-1:123456789012:automation-definition/Doc:3';
      const doc = AutomationDocument.fromAutomationDocumentArn(stack, 'Imported', arn);
      expect(doc.documentName).toBe('Doc');
      expect(doc.version).toBe('3');
    });

    it('throws for non-automation document ARN', () => {
      const arn = 'arn:aws:ssm:us-east-1:123456789012:document/Doc';
      expect(() => AutomationDocument.fromAutomationDocumentArn(stack, 'Imported', arn)).toThrow(
        /Invalid SSM Automation Document ARN/,
      );
    });

    it('throws when ARN has no resource name', () => {
      const arn = 'arn:aws:ssm:us-east-1:123456789012:automation-definition';
      expect(() => AutomationDocument.fromAutomationDocumentArn(stack, 'Imported', arn)).toThrow(
        /Invalid Automation SSM Document ARN/,
      );
    });
  });

  describe('grants', () => {
    it('grandRead grants read actions on the document ARN', () => {
      const doc = new AutomationDocument(stack, 'AutomationDocument', {
        documentName: 'Document',
        content: { schemaVersion: '0.3' },
      });
      const role = new iam.Role(stack, 'Role', {
        assumedBy: new iam.ServicePrincipal('lambda.amazonaws.com'),
      });

      doc.grandRead(role);

      const template = Template.fromStack(stack);
      template.hasResourceProperties('AWS::IAM::Policy', {
        PolicyDocument: {
          Statement: Match.arrayWith([
            Match.objectLike({
              Action: Match.arrayWith(['ssm:GetDocument', 'ssm:DescribeDocument']),
              Effect: 'Allow',
              Resource: {
                'Fn::Join': Match.arrayWith([
                  Match.arrayWith([Match.stringLikeRegexp('automation-definition')]),
                ]),
              },
            }),
          ]),
        },
      });
    });

    it('grantExecute grants execute actions on the document ARN', () => {
      const doc = new AutomationDocument(stack, 'AutomationDocument', {
        documentName: 'Document',
        content: { schemaVersion: '0.3' },
      });
      const role = new iam.Role(stack, 'Role', {
        assumedBy: new iam.ServicePrincipal('lambda.amazonaws.com'),
      });

      doc.grantExecute(role);

      const template = Template.fromStack(stack);
      template.hasResourceProperties('AWS::IAM::Policy', {
        PolicyDocument: {
          Statement: Match.arrayWith([
            Match.objectLike({
              Action: Match.arrayWith([
                'ssm:StartAutomationExecution',
                'ssm:StopAutomationExecution',
                'ssm:SendCommand',
              ]),
              Effect: 'Allow',
            }),
          ]),
        },
      });
    });
  });

  describe('ARN formatting', () => {
    it('omits account for reserved-prefix document names in imported attributes', () => {
      // Imported docs use the provided name directly; reserved prefix affects ARN formatting.
      // AWS-owned docs like AWS-RunShellScript have no account in ARN.
      const doc = AutomationDocument.fromAutomationDocumentAttributes(stack, 'Imported', {
        documentName: 'AWS-RunShellScript',
      });
      // containsReservedPrefix is case-insensitive
      expect(doc.documentArn).toEqual(
        expect.stringContaining(':ssm:us-east-1::automation-definition/AWS-RunShellScript'),
      );
      expect(doc.documentArn).not.toContain('123456789012');
    });
  });
});
