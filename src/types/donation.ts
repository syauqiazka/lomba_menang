export type UserRole = 'APPLICANT' | 'MODERATOR' | 'ADMIN';

export type ApplicantType = 'OFFICIAL_ORGANIZATION' | 'COMMUNITY_GROUP' | 'INDIVIDUAL';

export type PlatformLegalReviewStatus = 'PENDING' | 'IN_REVIEW' | 'CLEARED' | 'BLOCKED';

export type PlatformApprovalStatus =
  | 'PENDING_REVIEW'
  | 'APPROVED'
  | 'SUSPENDED'
  | 'REJECTED'
  | 'EXPIRED';

export type PlatformApiAvailability =
  | 'NONE'
  | 'PRIVATE_B2B_ONLY'
  | 'DOCUMENTED_SANDBOX'
  | 'DOCUMENTED_PUBLIC';

export type ApiAuthorizationStatus =
  | 'NOT_AUTHORIZED'
  | 'SANDBOX_AUTHORIZED'
  | 'PRODUCTION_AUTHORIZED'
  | 'REVOKED';

export type CampaignApplicationStatus =
  | 'DRAFT'
  | 'SUBMITTED'
  | 'IDENTITY_REVIEW'
  | 'BENEFICIARY_REVIEW'
  | 'LEGAL_REVIEW'
  | 'PLATFORM_REVIEW'
  | 'NEEDS_MORE_INFORMATION'
  | 'APPROVED'
  | 'REJECTED'
  | 'SUSPENDED'
  | 'EXPIRED';

export type CampaignIntegrationMethod = 'EXTERNAL_LINK' | 'AUTHORIZED_API';

export type CampaignPublicStatus =
  | 'ACTIVE'
  | 'PAUSED'
  | 'SUSPENDED'
  | 'EXPIRED'
  | 'ARCHIVED';

export type VerificationCategory =
  | 'APPLICANT_IDENTITY'
  | 'ORGANIZATION_LEGITIMACY'
  | 'APPLICANT_AUTHORIZATION'
  | 'BENEFICIARY_RELATIONSHIP'
  | 'BENEFICIARY_CONSENT'
  | 'CAMPAIGN_PURPOSE'
  | 'NEED_EVIDENCE'
  | 'GEO_DISASTER_RELEVANCE'
  | 'LEGAL_ELIGIBILITY'
  | 'EXTERNAL_PLATFORM'
  | 'DESTINATION_URL_SAFETY'
  | 'STATUS_AND_EXPIRY'
  | 'FRAUD_IMPERSONATION'
  | 'PRIVACY_EXPLOITATION';

export type VerificationDecision = 'PENDING' | 'PASSED' | 'NEEDS_INFO' | 'FAILED';

export type ComplaintCategory =
  | 'SUSPECTED_FRAUD'
  | 'IMPERSONATION'
  | 'MISLEADING_CLAIMS'
  | 'UNAUTHORIZED_FUNDRAISING'
  | 'INCORRECT_DESTINATION'
  | 'PRIVACY_VIOLATION';

export type ComplaintStatus = 'OPEN' | 'UNDER_REVIEW' | 'RESOLVED_VALID' | 'DISMISSED';

export interface ExternalFundraisingPlatformRecord {
  id: string;
  name: string;
  officialDomain: string;
  officialWebsite: string;
  legalOperator: string;
  legalReviewStatus: PlatformLegalReviewStatus;
  verificationStatus: PlatformApprovalStatus;
  termsUrl?: string;
  privacyPolicyUrl?: string;
  verificationProcedures?: string;
  paymentResponsibility: string;
  refundComplaintUrl?: string;
  fraudReportUrl?: string;
  apiAvailability: PlatformApiAvailability;
  apiDocsUrl?: string;
  apiAuthorizationStatus: ApiAuthorizationStatus;
  partnershipStatus: string;
  reviewedAt?: string;
  reviewedBy?: string;
  createdAt: string;
  updatedAt: string;
}

export interface PublicPlatformDTO {
  id: string;
  name: string;
  officialDomain: string;
  officialWebsite: string;
  legalOperator: string;
  legalReviewStatus: PlatformLegalReviewStatus;
  verificationStatus: PlatformApprovalStatus;
  termsUrl?: string;
  privacyPolicyUrl?: string;
  verificationProcedures?: string;
  paymentResponsibility: string;
  refundComplaintUrl?: string;
  fraudReportUrl?: string;
  apiAvailability: PlatformApiAvailability;
  apiDocsUrl?: string;
  apiAuthorizationStatus: ApiAuthorizationStatus;
  partnershipStatus: string;
  reviewedAt?: string;
}

