import { authHeaders, getAccessToken, optionalAuthHeaders } from "./auth";
import { del, get, handleAPIError, isAbortError, patch, post, put } from "./request";

import type { APIResult } from "./request";

export const NOT_PROVIDED = "Not provided";

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null;
}

function toOptionalString(value: unknown): string | null {
  if (typeof value !== "string") return null;
  const trimmed = value.trim();
  return trimmed.length > 0 ? trimmed : null;
}

function toFallbackString(value: unknown): string {
  return toOptionalString(value) ?? NOT_PROVIDED;
}

function toTagFocus(tags: OrganizationTag[]): string {
  return tags.length > 0 ? tags.map((tag) => tag.name).join(" | ") : NOT_PROVIDED;
}

function toStringArray(value: unknown): string[] {
  if (!Array.isArray(value)) return [];
  return value
    .map((item) => toOptionalString(item))
    .filter((item): item is string => item !== null);
}

function parseOrganizationsPayload(payload: unknown): unknown[] {
  if (Array.isArray(payload)) return payload;

  if (isRecord(payload)) {
    const candidates = [payload.organizations, payload.data, payload.items];
    for (const candidate of candidates) {
      if (Array.isArray(candidate)) {
        return candidate;
      }
    }
  }

  throw new Error("[/api/organizations] Unexpected response shape.");
}

function parseRelationshipsPayload(payload: unknown): unknown[] {
  if (Array.isArray(payload)) return payload;

  if (isRecord(payload) && Array.isArray(payload.relationships)) {
    return payload.relationships;
  }

  throw new Error("[/api/organizations/relationships] Unexpected response shape.");
}

function parseOrganizationPayload(payload: unknown): unknown {
  if (isRecord(payload)) {
    if (isRecord(payload.organization)) return payload.organization;
    if (isRecord(payload.data)) return payload.data;
    return payload;
  }

  throw new Error("[/api/organizations/:id] Unexpected response shape.");
}

function getRequiredString(value: unknown, route: string, field: string): string {
  const stringValue = toOptionalString(value);
  if (!stringValue) {
    throw new Error(`[${route}] Missing required field "${field}" in response.`);
  }
  return stringValue;
}

export type OrganizationTag = {
  id: string;
  name: string;
  color: string;
};

const DEFAULT_TAG_COLOR = "#D9D9D9";
const HEX_COLOR_PATTERN = /^#?(?:[0-9a-f]{3}|[0-9a-f]{6})$/i;

function parseTagColor(value: unknown): string {
  if (typeof value !== "string") return DEFAULT_TAG_COLOR;
  const trimmed = value.trim();
  if (!HEX_COLOR_PATTERN.test(trimmed)) return DEFAULT_TAG_COLOR;
  return trimmed.startsWith("#") ? trimmed : `#${trimmed}`;
}

export type OrganizationListItem = {
  id: string;
  name: string;
  focus: string;
  images: string[];
  year: string;
  updatedAt: string;
  size: string;
  budget: string;
  location: string;
  tags: OrganizationTag[];
};

export type OrganizationRelationshipTier = "PRIMARY" | "SECONDARY" | "TERTIARY";

export type OrganizationRelationship = {
  id: string;
  npo1Id: string;
  npo2Id: string;
  relationshipTier: OrganizationRelationshipTier;
  relationshipType: string | null;
};

export type CreateRelationshipInput = {
  npo2Id: string;
  relationshipTier: OrganizationRelationshipTier;
  relationshipType?: string;
};

export type OrganizationDetail = {
  id: string;
  name: string;
  focus: string;
  year: string;
  size: string;
  budget: string;
  location: string;
  description: string;
  images: string[];
  mission: string;
  tags: OrganizationTag[];
  /** Stored values without display fallbacks, for pre-filling edit forms. */
  fields: OrganizationEditableFields;
};

export type OrganizationEditableFields = {
  website: string | null;
  sizeCategory: string | null;
  location: string | null;
  budget: string | null;
  description: string | null;
  mission: string | null;
};

export type CreateOrganizationValues = {
  name: string;
  projectId: string;
  website?: string | null;
  sizeCategory?: string | null;
  location?: string | null;
  budget?: string | null;
  description?: string | null;
  mission?: string | null;
  tags?: string[];
  tagNames?: string[];
};

