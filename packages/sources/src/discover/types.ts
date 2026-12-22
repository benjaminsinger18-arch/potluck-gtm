import type { Category, FieldValue } from "@potluck/core";
import type { SourceContext } from "../types";

/** A business Find came across. */
export interface Target {
  id: string;
  name: string;
  phone?: string;
  website?: string;
  address?: string;
  city?: string;
  state?: string;
  zip?: string;
  lat?: number;
  lon?: number;
  miles?: number;
  /** Chain name, from OpenStreetMap. */
  brand?: string;
  /** Found by reading the website. */
  extra?: { fields: Record<string, FieldValue>; lists: Record<string, string[]> };
  /** Ids of the sources that list it. */
  sources: string[];
}

export interface Place {
  label: string;
  lat: number;
  lon: number;
  city?: string;
  county?: string;
  /** Two-letter code inside the US, name elsewhere. */
  state?: string;
  country: string;
  /** Whole states and countries are too big to search around one point. */
  big: boolean;
}

export interface FindQuery { category: Category; place: Place; miles: number }

export interface Discoverer {
  id: string;
  label: string;
  hosts: string[];
  /** False: no CORS, runs through the local helper. */
  browser: boolean;
  supports(c: Category): boolean;
  find(q: FindQuery, ctx: SourceContext): Promise<Target[]>;
}

export type FindState = "wait" | "ok" | "busy" | "helper";
export interface FindStatus { id: string; label: string; state: FindState; count: number }
