export type CommunityReportCategory =
  | 'DISASTER_CONDITION'
  | 'INFRASTRUCTURE_DAMAGE'
  | 'ROAD_ACCESS'
  | 'EVACUATION_SHELTER'
  | 'COMMUNITY_NEEDS'
  | 'PUBLIC_FACILITY'
  | 'VERIFIED_FIELD_UPDATE';

export type CommunityModerationStatus =
  | 'PENDING'
  | 'UNDER_REVIEW'
  | 'NEEDS_MORE_INFORMATION'
  | 'APPROVED'
  | 'REJECTED'
  | 'FLAGGED'
  | 'ARCHIVED';

export type CommunityVerificationLabel =
  | 'AWAITING_REVIEW'
  | 'UNDER_VERIFICATION'
  | 'CONFIRMED'
  | 'PARTIALLY_CONFIRMED'
  | 'UNCONFIRMED'
  | 'REJECTED';

export type SafetyRiskLevel = 'LOW' | 'MEDIUM' | 'HIGH' | 'CRITICAL';

export type CommunitySafetyCheckName =
  | 'FUNDRAISING_CHECK'
  | 'MISINFORMATION_CHECK'
  | 'SPAM_DUPLICATE_CHECK'
  | 'PRIVACY_CHECK';

export type CommunitySafetyOutcome =
  | 'PASS'
  | 'INSUFFICIENT_EVIDENCE'
  | 'INCONSISTENT_INFO'
  | 'POTENTIALLY_MISLEADING'
  | 'DUPLICATE_REPORT'
  | 'PRIVACY_REDACTION_REQUIRED'
  | 'FUNDRAISING_RESTRICTED'
  | 'CONFIRMED_FALSE';

export type CommunityClaimStatus = 'UNVERIFIED' | 'CONFIRMED' | 'DISPUTED' | 'FALSE';

export type CommunityAppealStatus = 'OPEN' | 'UNDER_REVIEW' | 'ACCEPTED' | 'REJECTED';

export type CommunityAbuseCategory =
  | 'PERSONAL_FUNDRAISING'
  | 'FRAUDULENT_CLAIM'
  | 'DELIBERATE_MISINFORMATION'
  | 'HARASSMENT'
  | 'VICTIM_IDENTITY_EXPOSURE'
  | 'REPEATED_SPAM'
  | 'MALICIOUS_LINK';

export type CommunityAbuseStatus = 'OPEN' | 'UNDER_REVIEW' | 'RESOLVED_VALID' | 'DISMISSED';

export type AccountEnforcementAction =
  | 'WARNING'
  | 'TEMPORARY_SUSPENSION'
  | 'PERMANENT_SUSPENSION'
  | 'REINSTATED';

export interface CommunitySafetyCheckRecord {
  id: string;
  reportId: string;
  checkName: CommunitySafetyCheckName;
  result: CommunitySafetyOutcome;
  riskLevel: SafetyRiskLevel;
  reasonSummary: string;
  evidenceReferences?: string;
  ruleVersion: string;
  createdAt: string;
}

export interface CommunityReportClaimRecord {
  id: string;
  reportId: string;
  claimText: string;
  status: CommunityClaimStatus;
  evidenceReference?: string;
  moderatorId?: string;
  updatedAt: string;
}

export interface CommunityEvidenceRecord {
  id: string;
  reportId: string;
  submitterUserId: string;
  originalFilename: string;
  mimeType: string;
  sizeBytes: number;
  sha256: string;
  storageKey: string;
  hasQrisMarker: boolean;
  isDuplicateImage: boolean;
  privacyRedactionRequired: boolean;
  isPublicApproved: boolean;
  safetySummary: string;
  retentionUntil: string;
  createdAt: string;
}

export interface CommunityModerationEventRecord {
  id: string;
  reportId: string;
  moderatorId: string;
  moderatorRole: 'APPLICANT' | 'MODERATOR' | 'ADMIN';
  action: string;
  previousStatus?: CommunityModerationStatus;
  newStatus?: CommunityModerationStatus;
  reason: string;
  internalNotes?: string;
  externalSourceReferences?: string;
  evidenceReferences?: string;
  createdAt: string;
}

