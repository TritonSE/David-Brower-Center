"use client";

import { useMemo, useState } from "react";

import styles from "./AddNpoPopup.module.css";

import { NOT_PROVIDED } from "@/api/organization";
import { useOrganizations } from "@/contexts/OrganizationsContext";

type LocationInputProps = {
  id: string;
  value: string;
  onChange: (value: string) => void;
};

/** Comparison key that ignores capitalization and extra spaces, matching the backend. */
function toLocationKey(location: string): string {
  return location.trim().replace(/\s+/g, " ").toLowerCase();
}

/** Free-text location field that suggests the locations already used by organizations. */
export default function LocationInput({ id, value, onChange }: LocationInputProps) {
  const { organizations } = useOrganizations();
  const [isOpen, setIsOpen] = useState(false);

  const knownLocations = useMemo(
    () =>
      [...new Set(organizations.map((org) => org.location.trim()))]
        .filter((location) => location && location !== NOT_PROVIDED)
        .sort((a, b) => a.localeCompare(b)),
    [organizations],
  );

  const query = toLocationKey(value);
  const isKnown = knownLocations.some((location) => toLocationKey(location) === query);
  // Once the field holds a known location, list everything so it is easy to switch.
  const suggestions = isKnown
    ? knownLocations
    : knownLocations.filter((location) => toLocationKey(location).includes(query));
  const canAdd = query.length > 0 && !isKnown;

  const select = (location: string) => {
    onChange(location);
    setIsOpen(false);
  };

  return (
    <div
      className={styles.focusAreaWrapper}
      onBlur={(event) => {
        if (!event.currentTarget.contains(event.relatedTarget)) setIsOpen(false);
      }}
    >
      <input
        id={id}
        className={styles.input}
        placeholder="City, State"
        autoComplete="off"
        value={value}
        onChange={(event) => {
          onChange(event.target.value);
          setIsOpen(true);
        }}
        onFocus={() => setIsOpen(true)}
        onClick={() => setIsOpen(true)}
      />
      {isOpen && (suggestions.length > 0 || canAdd) ? (
        // Keeps focus on the input so the list is not closed before a click registers.
        <div className={styles.focusAreaDropdown} onMouseDown={(event) => event.preventDefault()}>
          {suggestions.map((location) => (
            <button
              key={location}
              type="button"
              className={styles.focusAreaOption}
              onClick={() => select(location)}
            >
              {location}
            </button>
          ))}
          {canAdd ? (
            <button
              type="button"
              className={styles.focusAreaOption}
              onClick={() => select(value.trim())}
            >
              Add &ldquo;{value.trim()}&rdquo;
            </button>
          ) : null}
        </div>
      ) : null}
    </div>
  );
}
