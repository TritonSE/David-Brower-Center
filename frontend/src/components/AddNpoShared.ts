import type {
  OrganizationDetail,
  OrganizationListItem,
  OrganizationRelationship,
  OrganizationRelationshipTier,
} from "@/api/organization";

export type AddNpoStep = "profile" | "relationships" | "review";

export type SelectedFocusArea = {
  id: string;
  name: string;
};

export type NpoProfileValues = {
  title: string;
  website: string;
  description: string;
  mission: string;
  /** Already-uploaded image URLs (edit mode). Removing one here deletes it on publish. */
  existingImages: string[];
  /** New files to upload on publish. */
  mediaFiles: File[];
  location: string;
  npoSize: string;
  budgetSize: string;
  focusAreaQuery: string;
  focusAreas: SelectedFocusArea[];
};

/** Smallest to largest; filters, sorting, and the Add NPO dropdown all follow this order. */
export const NPO_SIZE_OPTIONS = ["Grassroots", "Small", "Medium", "Large"] as const;

/** Position in NPO_SIZE_OPTIONS; unknown values (including "Not provided") rank after all sizes. */
export function sizeRank(size: string): number {
  const index = (NPO_SIZE_OPTIONS as readonly string[]).indexOf(size);
  return index === -1 ? NPO_SIZE_OPTIONS.length : index;
}

export const BUDGET_OPTIONS = [
  "Under $100K",
  "$100K–$500K",
  "$500K–$1M",
  "$1M–$5M",
  "$5M+",
] as const;

export type DraftRelationship = {
  id: string;
  partnerOrgId: string;
  partnerName: string;
  partnerCategory: string;
  tier: OrganizationRelationshipTier;
};

export type AddNpoState = {
  profile: NpoProfileValues;
  relationships: DraftRelationship[];
};

export const TIER_OPTIONS: Array<{
  tier: OrganizationRelationshipTier;
  label: string;
  example: string;
}> = [
  { tier: "PRIMARY", label: "Primary", example: "eg. Direct Partnership" },
  { tier: "SECONDARY", label: "Secondary", example: "eg. Shared Parent Company" },
  { tier: "TERTIARY", label: "Tertiary", example: "eg. Similar Focus Area" },
];

export function getOrgInitials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return "??";
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0] ?? ""}${parts[1][0] ?? ""}`.toUpperCase();
}

export function tierLabel(tier: OrganizationRelationshipTier): string {
  return TIER_OPTIONS.find((option) => option.tier === tier)?.label ?? tier;
}

export function tierBadgeClassName(
  _tier: OrganizationRelationshipTier,
  styles: Record<string, string>,
): string {
  return styles.tierBadge ?? "";
}

export function createEmptyProfile(): NpoProfileValues {
  return {
    title: "",
    website: "",
    description: "",
    mission: "",
    existingImages: [],
    mediaFiles: [],
    location: "",
    npoSize: "",
    budgetSize: "",
    focusAreaQuery: "",
    focusAreas: [],
  };
}

export function generateProjectId(name: string): string {
  const slug = name
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
  const suffix = crypto.randomUUID().slice(0, 8);
  return slug.length > 0 ? `${slug}-${suffix}` : `npo-${suffix}`;
}

export function createEmptyState(): AddNpoState {
  return { profile: createEmptyProfile(), relationships: [] };
}

/**
 * Builds the wizard state for editing an existing organization. Relationships are
 * undirected in the UI, so ones created from either side are included.
 */
export function createEditState(
  detail: OrganizationDetail,
  allRelationships: OrganizationRelationship[],
  organizations: OrganizationListItem[],
): AddNpoState {
  const orgsById = new Map(organizations.map((org) => [org.id, org]));
  const seen = new Set<string>();
  const relationships: DraftRelationship[] = [];

  for (const relationship of allRelationships) {
    const partnerId =
      relationship.npo1Id === detail.id
        ? relationship.npo2Id
        : relationship.npo2Id === detail.id
          ? relationship.npo1Id
          : null;
    const partner = partnerId ? orgsById.get(partnerId) : undefined;
    if (!partner) continue;

    const key = `${partner.id}:${relationship.relationshipTier}`;
    if (seen.has(key)) continue;
    seen.add(key);

    relationships.push({
      id: relationship.id,
      partnerOrgId: partner.id,
      partnerName: partner.name,
      partnerCategory: partner.tags[0]?.name ?? partner.focus,
      tier: relationship.relationshipTier,
    });
  }

  const { fields } = detail;
  return {
    profile: {
      ...createEmptyProfile(),
      title: detail.name,
      website: fields.website ?? "",
      description: fields.description ?? "",
      mission: fields.mission ?? "",
      existingImages: detail.images,
      location: fields.location ?? "",
      npoSize: fields.sizeCategory ?? "",
      budgetSize: fields.budget ?? "",
      focusAreas: detail.tags.map((tag) => ({ id: tag.id, name: tag.name })),
    },
    relationships,
  };
}

function sameItems(a: string[], b: string[]): boolean {
  return a.length === b.length && a.every((item, index) => item === b[index]);
}

export function focusAreasChanged(initial: NpoProfileValues, current: NpoProfileValues): boolean {
  const ids = (profile: NpoProfileValues) => profile.focusAreas.map((area) => area.id).sort();
  return !sameItems(ids(initial), ids(current));
}

export function existingImagesChanged(
  initial: NpoProfileValues,
  current: NpoProfileValues,
): boolean {
  return !sameItems(initial.existingImages, current.existingImages);
}

/** Includes a stored value as an option even when it is not one of the presets. */
export function withCurrentOption(options: readonly string[], current: string): string[] {
  return current && !options.includes(current) ? [current, ...options] : [...options];
}