export interface CommunityAbuseReportRecord {
  id: string;
  reportId: string;
  reporterUserId: string;
  category: CommunityAbuseCategory;
  description: string;
  status: CommunityAbuseStatus;
  resolutionNotes?: string;
  resolvedBy?: string;
  resolvedAt?: string;
  createdAt: string;
}

export interface CommunityAppealRecord {
  id: string;
  reportId: string;
  appellantUserId: string;
  reason: string;
  status: CommunityAppealStatus;
  decisionNotes?: string;
  decidedBy?: string;
  decidedAt?: string;
  createdAt: string;
}

export interface CommunityAccountEnforcementRecord {
  id: string;
  targetUserId: string;
  action: AccountEnforcementAction;
  reason: string;
  violationCategory: CommunityAbuseCategory;
  moderatorId: string;
  expiresAt?: string;
  createdAt: string;
}

export interface CommunityReportRecord {
  id: string;
  submitterUserId: string;
  category: CommunityReportCategory;
  title: string;
  description: string;
  provinceCode: string;
  provinceName: string;
  regencyName: string;
  districtName?: string;
  villageName?: string;
  observedAt?: string;
  submittedAt: string;
  publishedAt?: string;
  updatedAt: string;
  optionalReferenceUrl?: string;
  moderationStatus: CommunityModerationStatus;
  verificationLabel: CommunityVerificationLabel;
  overallRiskLevel: SafetyRiskLevel;
  restrictedQueue: boolean;
  privacyRedactionApplied: boolean;
  contentHash: string;
  verificationSummary?: string;
  correctionNotice?: string;
  honestyConfirmed: boolean;
}

export interface PublicCommunityReportDTO {
  id: string;
  sourceKind: 'COMMUNITY_SUBMITTED';
  sourceBadgeLabel: string;
  category: CommunityReportCategory;
  title: string;
  description: string;
  generalLocation: string;
  provinceCode: string;
  provinceName: string;
  observedAt?: string;
  publishedAt: string;
  updatedAt: string;
  verificationLabel: CommunityVerificationLabel;
  hasApprovedEvidence: boolean;
  approvedEvidenceCount: number;
  verificationSummary?: string;
  correctionNotice?: string;
}

export interface PublicCommunityReportDetailDTO extends PublicCommunityReportDTO {
  claims: Array<{
    id: string;
    claimText: string;
    status: CommunityClaimStatus;
    evidenceReference?: string;
    updatedAt: string;
  }>;
  approvedEvidence: Array<{
    id: string;
    originalFilename: string;
    mimeType: string;
    createdAt: string;
  }>;
  optionalReferenceUrl?: string;
  timeline: Array<{
    action: string;
    previousStatus?: CommunityModerationStatus;
    newStatus?: CommunityModerationStatus;
    publicReason: string;
    externalSourceReferences?: string;
    createdAt: string;
  }>;
}

export interface CommunityQualityMetricsDTO {
  totalReports: number;
  approvedReports: number;
  evidenceCoveragePct: number;
  avgModerationResponseMinutes: number | null;
  fundraisingRejectionsOrFlags: number;
  privacyViolationFlags: number;
  duplicateReportRatePct: number;
  postPublicationCorrections: number;
  appealAcceptanceRatePct: number | null;
  repeatViolationUsers: number;
  pendingModerationWorkload: number;
}

export interface CommunityModerationOverviewDTO {
  pendingQueue: CommunityReportRecord[];
  restrictedFundraisingQueue: CommunityReportRecord[];
  underReviewQueue: CommunityReportRecord[];
  needsMoreInfoQueue: CommunityReportRecord[];
  publishedAndCorrectedQueue: CommunityReportRecord[];
  safetyChecksByReport: Record<string, CommunitySafetyCheckRecord[]>;
  claimsByReport: Record<string, CommunityReportClaimRecord[]>;
  evidenceByReport: Record<string, CommunityEvidenceRecord[]>;
  appeals: CommunityAppealRecord[];
  abuseReports: CommunityAbuseReportRecord[];
  enforcements: CommunityAccountEnforcementRecord[];
  auditTrail: CommunityModerationEventRecord[];
  metrics: CommunityQualityMetricsDTO;
}
