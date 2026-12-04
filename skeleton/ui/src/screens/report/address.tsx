"use client";
/**
 * The `address` part (kit-ui design.md "Parts"): the address card with the place's address, or trade name and address
 * for a business, its locality and the freshness line (requirements 7.6, 9.2, 16.2, 17.2), then the report actions
 * of S2 (save, requirement 12.1). A report without a place has no address card (S8).
 */
import type { App } from "@civic-data-kit/core";
import type { ReactNode } from "react";
import { AddressCard } from "../../components/address-card";
import type { ReportTarget } from "../address";
import type { ReportView } from "../logic/report-view";
import { ReportActions } from "./actions";

export interface AddressPartProps {
  view: ReportView;
  /** Given with the report's address and app, the actions row of S2 follows the card. */
  actions?: { app: App; target: ReportTarget; extra?: ReactNode };
}

export function AddressPart({ view, actions }: AddressPartProps): ReactNode {
  if (view.place === undefined || view.freshness === undefined) return null;
  return (
    <>
      <AddressCard place={view.place} openCount={view.counts?.open ?? 0} freshness={view.freshness} />
      {actions !== undefined && (
        <ReportActions app={actions.app} target={actions.target} place={view.place}>
          {actions.extra}
        </ReportActions>
      )}
    </>
  );
}

/** True when the `address` part draws its card, so the address is the page's one top-level heading. */
export function showsAddressCard(view: ReportView): boolean {
  return view.place !== undefined && view.freshness !== undefined;
}
