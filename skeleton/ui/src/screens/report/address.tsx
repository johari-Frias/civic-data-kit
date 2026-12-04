"use client";
/**
 * The `address` part (kit-ui design.md "Parts"): the address card with the place's address, or trade name and address
 * for a business, its locality and the freshness line (requirements 7.6, 9.2, 16.2, 17.2). A report without a place
 * has no address card (S8).
 */
import type { ReactNode } from "react";
import { AddressCard } from "../../components/address-card";
import type { ReportView } from "../logic/report-view";

export function AddressPart({ view }: { view: ReportView }): ReactNode {
  if (view.place === undefined || view.freshness === undefined) return null;
  return <AddressCard place={view.place} openCount={view.counts?.open ?? 0} freshness={view.freshness} />;
}

/** True when the `address` part draws its card, so the address is the page's one top-level heading. */
export function showsAddressCard(view: ReportView): boolean {
  return view.place !== undefined && view.freshness !== undefined;
}