export interface FundraisingCampaignApplicationRecord {
  id: string;
  applicantUserId: string;
  applicantType: ApplicantType;
  organizationId?: string;
  organizationLegalName?: string;
  organizationRegNumber?: string;
  groupName?: string;
  authorizedRepresentative: string;
  title: string;
  description: string;
  purpose: string;
  disasterContext: string;
  beneficiaryDescription: string;
  relationshipToBeneficiaries: string;
  provinceCode?: string;
  regencyCode?: string;
  externalPlatformId: string;
  externalCampaignUrl: string;
  campaignExpiresAt: string;
  accountabilityPlan: string;
  legalBasisNotes?: string;
  applicationStatus: CampaignApplicationStatus;
  submittedAt: string;
  reviewedAt?: string;
  createdAt: string;
  updatedAt: string;
}

export interface SyncedFinancialsDTO {
  collectedAmountIdr?: number;
  targetAmountIdr?: number;
  donorCount?: number;
  currency: 'IDR';
  sourceName: string;
  syncedAt: string;
  isStale: boolean;
}

export interface FundraisingCampaignRecord {
  id: string;
  applicationId: string;
  title: string;
  publicDescription: string;
  purpose: string;
  organizerDisplayName: string;
  applicantType: ApplicantType;
  disasterContext: string;
  provinceCode?: string;
  regencyCode?: string;
  externalPlatformId: string;
  externalCampaignId?: string;
  externalCampaignUrl: string;
  integrationMethod: CampaignIntegrationMethod;
  publicStatus: CampaignPublicStatus;
  verificationSummary: string;
  verificationLabels: string[];
  syncedFinancials?: SyncedFinancialsDTO | null;
  verifiedAt: string;
  lastCheckedAt: string;
  lastSyncedAt?: string;
  expiresAt: string;
  createdAt: string;
  updatedAt: string;
}

export interface PublicCampaignDTO {
  id: string;
  title: string;
  publicDescription: string;
  purpose: string;
  organizerDisplayName: string;
  applicantType: ApplicantType;
  disasterContext: string;
  provinceCode?: string;
  regencyCode?: string;
  externalPlatformId: string;
  externalPlatformName: string;
  externalPlatformDomain: string;
  externalCampaignUrl: string;
  integrationMethod: CampaignIntegrationMethod;
  publicStatus: CampaignPublicStatus;
  verificationSummary: string;
  verificationLabels: string[];
  syncedFinancials?: SyncedFinancialsDTO | null;
  verifiedAt: string;
  lastCheckedAt: string;
  lastSyncedAt?: string;
  expiresAt: string;
  actionEnabled: boolean;
}

export interface CampaignVerificationRecord {
  id: string;
  applicationId: string;
  campaignId?: string;
  reviewerId: string;
  verificationCategory: VerificationCategory;
  decision: VerificationDecision;
  evidenceReferences?: string;
  internalNotes?: string;
  createdAt: string;
}

export interface CampaignAuditEventRecord {
  id: string;
  campaignId?: string;
  applicationId?: string;
  platformId?: string;
  actorId: string;
  actorRole: UserRole;
  action: string;
  previousValue?: string;
  newValue?: string;
  reason: string;
  createdAt: string;
}

export interface FundraisingPlatformSyncLogRecord {
  id: string;
  platformId: string;
  campaignId: string;
  syncStatus: 'SUCCESS' | 'FAILED' | 'SUSPENDED_UPSTREAM' | 'STALE' | 'FALLBACK_EXTERNAL_LINK';
  syncTimestamp: string;
  errorCode?: string;
  errorSummary?: string;
}

export interface CampaignComplaintRecord {
  id: string;
  campaignId: string;
  reporterType: string;
  category: ComplaintCategory;
  description: string;
  status: ComplaintStatus;
  resolutionNotes?: string;
  resolvedBy?: string;
  resolvedAt?: string;
  createdAt: string;
}

export interface PrivateEvidenceRecord {
  id: string;
  applicationId: string;
  applicantUserId: string;
  documentType: 'IDENTITY_DOC' | 'BENEFICIARY_AUTHORIZATION' | 'LEGAL_REGISTRATION' | 'NEED_PROOF';
  originalFilename: string;
  mimeType: string;
  sizeBytes: number;
  sha256: string;
  storageKey: string;
  retentionUntil: string;
  createdAt: string;
}

export interface ModerationQueueOverviewDTO {
  officialOrganizationApplications: FundraisingCampaignApplicationRecord[];
  communityGroupApplications: FundraisingCampaignApplicationRecord[];
  individualApplications: FundraisingCampaignApplicationRecord[];
  externalPlatforms: ExternalFundraisingPlatformRecord[];
  campaignVerifications: Array<{
    application: FundraisingCampaignApplicationRecord;
    checks: CampaignVerificationRecord[];
    requiredCategories: VerificationCategory[];
    evidence: PrivateEvidenceRecord[];
  }>;
  complaints: CampaignComplaintRecord[];
  suspendedAndExpiredCampaigns: FundraisingCampaignRecord[];
  activeCampaigns: FundraisingCampaignRecord[];
  apiSyncFailures: FundraisingPlatformSyncLogRecord[];
  auditTrail: CampaignAuditEventRecord[];
}