function parseOrganizationTag(value: unknown): OrganizationTag | null {
  if (!isRecord(value)) return null;
  const id = toOptionalString(value.id);
  const name = toOptionalString(value.name);
  if (!id || !name) return null;
  return { id, name, color: parseTagColor(value.color) };
}

function parseOrganizationTagList(value: unknown): OrganizationTag[] {
  if (!Array.isArray(value)) return [];
  const tags: OrganizationTag[] = [];
  for (const entry of value) {
    const tag = parseOrganizationTag(entry);
    if (tag) tags.push(tag);
  }
  return tags;
}

function parseOrganizationListItem(value: unknown): OrganizationListItem {
  if (!isRecord(value)) {
    throw new Error("[/api/organizations] Expected each organization item to be an object.");
  }

  const tags = parseOrganizationTagList(value.tags);
  const focus = toFallbackString(value.focus);

  return {
    id: getRequiredString(value.id, "/api/organizations", "id"),
    name: getRequiredString(value.name, "/api/organizations", "name"),
    focus: focus === NOT_PROVIDED ? toTagFocus(tags) : focus,
    images: toStringArray(value.images),
    year: toFallbackString(value.year),
    updatedAt: toFallbackString(value.updatedAt),
    size: toFallbackString(value.size ?? value.sizeCategory),
    budget: toFallbackString(value.budget),
    location: toFallbackString(value.location),
    tags,
  };
}

function parseOrganizationDetail(value: unknown): OrganizationDetail {
  if (!isRecord(value)) {
    throw new Error("[/api/organizations/:id] Expected organization detail to be an object.");
  }

  const tags = parseOrganizationTagList(value.tags);
  const focus = toFallbackString(value.focus);

  return {
    id: getRequiredString(value.id, "/api/organizations/:id", "id"),
    name: getRequiredString(value.name, "/api/organizations/:id", "name"),
    focus: focus === NOT_PROVIDED ? toTagFocus(tags) : focus,
    year: toFallbackString(value.year),
    size: toFallbackString(value.size ?? value.sizeCategory),
    budget: toFallbackString(value.budget),
    location: toFallbackString(value.location),
    description: toFallbackString(value.description),
    images: toStringArray(value.images),
    mission: toFallbackString(value.mission),
    tags,
    fields: {
      website: toOptionalString(value.website),
      sizeCategory: toOptionalString(value.sizeCategory),
      location: toOptionalString(value.location),
      budget: toOptionalString(value.budget),
      description: toOptionalString(value.description),
      mission: toOptionalString(value.mission),
    },
  };
}

export type ImageUploadUrlResult = {
  uploadUrl: string;
  path: string;
  publicUrl: string;
};

function parseImageUploadUrlResult(payload: unknown): ImageUploadUrlResult {
  if (!isRecord(payload)) {
    throw new Error("[/api/organizations/:id/images/upload-url] Unexpected response shape.");
  }
  const uploadUrl = toOptionalString(payload.uploadUrl);
  const path = toOptionalString(payload.path);
  const publicUrl = toOptionalString(payload.publicUrl);
  if (!uploadUrl || !path || !publicUrl) {
    throw new Error("[/api/organizations/:id/images/upload-url] Missing fields in response.");
  }
  return { uploadUrl, path, publicUrl };
}

export async function getImageUploadUrl(
  organizationId: string,
  filename: string,
  signal?: AbortSignal,
): Promise<APIResult<ImageUploadUrlResult>> {
  try {
    const token = await getAccessToken();
    const response = await post(
      `/api/organizations/${encodeURIComponent(organizationId)}/images/upload-url`,
      { filename },
      authHeaders(token),
      signal,
    );
    const payload: unknown = await response.json();
    return { success: true, data: parseImageUploadUrlResult(payload) };
  } catch (error) {
    if (isAbortError(error)) throw error;
    return handleAPIError(error);
  }
}

export async function uploadImageToStorage(
  uploadUrl: string,
  file: File,
  signal?: AbortSignal,
): Promise<void> {
  const response = await fetch(uploadUrl, {
    method: "PUT",
    headers: { "Content-Type": file.type },
    body: file,
    signal,
  });
  if (!response.ok) {
    throw new Error(`Image upload failed: ${response.status.toString()} ${response.statusText}`);
  }
}

