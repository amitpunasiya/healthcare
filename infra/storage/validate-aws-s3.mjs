import fs from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';

const POLICY_PATH = path.resolve('d:/Healthcare/infra/storage/aws-s3-mumbai-policy.json');

export function validateAwsS3MumbaiPolicy(policyJson) {
  const issues = [];
  if (policyJson.Region !== 'ap-south-1') issues.push('Region must be ap-south-1');

  for (const bName of ['vitlojas-documents', 'vitlojas-reports']) {
    const b = policyJson?.Buckets?.[bName];
    if (!b) {
      issues.push(`Missing bucket config: ${bName}`);
      continue;
    }
    const pab = b.PublicAccessBlock || {};
    if (!pab.BlockPublicAcls || !pab.IgnorePublicAcls || !pab.BlockPublicPolicy || !pab.RestrictPublicBuckets) {
      issues.push(`Incomplete PublicAccessBlock on ${bName}`);
    }
    if (b.Versioning !== 'Enabled') issues.push(`Versioning not Enabled on ${bName}`);
    if (b.ObjectOwnership !== 'BucketOwnerEnforced') issues.push(`ObjectOwnership must be BucketOwnerEnforced on ${bName}`);
    if (b.DefaultEncryption?.SSEAlgorithm !== 'AES256') issues.push(`SSEAlgorithm must be AES256 on ${bName}`);
    if (Number(b.SignedUrlMaxTtlSeconds || 0) > 900) issues.push(`SignedUrlMaxTtlSeconds > 900 on ${bName}`);
  }

  const tlsDeny = policyJson?.BucketPolicyDenyInsecureTransport?.Statement?.[0];
  if (!tlsDeny || tlsDeny.Effect !== 'Deny' || tlsDeny.Condition?.Bool?.['aws:SecureTransport'] !== 'false') {
    issues.push('Missing DenyInsecureHTTPRequests (aws:SecureTransport=false) statement');
  }

  const iamStatements = policyJson?.ServiceIamLeastPrivilegePolicy?.Statement || [];
  const allResources = iamStatements.flatMap((s) => s.Resource || []);
  const allActions = iamStatements.flatMap((s) => s.Action || []);
  if (allResources.some((r) => r === '*' || !String(r).includes('vitlojas-'))) {
    issues.push('IAM Resource must be scoped strictly to vitlojas-* buckets');
  }
  if (allActions.some((a) => a === 's3:*' || a === '*')) {
    issues.push('IAM Action must not grant wildcard s3:*');
  }

  return {
    valid: issues.length === 0,
    region: policyJson.Region,
    bucketsChecked: ['vitlojas-documents', 'vitlojas-reports'],
    issues,
  };
}

const isDirect =
  typeof process !== 'undefined' &&
  Boolean(process.argv[1]) &&
  import.meta.url === pathToFileURL(process.argv[1]).href;

if (isDirect) {
  const policyJson = JSON.parse(fs.readFileSync(POLICY_PATH, 'utf8'));
  const policyResult = validateAwsS3MumbaiPolicy(policyJson);
  const liveCredsPresent = Boolean(
    process.env.AWS_S3_ACCESS_KEY_ID?.trim() &&
      process.env.AWS_S3_SECRET_ACCESS_KEY?.trim() &&
      (process.env.S3_ENDPOINT || '').includes('amazonaws.com')
  );

  const output = {
    policySpecValid: policyResult.valid,
    policyResult,
    liveAwsCredentialsConfigured: liveCredsPresent,
    status: !policyResult.valid ? 'FAIL' : liveCredsPresent ? 'READY_FOR_LIVE_VERIFY' : 'POLICY_VALID_LIVE_CREDS_BLOCKED',
  };
  console.log(JSON.stringify(output, null, 2));
  process.exit(policyResult.valid ? 0 : 1);
}