export async function recordOrganizationImages(
  organizationId: string,
  urls: string[],
  signal?: AbortSignal,
): Promise<APIResult<OrganizationDetail>> {
  try {
    const token = await getAccessToken();
    const response = await patch(
      `/api/organizations/${encodeURIComponent(organizationId)}/images`,
      { urls },
      authHeaders(token),
      signal,
    );
    const payload: unknown = await response.json();
    const organization = parseOrganizationPayload(payload);
    return { success: true, data: parseOrganizationDetail(organization) };
  } catch (error) {
    if (isAbortError(error)) throw error;
    return handleAPIError(error);
  }
}

export async function getOrganizations(
  signal?: AbortSignal,
): Promise<APIResult<OrganizationListItem[]>> {
  try {
    const response = await get("/api/organizations", await optionalAuthHeaders(), signal);
    const payload: unknown = await response.json();
    const organizations = parseOrganizationsPayload(payload);
    return { success: true, data: organizations.map(parseOrganizationListItem) };
  } catch (error) {
    if (isAbortError(error)) {
      throw error;
    }
    return handleAPIError(error);
  }
}

function parseRelationshipTier(value: unknown): OrganizationRelationshipTier | null {
  if (value === "PRIMARY" || value === "SECONDARY" || value === "TERTIARY") {
    return value;
  }
  return null;
}

function parseOrganizationRelationship(value: unknown): OrganizationRelationship | null {
  if (!isRecord(value)) return null;

  const id = toOptionalString(value.id);
  const npo1Id = toOptionalString(value.npo1Id);
  const npo2Id = toOptionalString(value.npo2Id);
  const tier = parseRelationshipTier(value.relationshipTier);

  if (!id || !npo1Id || !npo2Id || !tier) return null;

  return {
    id,
    npo1Id,
    npo2Id,
    relationshipTier: tier,
    relationshipType: toOptionalString(value.relationshipType),
  };
}

export async function getOrganizationRelationships(
  signal?: AbortSignal,
): Promise<APIResult<OrganizationRelationship[]>> {
  try {
    const response = await get("/api/organizations/relationships", {}, signal);
    const payload: unknown = await response.json();
    const raw = parseRelationshipsPayload(payload);
    const relationships: OrganizationRelationship[] = [];
    for (const entry of raw) {
      const relationship = parseOrganizationRelationship(entry);
      if (relationship) relationships.push(relationship);
    }
    return { success: true, data: relationships };
  } catch (error) {
    if (isAbortError(error)) {
      throw error;
    }
    return handleAPIError(error);
  }
}

export async function getOrganizationById(
  id: string,
  signal?: AbortSignal,
): Promise<APIResult<OrganizationDetail>> {
  try {
    const response = await get(
      `/api/organizations/${encodeURIComponent(id)}`,
      await optionalAuthHeaders(),
      signal,
    );
    const payload: unknown = await response.json();
    const organization = parseOrganizationPayload(payload);
    return { success: true, data: parseOrganizationDetail(organization) };
  } catch (error) {
    if (isAbortError(error)) {
      throw error;
    }
    return handleAPIError(error);
  }
}

export async function createOrganization(
  input: CreateOrganizationValues,
  signal?: AbortSignal,
): Promise<APIResult<OrganizationDetail>> {
  try {
    const token = await getAccessToken();
    const response = await post(
      "/api/organizations",
      {
        name: input.name,
        projectId: input.projectId,
        ...(input.website !== undefined ? { website: input.website } : {}),
        sizeCategory: input.sizeCategory,
        location: input.location,
        budget: input.budget,
        description: input.description,
        mission: input.mission,
        tags: input.tags ?? [],
        tagNames: input.tagNames ?? [],
      },
      authHeaders(token),
      signal,
    );
    const payload: unknown = await response.json();
    const organization = parseOrganizationPayload(payload);
    return { success: true, data: parseOrganizationDetail(organization) };
  } catch (error) {
    if (isAbortError(error)) {
      throw error;
    }
    return handleAPIError(error);
  }
}

/**
 * Replaces every relationship involving `organizationId` (in either direction) with
 * `relationships`. Idempotent, so it is safe to retry after a partial failure.
 */
export async function replaceOrganizationRelationships(
  organizationId: string,
  relationships: CreateRelationshipInput[],
  signal?: AbortSignal,
): Promise<APIResult<OrganizationRelationship[]>> {
  try {
    const token = await getAccessToken();
    const response = await put(
      `/api/organizations/${encodeURIComponent(organizationId)}/relationships`,
      {
        relationships: relationships.map((relationship) => ({
          npo2Id: relationship.npo2Id,
          relationshipTier: relationship.relationshipTier,
          ...(relationship.relationshipType !== undefined
            ? { relationshipType: relationship.relationshipType }
            : {}),
        })),
      },
      authHeaders(token),
      signal,
    );
    const payload: unknown = await response.json();
    const saved: OrganizationRelationship[] = [];
    for (const entry of parseRelationshipsPayload(payload)) {
      const relationship = parseOrganizationRelationship(entry);
      if (relationship) saved.push(relationship);
    }
    return { success: true, data: saved };
  } catch (error) {
    if (isAbortError(error)) {
      throw error;
    }
    return handleAPIError(error);
  }
}

/** Only the fields that are present are changed; omit `tags` to leave tags untouched. */
export type UpdateOrganizationValues = {
  name?: string;
  website?: string | null;
  sizeCategory?: string | null;
  location?: string | null;
  budget?: string | null;
  description?: string | null;
  mission?: string | null;
  tags?: string[];
  /** Existing image URLs to keep, in order. New images go through `uploadOrganizationImages`. */
  images?: string[];
};

export async function deleteOrganization(
  id: string,
  signal?: AbortSignal,
): Promise<APIResult<void>> {
  try {
    const token = await getAccessToken();
    await del(
      `/api/organizations/${encodeURIComponent(id)}`,
      authHeaders(token),
      undefined,
      signal,
    );
    return { success: true, data: undefined };
  } catch (error) {
    if (isAbortError(error)) {
      throw error;
    }
    return handleAPIError(error);
  }
}

export async function updateOrganization(
  id: string,
  input: UpdateOrganizationValues,
  signal?: AbortSignal,
): Promise<APIResult<OrganizationDetail>> {
  try {
    const token = await getAccessToken();
    // Strip undefined keys so the backend only touches fields the caller set.
    const body = Object.fromEntries(
      Object.entries(input).filter(([, value]) => value !== undefined),
    );
    const response = await patch(
      `/api/organizations/${encodeURIComponent(id)}`,
      body,
      authHeaders(token),
      signal,
    );
    const payload: unknown = await response.json();
    const organization = parseOrganizationPayload(payload);
    return { success: true, data: parseOrganizationDetail(organization) };
  } catch (error) {
    if (isAbortError(error)) {
      throw error;
    }
    return handleAPIError(error);
  }
}

export type ImageUploadOutcome = {
  /** Files that were uploaded and recorded on the organization, with their public URLs. */
  uploaded: Array<{ file: File; url: string }>;
  failed: File[];
};

/**
 * Uploads each file to storage and records the successful ones on the organization.
 * Never throws for individual file failures; callers decide how to report `failed`.
 */
export async function uploadOrganizationImages(
  organizationId: string,
  files: File[],
  signal?: AbortSignal,
): Promise<ImageUploadOutcome> {
  if (files.length === 0) return { uploaded: [], failed: [] };

  const results = await Promise.allSettled(
    files.map(async (file) => {
      const target = await getImageUploadUrl(organizationId, file.name, signal);
      if (!target.success) throw new Error(target.error);
      await uploadImageToStorage(target.data.uploadUrl, file, signal);
      return { file, url: target.data.publicUrl };
    }),
  );

  const stored: Array<{ file: File; url: string }> = [];
  const failed: File[] = [];
  results.forEach((result, index) => {
    if (result.status === "fulfilled") stored.push(result.value);
    else failed.push(files[index]);
  });

  if (stored.length === 0) return { uploaded: [], failed };

  const recorded = await recordOrganizationImages(
    organizationId,
    stored.map((item) => item.url),
    signal,
  );
  if (!recorded.success) {
    return { uploaded: [], failed: files };
  }
  return { uploaded: stored, failed };
}
